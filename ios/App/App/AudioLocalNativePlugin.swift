import AVFoundation
import Capacitor
import Foundation
import UIKit
import UniformTypeIdentifiers

/**
 * Plugin Capacitor local do AudioLocal (iOS).
 *
 * Responsabilidades nativas:
 *  - Detectar importações pendentes preparadas pela Share Extension no
 *    container do App Group e movê-las para o cache privado do app;
 *  - Seletor de arquivos restrito a áudio (UIDocumentPicker);
 *  - Gravação pelo microfone em M4A/AAC (AVAudioRecorder), com tratamento
 *    de interrupções do sistema (chamadas, Siri);
 *  - "Salvar cópia" via UIDocumentPicker em modo de exportação;
 *  - Espaço livre em disco e abertura dos Ajustes do aplicativo.
 */
@objc(AudioLocalNativePlugin)
public class AudioLocalNativePlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "AudioLocalNativePlugin"
    public let jsName = "AudioLocalNative"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getPendingImport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumePendingImport", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pickAudioFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startRecording", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopRecording", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "discardRecording", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "trimAudio", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveCopy", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getFreeDiskSpace", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openAppSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "checkPermissions", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestPermissions", returnType: CAPPluginReturnPromise)
    ]

    private static let appGroupId = "group.com.lucasdev.audiolocal"
    private static let manifestName = "pending-import.json"
    private static let incomingDirName = "incoming"
    private static let recordingsDirName = "recordings"
    private static let libraryFilesPrefix = "audio-library/files/"
    private static let audioExtensions: Set<String> = [
        "mp3", "m4a", "aac", "wav", "ogg", "oga", "opus", "flac",
        "webm", "amr", "3gp", "caf", "aiff", "aif", "wma", "mp4"
    ]

    private let ioQueue = DispatchQueue(label: "com.lucasdev.audiolocal.io")

    private enum PickerMode {
        case pickAudio
        case saveCopy
    }

    private var pickerMode: PickerMode = .pickAudio
    private var pendingPickerCall: CAPPluginCall?

    private var audioRecorder: AVAudioRecorder?
    private var recordingURL: URL?
    private var recordingStartedAt: Date?
    private var interruptionObserver: NSObjectProtocol?

    // ------------------------------------------------------------------
    // Diretórios
    // ------------------------------------------------------------------

    private var cacheDirectory: URL {
        FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask)[0]
    }

    /// Equivalente a Directory.Data do @capacitor/filesystem no iOS (Documents).
    private var dataDirectory: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    }

    private var localManifestURL: URL {
        cacheDirectory.appendingPathComponent(Self.manifestName)
    }

    private func incomingDirectory() throws -> URL {
        let url = cacheDirectory.appendingPathComponent(Self.incomingDirName, isDirectory: true)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    private func recordingsDirectory() throws -> URL {
        let url = cacheDirectory.appendingPathComponent(Self.recordingsDirName, isDirectory: true)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        return url
    }

    // ------------------------------------------------------------------
    // Importação pendente (Share Extension via App Group)
    // ------------------------------------------------------------------

    @objc func getPendingImport(_ call: CAPPluginCall) {
        ioQueue.async {
            self.migrateGroupImportIfNeeded()

            let manager = FileManager.default
            guard manager.fileExists(atPath: self.localManifestURL.path),
                  let data = try? Data(contentsOf: self.localManifestURL),
                  let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
                if manager.fileExists(atPath: self.localManifestURL.path) {
                    try? manager.removeItem(at: self.localManifestURL)
                }
                call.resolve(["status": "none"])
                return
            }

            var status = (json["status"] as? String) ?? "invalid"
            let importId = (json["importId"] as? String) ?? ""
            var result: [String: Any] = ["status": status, "importId": importId]

            if status == "ready" {
                let relativePath = (json["relativePath"] as? String) ?? ""
                let fileURL = self.cacheDirectory.appendingPathComponent(relativePath)
                if relativePath.isEmpty || relativePath.contains("..") || !manager.fileExists(atPath: fileURL.path) {
                    status = "invalid"
                    result["status"] = status
                } else {
                    var file: [String: Any] = [
                        "relativePath": relativePath,
                        "originalFileName": (json["originalFileName"] as? String) ?? "audio",
                        "mimeType": (json["mimeType"] as? String) ?? "audio/*",
                        "extension": (json["extension"] as? String) ?? "",
                        "sizeBytes": (json["sizeBytes"] as? Int64) ?? Int64((json["sizeBytes"] as? Int) ?? 0)
                    ]
                    if let duration = json["durationMs"] as? Double {
                        file["durationMs"] = Int64(duration)
                    } else {
                        file["durationMs"] = NSNull()
                    }
                    result["file"] = file
                }
            }
            call.resolve(result)
        }
    }

    @objc func consumePendingImport(_ call: CAPPluginCall) {
        ioQueue.async {
            try? FileManager.default.removeItem(at: self.localManifestURL)
            call.resolve()
        }
    }

    /// Move uma importação preparada pela Share Extension (App Group) para o
    /// cache privado do app. Executa em inicialização fria, retorno ao primeiro
    /// plano e antes de cada consulta de pendências.
    private func migrateGroupImportIfNeeded() {
        let manager = FileManager.default
        guard let container = manager.containerURL(forSecurityApplicationGroupIdentifier: Self.appGroupId) else {
            return
        }
        let groupManifest = container.appendingPathComponent(Self.manifestName)
        guard manager.fileExists(atPath: groupManifest.path) else {
            return
        }
        defer { try? manager.removeItem(at: groupManifest) }

        guard let data = try? Data(contentsOf: groupManifest),
              var json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else {
            return
        }

        let status = (json["status"] as? String) ?? "invalid"
        if status == "ready" {
            guard let relativePath = json["relativePath"] as? String,
                  !relativePath.isEmpty,
                  !relativePath.contains("..") else {
                return
            }
            let sourceURL = container.appendingPathComponent(relativePath)
            guard manager.fileExists(atPath: sourceURL.path),
                  let incoming = try? incomingDirectory() else {
                return
            }
            let destination = incoming.appendingPathComponent(sourceURL.lastPathComponent)
            try? manager.removeItem(at: destination)
            do {
                try manager.moveItem(at: sourceURL, to: destination)
            } catch {
                CAPLog.print("AudioLocalNative: falha ao mover importação do App Group: \(error)")
                return
            }
            json["relativePath"] = "\(Self.incomingDirName)/\(destination.lastPathComponent)"
        }

        if let serialized = try? JSONSerialization.data(withJSONObject: json) {
            try? serialized.write(to: localManifestURL, options: .atomic)
        }
    }

    // ------------------------------------------------------------------
    // Seleção de arquivo
    // ------------------------------------------------------------------

    @objc func pickAudioFile(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let viewController = self.bridge?.viewController else {
                call.reject("read-failed")
                return
            }
            let picker = UIDocumentPickerViewController(forOpeningContentTypes: [UTType.audio], asCopy: true)
            picker.allowsMultipleSelection = false
            picker.delegate = self
            self.pickerMode = .pickAudio
            self.pendingPickerCall = call
            viewController.present(picker, animated: true)
        }
    }

    // ------------------------------------------------------------------
    // Salvar cópia (exportação)
    // ------------------------------------------------------------------

    @objc func saveCopy(_ call: CAPPluginCall) {
        guard let relativePath = call.getString("relativePath"),
              let sourceURL = resolveLibraryFile(relativePath) else {
            call.reject("file-not-found")
            return
        }
        let suggestedName = call.getString("suggestedName") ?? "audio"

        ioQueue.async {
            // Copia para um arquivo temporário com o nome sugerido, para que o
            // seletor mostre e salve com o nome amigável, preservando o original.
            let tempDir = FileManager.default.temporaryDirectory
            let tempURL = tempDir.appendingPathComponent(suggestedName)
            try? FileManager.default.removeItem(at: tempURL)
            do {
                try FileManager.default.copyItem(at: sourceURL, to: tempURL)
            } catch {
                call.reject("export-failed")
                return
            }
            DispatchQueue.main.async {
                guard let viewController = self.bridge?.viewController else {
                    call.reject("export-failed")
                    return
                }
                let picker = UIDocumentPickerViewController(forExporting: [tempURL], asCopy: true)
                picker.delegate = self
                self.pickerMode = .saveCopy
                self.pendingPickerCall = call
                viewController.present(picker, animated: true)
            }
        }
    }

    /// Resolve um arquivo dentro de audio-library/files, bloqueando path traversal.
    /// Grava só o trecho pedido em um novo M4A no cache, sem alterar o arquivo de origem.
    @objc func trimAudio(_ call: CAPPluginCall) {
        let relativePath = call.getString("relativePath") ?? ""
        let source = call.getString("directory") == "data"
            ? resolveLibraryFile(relativePath)
            : resolveTempFile(relativePath)
        guard let source = source, FileManager.default.fileExists(atPath: source.path) else {
            call.reject("file-not-found")
            return
        }
        guard let startMs = call.getInt("startMs"), let endMs = call.getInt("endMs"),
              startMs >= 0, endMs > startMs,
              let directory = try? incomingDirectory(),
              let session = AVAssetExportSession(
                asset: AVURLAsset(url: source), presetName: AVAssetExportPresetAppleM4A) else {
            call.reject("trim-failed")
            return
        }
        let target = directory.appendingPathComponent("\(UUID().uuidString.lowercased()).m4a")
        session.outputURL = target
        session.outputFileType = .m4a
        session.timeRange = CMTimeRange(
            start: CMTime(value: CMTimeValue(startMs), timescale: 1000),
            end: CMTime(value: CMTimeValue(endMs), timescale: 1000)
        )
        session.exportAsynchronously {
            let attributes = try? FileManager.default.attributesOfItem(atPath: target.path)
            guard session.status == .completed,
                  let size = attributes?[.size] as? Int64, size > 0 else {
                try? FileManager.default.removeItem(at: target)
                let noSpace = (session.error as? AVError)?.code == .diskFull
                call.reject(noSpace ? "no space" : "trim-failed")
                return
            }
            call.resolve([
                "relativePath": "\(Self.incomingDirName)/\(target.lastPathComponent)",
                "mimeType": "audio/mp4",
                "extension": "m4a",
                "sizeBytes": size,
                "durationMs": self.probeDurationMs(target) ?? Int64(endMs - startMs)
            ])
        }
    }

    /// Aceita somente arquivos temporários de áudio do próprio app.
    private func resolveTempFile(_ relativePath: String) -> URL? {
        guard let name = relativePath.split(separator: "/").last.map(String.init),
              !name.hasPrefix(".") else {
            return nil
        }
        if relativePath == "\(Self.incomingDirName)/\(name)" {
            return (try? incomingDirectory())?.appendingPathComponent(name)
        }
        if relativePath == "\(Self.recordingsDirName)/\(name)" {
            return (try? recordingsDirectory())?.appendingPathComponent(name)
        }
        return nil
    }

    private func resolveLibraryFile(_ relativePath: String) -> URL? {
        if relativePath.isEmpty || relativePath.contains("..") || relativePath.hasPrefix("/") {
            return nil
        }
        guard relativePath.hasPrefix(Self.libraryFilesPrefix) else {
            return nil
        }
        let url = dataDirectory.appendingPathComponent(relativePath)
        guard FileManager.default.fileExists(atPath: url.path) else {
            return nil
        }
        return url
    }

    // ------------------------------------------------------------------
    // UIDocumentPickerDelegate
    // ------------------------------------------------------------------

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let call = pendingPickerCall else {
            return
        }
        pendingPickerCall = nil

        switch pickerMode {
        case .saveCopy:
            call.resolve(["status": "saved"])
        case .pickAudio:
            guard let url = urls.first else {
                call.resolve(["status": "canceled"])
                return
            }
            ioQueue.async {
                self.importPickedFile(url, call: call)
            }
        }
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        guard let call = pendingPickerCall else {
            return
        }
        pendingPickerCall = nil
        call.resolve(["status": "canceled"])
    }

    private func importPickedFile(_ url: URL, call: CAPPluginCall) {
        let manager = FileManager.default
        let originalName = url.lastPathComponent
        let ext = resolveAudioExtension(fileName: originalName, mimeType: mimeType(forFileURL: url))
        guard let ext = ext else {
            try? manager.removeItem(at: url)
            call.reject("invalid-audio")
            return
        }
        do {
            let incoming = try incomingDirectory()
            let destination = incoming.appendingPathComponent("\(UUID().uuidString.lowercased()).\(ext)")
            try? manager.removeItem(at: destination)
            try manager.moveItem(at: url, to: destination)

            let sizeBytes = (try? manager.attributesOfItem(atPath: destination.path)[.size] as? Int64) ?? 0
            guard let size = sizeBytes, size > 0 else {
                try? manager.removeItem(at: destination)
                call.reject("read-failed")
                return
            }

            var file: [String: Any] = [
                "relativePath": "\(Self.incomingDirName)/\(destination.lastPathComponent)",
                "originalFileName": originalName,
                "mimeType": mimeType(forExtension: ext),
                "extension": ext,
                "sizeBytes": size
            ]
            if let duration = probeDurationMs(destination) {
                file["durationMs"] = duration
            } else {
                file["durationMs"] = NSNull()
            }
            call.resolve(["status": "picked", "file": file])
        } catch {
            CAPLog.print("AudioLocalNative: falha ao importar arquivo escolhido: \(error)")
            call.reject("read-failed")
        }
    }

    private func resolveAudioExtension(fileName: String, mimeType: String?) -> String? {
        let fromName = (fileName as NSString).pathExtension.lowercased()
        if Self.audioExtensions.contains(fromName) {
            return fromName == "mp4" ? "m4a" : fromName
        }
        if let mime = mimeType,
           let utType = UTType(mimeType: mime),
           utType.conforms(to: .audio),
           let preferred = utType.preferredFilenameExtension?.lowercased(),
           Self.audioExtensions.contains(preferred) {
            return preferred == "mp4" ? "m4a" : preferred
        }
        return nil
    }

    private func mimeType(forFileURL url: URL) -> String? {
        let ext = url.pathExtension.lowercased()
        guard !ext.isEmpty, let utType = UTType(filenameExtension: ext) else {
            return nil
        }
        return utType.preferredMIMEType
    }

    private func mimeType(forExtension ext: String) -> String {
        if let utType = UTType(filenameExtension: ext), let mime = utType.preferredMIMEType {
            return mime
        }
        return "audio/*"
    }

    private func probeDurationMs(_ url: URL) -> Int64? {
        let asset = AVURLAsset(url: url)
        let seconds = CMTimeGetSeconds(asset.duration)
        guard seconds.isFinite, seconds > 0 else {
            return nil
        }
        return Int64(seconds * 1000)
    }

    // ------------------------------------------------------------------
    // Gravação (AVAudioRecorder, M4A/AAC)
    // ------------------------------------------------------------------

    @objc func startRecording(_ call: CAPPluginCall) {
        ioQueue.async {
            if self.audioRecorder != nil {
                call.reject("already-recording")
                return
            }
            let session = AVAudioSession.sharedInstance()
            guard session.recordPermission == .granted else {
                call.reject("permission-denied")
                return
            }
            do {
                try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker])
                try session.setActive(true)

                let url = try self.recordingsDirectory()
                    .appendingPathComponent("\(UUID().uuidString.lowercased()).m4a")
                let settings: [String: Any] = [
                    AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
                    AVSampleRateKey: 44_100,
                    AVNumberOfChannelsKey: 1,
                    AVEncoderBitRateKey: 128_000,
                    AVEncoderAudioQualityKey: AVAudioQuality.high.rawValue
                ]
                let recorder = try AVAudioRecorder(url: url, settings: settings)
                guard recorder.record() else {
                    call.reject("recording-failed")
                    return
                }
                self.audioRecorder = recorder
                self.recordingURL = url
                self.recordingStartedAt = Date()
                self.registerInterruptionObserver()
                call.resolve()
            } catch {
                CAPLog.print("AudioLocalNative: falha ao iniciar gravação: \(error)")
                call.reject("recording-failed")
            }
        }
    }

    @objc func stopRecording(_ call: CAPPluginCall) {
        ioQueue.async {
            guard let payload = self.finishRecording() else {
                call.reject("recording-failed")
                return
            }
            call.resolve(payload)
        }
    }

    @objc func discardRecording(_ call: CAPPluginCall) {
        ioQueue.async {
            self.discardRecordingInternal()
            call.resolve()
        }
    }

    private func finishRecording() -> [String: Any]? {
        guard let recorder = audioRecorder, let url = recordingURL else {
            return nil
        }
        let startedAt = recordingStartedAt ?? Date()
        audioRecorder = nil
        recordingURL = nil
        recordingStartedAt = nil
        removeInterruptionObserver()

        recorder.stop()
        deactivateAudioSession()

        let manager = FileManager.default
        guard manager.fileExists(atPath: url.path),
              let size = (try? manager.attributesOfItem(atPath: url.path)[.size] as? Int64) ?? nil,
              size > 0 else {
            try? manager.removeItem(at: url)
            return nil
        }
        let elapsedMs = Int64(Date().timeIntervalSince(startedAt) * 1000)
        let durationMs = probeDurationMs(url) ?? elapsedMs
        return [
            "relativePath": "\(Self.recordingsDirName)/\(url.lastPathComponent)",
            "mimeType": "audio/mp4",
            "extension": "m4a",
            "sizeBytes": size,
            "durationMs": durationMs
        ]
    }

    private func discardRecordingInternal() {
        guard let recorder = audioRecorder, let url = recordingURL else {
            return
        }
        audioRecorder = nil
        recordingURL = nil
        recordingStartedAt = nil
        removeInterruptionObserver()
        recorder.stop()
        deactivateAudioSession()
        try? FileManager.default.removeItem(at: url)
    }

    private func deactivateAudioSession() {
        try? AVAudioSession.sharedInstance().setActive(false, options: [.notifyOthersOnDeactivation])
    }

    private func registerInterruptionObserver() {
        removeInterruptionObserver()
        interruptionObserver = NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification,
            object: AVAudioSession.sharedInstance(),
            queue: nil
        ) { [weak self] notification in
            guard let self = self,
                  let info = notification.userInfo,
                  let rawType = info[AVAudioSessionInterruptionTypeKey] as? UInt,
                  AVAudioSession.InterruptionType(rawValue: rawType) == .began else {
                return
            }
            self.ioQueue.async {
                // Chamada ou outra interrupção: finaliza preservando o trecho parcial.
                if let payload = self.finishRecording() {
                    self.notifyListeners("recordingInterrupted", data: payload, retainUntilConsumed: true)
                }
            }
        }
    }

    private func removeInterruptionObserver() {
        if let observer = interruptionObserver {
            NotificationCenter.default.removeObserver(observer)
            interruptionObserver = nil
        }
    }

    // ------------------------------------------------------------------
    // Permissões do microfone
    // ------------------------------------------------------------------

    @objc override public func checkPermissions(_ call: CAPPluginCall) {
        call.resolve(["microphone": microphonePermissionState()])
    }

    @objc override public func requestPermissions(_ call: CAPPluginCall) {
        let session = AVAudioSession.sharedInstance()
        if session.recordPermission != .undetermined {
            call.resolve(["microphone": microphonePermissionState()])
            return
        }
        session.requestRecordPermission { granted in
            call.resolve(["microphone": granted ? "granted" : "denied"])
        }
    }

    private func microphonePermissionState() -> String {
        switch AVAudioSession.sharedInstance().recordPermission {
        case .granted:
            return "granted"
        case .denied:
            return "denied"
        default:
            return "prompt"
        }
    }

    // ------------------------------------------------------------------
    // Utilidades
    // ------------------------------------------------------------------

    @objc func getFreeDiskSpace(_ call: CAPPluginCall) {
        do {
            let values = try dataDirectory.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey])
            let free = values.volumeAvailableCapacityForImportantUsage ?? Int64.max
            call.resolve(["freeBytes": free])
        } catch {
            call.resolve(["freeBytes": Int64.max])
        }
    }

    @objc func openAppSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString) else {
                call.reject("unavailable")
                return
            }
            UIApplication.shared.open(url) { _ in
                call.resolve()
            }
        }
    }
}
