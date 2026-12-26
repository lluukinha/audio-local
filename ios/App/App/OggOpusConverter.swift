import AVFoundation

/// Converte Opus em Ogg (mensagens de voz do WhatsApp) para M4A/AAC, que o iOS toca e corta.
enum OggOpusConverter {
    private enum ConversionError: Error {
        case decoderUnavailable
        case incompleteAudio
    }

    private static let sampleRate = 48_000.0
    private static let bitRatePerChannel = 64_000
    /// Diferença aceita entre o esperado e o decodificado: 0,1 s.
    private static let toleranceInFrames = 4_800

    /**
     * Cria o M4A na mesma pasta e não altera o original. Retorna nil se o arquivo não for
     * Opus em Ogg; lança erro se a conversão falhar ou sair incompleta.
     */
    static func convertToM4A(_ source: URL) throws -> URL? {
        guard let opus = try OggOpusFile(contentsOf: source) else {
            return nil
        }
        let target = source.deletingLastPathComponent()
            .appendingPathComponent("\(UUID().uuidString.lowercased()).m4a")
        do {
            // O M4A só fica completo quando o AVAudioFile usado na gravação é liberado.
            try autoreleasepool {
                try write(opus, to: target)
            }
            let written = try AVAudioFile(forReading: target).length
            guard abs(Int(written) - opus.frameCount) <= toleranceInFrames else {
                throw ConversionError.incompleteAudio
            }
            return target
        } catch {
            try? FileManager.default.removeItem(at: target)
            throw error
        }
    }

    private static func write(_ opus: OggOpusFile, to target: URL) throws {
        var description = AudioStreamBasicDescription()
        description.mFormatID = kAudioFormatOpus
        description.mSampleRate = sampleRate
        description.mChannelsPerFrame = UInt32(opus.channels)
        description.mFramesPerPacket = UInt32(opus.framesPerPacket)

        guard let opusFormat = AVAudioFormat(streamDescription: &description),
              let pcmFormat = AVAudioFormat(
                standardFormatWithSampleRate: sampleRate, channels: AVAudioChannelCount(opus.channels)),
              let decoder = AVAudioConverter(from: opusFormat, to: pcmFormat),
              let pcm = AVAudioPCMBuffer(pcmFormat: pcmFormat, frameCapacity: AVAudioFrameCount(sampleRate)),
              let samples = pcm.floatChannelData else {
            throw ConversionError.decoderUnavailable
        }
        let input = PacketInput(opus.packets, format: opusFormat)
        let file = try AVAudioFile(forWriting: target, settings: [
            AVFormatIDKey: Int(kAudioFormatMPEG4AAC),
            AVSampleRateKey: sampleRate,
            AVNumberOfChannelsKey: opus.channels,
            AVEncoderBitRateKey: bitRatePerChannel * opus.channels
        ])

        var decodedFrames = 0
        var framesToSkip = opus.preSkip
        var framesToWrite = opus.frameCount
        while true {
            var failure: NSError?
            let status = decoder.convert(to: pcm, error: &failure) { _, inputStatus in
                input.next(inputStatus)
            }
            if status == .error {
                throw failure ?? ConversionError.incompleteAudio
            }
            let received = Int(pcm.frameLength)
            if received == 0 {
                break
            }
            decodedFrames += received

            let skipped = min(framesToSkip, received)
            let kept = min(received - skipped, framesToWrite)
            framesToSkip -= skipped
            framesToWrite -= kept
            if kept > 0 {
                for channel in 0..<opus.channels {
                    for frame in 0..<kept {
                        samples[channel][frame] = samples[channel][frame + skipped] * opus.gain
                    }
                }
                pcm.frameLength = AVAudioFrameCount(kept)
                try file.write(from: pcm)
            }
            if status == .endOfStream {
                break
            }
        }
        guard abs(decodedFrames - opus.decodedFrames) <= toleranceInFrames else {
            throw ConversionError.incompleteAudio
        }
    }
}

/// Entrega ao decodificador um pacote Opus por vez.
private final class PacketInput {
    private var packets: IndexingIterator<[Data]>
    private let buffer: AVAudioCompressedBuffer

    init(_ packets: [Data], format: AVAudioFormat) {
        self.packets = packets.makeIterator()
        buffer = AVAudioCompressedBuffer(
            format: format, packetCapacity: 1, maximumPacketSize: packets.map(\.count).max() ?? 0)
    }

    func next(_ status: UnsafeMutablePointer<AVAudioConverterInputStatus>) -> AVAudioBuffer? {
        guard let packet = packets.next() else {
            status.pointee = .endOfStream
            return nil
        }
        packet.copyBytes(to: buffer.data.assumingMemoryBound(to: UInt8.self), count: packet.count)
        buffer.byteLength = UInt32(packet.count)
        buffer.packetCount = 1
        buffer.packetDescriptions?[0] = AudioStreamPacketDescription(
            mStartOffset: 0, mVariableFramesInPacket: 0, mDataByteSize: UInt32(packet.count))
        status.pointee = .haveData
        return buffer
    }
}
