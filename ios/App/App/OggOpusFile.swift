import Foundation

/**
 * Lê os pacotes Opus de um arquivo Ogg (RFC 3533 e RFC 7845), o formato das mensagens de
 * voz do WhatsApp. O iOS decodifica Opus, mas não abre o Ogg.
 *
 * As contagens são de amostras por canal a 48 kHz, a taxa em que o Opus sempre decodifica.
 */
struct OggOpusFile {
    let channels: Int
    /// Fator a aplicar em cada amostra, definido no cabeçalho do arquivo.
    let gain: Float
    let packets: [Data]
    /// Duração do maior pacote.
    let framesPerPacket: Int
    /// Tudo o que os pacotes produzem, incluindo o que deve ser descartado.
    let decodedFrames: Int
    /// Amostras a descartar no início.
    let preSkip: Int
    /// Amostras que fazem parte do áudio, depois dos descartes no início e no fim.
    let frameCount: Int

    enum ImportError: Error { case invalidStream }

    /// Outros formatos seguem o fluxo normal. Um Opus danificado não deve ser salvo.
    init?(contentsOf url: URL) throws {
        let data = try Data(contentsOf: url, options: .mappedIfSafe)
        guard data.starts(with: "OggS".utf8) else { return nil }
        guard data.count >= Self.pageHeaderSize else { throw ImportError.invalidStream }
        let body = Self.pageHeaderSize + Int(data[26])
        guard data.count >= body + 8 else { throw ImportError.invalidStream }
        guard data[body...].starts(with: "OpusHead".utf8) else { return nil }
        guard let parsed = Self(data: data) else { throw ImportError.invalidStream }
        self = parsed
    }

    private init?(data: Data) {
        var header: Data?
        var hasTags = false
        var packets: [Data] = []
        var framesPerPacket = 0
        var decodedFrames = 0

        var serial: UInt64?
        var partial: Data?
        var position = 0
        var endTrim = 0

        var sequence: UInt32 = 0
        var ended = false
        var page = data.startIndex
        while page + Self.pageHeaderSize <= data.endIndex {
            guard data[page..<page + 4].elementsEqual("OggS".utf8) else {
                return nil
            }
            let segments = page + Self.pageHeaderSize
            let body = segments + Int(data[segments - 1])
            guard body <= data.endIndex else {
                return nil
            }
            let nextPage = data[segments..<body].reduce(body) { $0 + Int($1) }
            guard nextPage <= data.endIndex else {
                return nil
            }

            let flags = data[page + 5]
            guard !ended, data[page + 4] == 0,
                  (flags & 2 != 0) == (page == data.startIndex),
                  Self.littleEndian(data, at: page + 18, count: 4) == UInt64(sequence),
                  Self.validChecksum(data, page: page, end: nextPage) else {
                return nil
            }
            sequence &+= 1
            ended = flags & 4 != 0

            // Mais de um áudio no mesmo arquivo: não converter, para não perder os demais.
            let pageSerial = Self.littleEndian(data, at: page + 14, count: 4)
            guard serial == nil || serial == pageSerial else {
                return nil
            }
            serial = pageSerial

            let continuesPacket = data[page + 5] & 1 == 1
            guard continuesPacket == (partial != nil) else {
                return nil
            }

            var pageFrames = 0
            var packetStart = body
            var packetEnd = body
            for segment in data[segments..<body] {
                packetEnd += Int(segment)
                if segment == 255 {
                    continue // O pacote segue no próximo segmento.
                }
                let packet = (partial.map { $0 + data[packetStart..<packetEnd] }) ?? data[packetStart..<packetEnd]
                partial = nil
                packetStart = packetEnd

                if header == nil {
                    guard Self.isSupportedHeader(packet) else {
                        return nil
                    }
                    header = packet
                } else if !hasTags {
                    guard packet.starts(with: "OpusTags".utf8) else { return nil }
                    hasTags = true
                } else {
                    guard let frames = Self.frames(in: packet) else {
                        return nil
                    }
                    packets.append(packet)
                    framesPerPacket = max(framesPerPacket, frames)
                    pageFrames += frames
                }
            }
            if data[body - 1] == 255 && body > segments {
                partial = (partial ?? Data()) + data[packetStart..<packetEnd]
            }

            if pageFrames > 0 {
                decodedFrames += pageFrames
                // A última página informa onde o áudio termina; o que passar disso é enchimento.
                let end = Int(Int64(bitPattern: Self.littleEndian(data, at: page + 6, count: 8)))
                endTrim = end > position ? min(max(0, position &+ pageFrames &- end), pageFrames) : 0
                position = end
            }
            page = nextPage
        }

        guard ended, page == data.endIndex, partial == nil, let header = header else {
            return nil
        }
        let start = header.startIndex
        channels = Int(header[start + 9])
        preSkip = Int(Self.littleEndian(header, at: start + 10, count: 2))
        let gainInDecibels = Float(Int16(bitPattern: UInt16(Self.littleEndian(header, at: start + 16, count: 2)))) / 256
        gain = pow(10, gainInDecibels / 20)
        self.packets = packets
        self.framesPerPacket = framesPerPacket
        self.decodedFrames = decodedFrames
        frameCount = decodedFrames - preSkip - endTrim
        guard frameCount > 0 else {
            return nil
        }
    }

    // CRC de página Ogg (RFC 3533), com o próprio campo de verificação zerado.
    private static let crcTable: [UInt32] = (0..<256).map { byte in
        var value = UInt32(byte) << 24
        for _ in 0..<8 {
            value = (value << 1) ^ (value & 0x80000000 == 0 ? 0 : 0x04c11db7)
        }
        return value
    }

    private static func validChecksum(_ data: Data, page: Int, end: Int) -> Bool {
        var crc: UInt32 = 0
        for index in page..<end {
            let byte: UInt8 = (22...25).contains(index - page) ? 0 : data[index]
            crc = (crc << 8) ^ crcTable[Int(crc >> 24) ^ Int(byte)]
        }
        return UInt64(crc) == littleEndian(data, at: page + 22, count: 4)
    }

    private static let pageHeaderSize = 27

    private static func littleEndian(_ data: Data, at index: Int, count: Int) -> UInt64 {
        data[index..<index + count].reversed().reduce(0) { $0 << 8 | UInt64($1) }
    }

    /// Mono ou estéreo comuns; variantes com mais canais ficam de fora.
    private static func isSupportedHeader(_ packet: Data) -> Bool {
        let start = packet.startIndex
        return packet.count >= 19
            && packet.starts(with: "OpusHead".utf8)
            && packet[start + 8] < 16
            && (1...2).contains(packet[start + 9])
            && packet[start + 18] == 0
    }

    /// Duração do pacote, lida do primeiro byte (RFC 6716, seção 3.1).
    private static func frames(in packet: Data) -> Int? {
        guard let toc = packet.first else {
            return nil
        }
        let config = Int(toc >> 3)
        let frameSize: Int
        switch config {
        case 0..<12:
            frameSize = [480, 960, 1920, 2880][config % 4]
        case 12..<16:
            frameSize = [480, 960][config % 2]
        default:
            frameSize = [120, 240, 480, 960][config % 4]
        }

        let count: Int
        switch toc & 3 {
        case 0:
            count = 1
        case 1, 2:
            count = 2
        default:
            guard packet.count > 1 else {
                return nil
            }
            count = Int(packet[packet.startIndex + 1] & 63)
        }
        let frames = frameSize * count
        return (1...5760).contains(frames) ? frames : nil
    }
}
