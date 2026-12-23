import AVFoundation
import UIKit
import UniformTypeIdentifiers

/**
 * Share Extension do AudioLocal.
 *
 * Recebe um único arquivo de áudio compartilhado por outro aplicativo,
 * copia-o para o container do App Group e grava um manifesto de importação
 * pendente. O aplicativo principal detecta a pendência ao ser aberto ou ao
 * voltar ao primeiro plano e navega para a tela de cadastro.
 *
 * Não usa APIs privadas: como uma Share Extension não pode abrir o app
 * principal de forma oficialmente suportada, a interface orienta o usuário
 * a abrir o AudioLocal para concluir.
 */
class ShareViewController: UIViewController {

    private static let appGroupId = "group.com.lucasdev.audiolocal"
    private static let manifestName = "pending-import.json"
    private static let incomingDirName = "incoming"
    private static let audioExtensions: Set<String> = [
        "mp3", "m4a", "aac", "wav", "ogg", "oga", "opus", "flac",
        "webm", "amr", "3gp", "caf", "aiff", "aif", "wma", "mp4"
    ]

    private let titleLabel = UILabel()
    private let messageLabel = UILabel()
    private let activityIndicator = UIActivityIndicatorView(style: .large)
    private let doneButton = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        buildLayout()
        processSharedItem()
    }

    // ------------------------------------------------------------------
    // Interface (simples, legível, em português)
    // ------------------------------------------------------------------

    /// Português em aparelhos em português; inglês nos demais (mesma regra do app).
    private static func texto(_ pt: String, _ en: String) -> String {
        let idioma = Locale.preferredLanguages.first?.lowercased() ?? ""
        return idioma == "pt" || idioma.hasPrefix("pt-") ? pt : en
    }

    private func buildLayout() {
        view.backgroundColor = .systemBackground

        titleLabel.text = "AudioLocal"
        titleLabel.font = .preferredFont(forTextStyle: .title1)
        titleLabel.adjustsFontForContentSizeCategory = true
        titleLabel.textAlignment = .center

        messageLabel.text = Self.texto("Preparando o áudio…", "Preparing the audio…")
        messageLabel.font = .preferredFont(forTextStyle: .body)
        messageLabel.adjustsFontForContentSizeCategory = true
        messageLabel.textAlignment = .center
        messageLabel.numberOfLines = 0

        activityIndicator.startAnimating()

        doneButton.setTitle(Self.texto("Concluir", "Done"), for: .normal)
        doneButton.titleLabel?.font = .preferredFont(forTextStyle: .headline)
        doneButton.titleLabel?.adjustsFontForContentSizeCategory = true
        doneButton.isEnabled = false
        doneButton.addTarget(self, action: #selector(finish), for: .touchUpInside)
        doneButton.heightAnchor.constraint(greaterThanOrEqualToConstant: 48).isActive = true

        let stack = UIStackView(arrangedSubviews: [titleLabel, activityIndicator, messageLabel, doneButton])
        stack.axis = .vertical
        stack.spacing = 20
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)

        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: view.safeAreaLayoutGuide.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor, constant: -24)
        ])
    }

    private func showResult(_ message: String) {
        DispatchQueue.main.async {
            self.activityIndicator.stopAnimating()
            self.activityIndicator.isHidden = true
            self.messageLabel.text = message
            self.doneButton.isEnabled = true
            UIAccessibility.post(notification: .announcement, argument: message)
        }
    }

    @objc private func finish() {
        extensionContext?.completeRequest(returningItems: nil)
    }

    // ------------------------------------------------------------------
    // Processamento do item compartilhado
    // ------------------------------------------------------------------

    private func processSharedItem() {
        let items = (extensionContext?.inputItems as? [NSExtensionItem]) ?? []
        let providers = items
            .flatMap { $0.attachments ?? [] }
            .filter { $0.hasItemConformingToTypeIdentifier(UTType.audio.identifier) }

        let importId = UUID().uuidString.lowercased()

        guard providers.count == 1, let provider = providers.first else {
            let status = providers.isEmpty ? "invalid" : "multiple-files"
            writeManifest(["importId": importId, "status": status])
            let message = providers.isEmpty
                ? Self.texto("O conteúdo compartilhado não é um áudio válido.", "The shared content isn't a valid audio.")
                : Self.texto("Esta versão permite importar apenas um áudio por vez.", "You can only import one audio at a time.")
            showResult(message)
            return
        }

        provider.loadFileRepresentation(forTypeIdentifier: UTType.audio.identifier) { [weak self] url, error in
            guard let self = self else {
                return
            }
            guard error == nil, let url = url else {
                self.writeManifest(["importId": importId, "status": "invalid"])
                self.showResult(Self.texto("Não foi possível ler este arquivo.", "This file couldn't be read."))
                return
            }
            // A URL só é válida dentro deste callback: copiar imediatamente.
            self.importFile(at: url, importId: importId)
        }
    }

    private func importFile(at url: URL, importId: String) {
        let manager = FileManager.default
        guard let container = manager.containerURL(forSecurityApplicationGroupIdentifier: Self.appGroupId) else {
            writeManifest(["importId": importId, "status": "invalid"])
            showResult(Self.texto("Não foi possível preparar o áudio. Verifique a instalação do aplicativo.", "The audio couldn't be prepared. Check that the app is installed correctly."))
            return
        }

        let originalName = url.lastPathComponent
        guard let ext = resolveAudioExtension(fileName: originalName) else {
            writeManifest(["importId": importId, "status": "invalid"])
            showResult(Self.texto("O arquivo compartilhado não é um áudio válido.", "The shared file isn't a valid audio."))
            return
        }

        do {
            let incoming = container.appendingPathComponent(Self.incomingDirName, isDirectory: true)
            try manager.createDirectory(at: incoming, withIntermediateDirectories: true)
            let destination = incoming.appendingPathComponent("\(UUID().uuidString.lowercased()).\(ext)")
            try? manager.removeItem(at: destination)
            try manager.copyItem(at: url, to: destination)

            let attributes = try manager.attributesOfItem(atPath: destination.path)
            let sizeBytes = (attributes[.size] as? Int64) ?? 0
            guard sizeBytes > 0 else {
                try? manager.removeItem(at: destination)
                writeManifest(["importId": importId, "status": "invalid"])
                showResult(Self.texto("Não foi possível ler este arquivo.", "This file couldn't be read."))
                return
            }

            var manifest: [String: Any] = [
                "importId": importId,
                "status": "ready",
                "relativePath": "\(Self.incomingDirName)/\(destination.lastPathComponent)",
                "originalFileName": originalName,
                "mimeType": mimeType(forExtension: ext),
                "extension": ext,
                "sizeBytes": sizeBytes
            ]
            if let durationMs = probeDurationMs(destination) {
                manifest["durationMs"] = durationMs
            } else {
                manifest["durationMs"] = NSNull()
            }
            writeManifest(manifest)
            showResult(Self.texto("Áudio preparado! Abra o AudioLocal para revisar o nome e salvar.", "Audio ready! Open AudioLocal to check the name and save it."))
        } catch {
            writeManifest(["importId": importId, "status": "invalid"])
            showResult(Self.texto("Não foi possível preparar o áudio.", "The audio couldn't be prepared."))
        }
    }

    private func writeManifest(_ manifest: [String: Any]) {
        guard let container = FileManager.default
            .containerURL(forSecurityApplicationGroupIdentifier: Self.appGroupId) else {
            return
        }
        let manifestURL = container.appendingPathComponent(Self.manifestName)
        if let data = try? JSONSerialization.data(withJSONObject: manifest) {
            try? data.write(to: manifestURL, options: .atomic)
        }
    }

    private func resolveAudioExtension(fileName: String) -> String? {
        let ext = (fileName as NSString).pathExtension.lowercased()
        if Self.audioExtensions.contains(ext) {
            return ext == "mp4" ? "m4a" : ext
        }
        if let utType = UTType(filenameExtension: ext), utType.conforms(to: .audio) {
            return ext
        }
        return nil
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
}
