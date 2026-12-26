#!/bin/bash
# macOS: bash ios/Tests/test-ogg-opus.sh (Swift e FFmpeg com libopus).
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -f "$tmp"/*.opus "$tmp"/*.m4a "$tmp/main.swift" "$tmp/check"; rmdir "$tmp"' EXIT
ffmpeg -v error -f lavfi -i sine=frequency=500:duration=5.5 -c:a libopus "$tmp/input.opus"
cat > "$tmp/main.swift" <<'SWIFT'
import AVFoundation

let input = URL(fileURLWithPath: CommandLine.arguments[1])
let data = try Data(contentsOf: input)
guard let output = try OggOpusConverter.convertToM4A(input) else { fatalError("Opus válido recusado") }
let audio = try AVAudioFile(forReading: output)
precondition(abs(Double(audio.length) / audio.fileFormat.sampleRate - 5.5) < 0.01)

let marker = Data("OggS".utf8)
let last = data.range(of: marker, options: .backwards)!.lowerBound
let previous = data.range(of: marker, options: .backwards, in: 0..<last)!.lowerBound
let damaged = input.deletingLastPathComponent().appendingPathComponent("damaged.opus")
func reject(_ bytes: Data) throws {
    try bytes.write(to: damaged)
    do {
        _ = try OggOpusConverter.convertToM4A(damaged)
        fatalError("Arquivo danificado aceito")
    } catch OggOpusFile.ImportError.invalidStream {}
    let after = try Data(contentsOf: damaged)
    precondition(after == bytes)
}
try reject(data.prefix(30_000))
try reject(data.prefix(last))
try reject(data.prefix(last + 10))
try reject(data.dropLast())
try reject(data.prefix(previous) + data.suffix(from: last))
var corrupt = data
corrupt[previous - 1] ^= 1
try reject(corrupt)
let other = try OggOpusConverter.convertToM4A(output)
precondition(other == nil)
print("OK: duração, truncamento, página ausente, CRC, preservação e M4A.")
SWIFT
swiftc App/App/OggOpusFile.swift App/App/OggOpusConverter.swift "$tmp/main.swift" -o "$tmp/check"
"$tmp/check" "$tmp/input.opus"
