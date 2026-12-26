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

    /// Retorna nil se o conteúdo não for Opus em Ogg ou tiver estrutura inválida.
    init?(contentsOf url: URL) throws {
        self.init(data: try Data(contentsOf: url, options: .mappedIfSafe))
    }

    init?(data: Data) {
        var header: Data?
        var hasTags = false
        var packets: [Data] = []
        var framesPerPacket = 0
        var decodedFrames = 0

        var serial: UInt64?
        var partial: Data?
        var position = 0
        var endTrim = 0

        var page = data.startIndex
        while page + Self.pageHeaderSize <= data.endIndex {
            guard data[page..<page + 4].elementsEqual("OggS".utf8) else {
                return nil
            }
            let segments = page + Self.pageHeaderSize
            let body = segments + Int(data[segments - 1])
            guard body <= data.endIndex else {
                break
            }
            let nextPage = data[segments..<body].reduce(body) { $0 + Int($1) }
            guard nextPage <= data.endIndex else {
                break // Arquivo cortado no meio da última página.
            }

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

        guard let header = header else {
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
