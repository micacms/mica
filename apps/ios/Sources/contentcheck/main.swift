import CoreGraphics
import Foundation
import ImageIO
import MicaContent
import MicaGit
import UniformTypeIdentifiers

// Checks the content part without a screen: `forms <clone>` for any website, `run …` for the whole way to the host,
// `large …` for images in Git LFS, `account …` for the sign-in with GitHub, `host …` for a real host.
// Start them with scripts/check-forms.sh, check.sh, check-lfs.sh, check-web.sh and check-host.sh.
var failed = 0
@MainActor func expect(_ name: String, _ ok: Bool, _ detail: String = "") {
    print(ok ? "ok    \(name)" : "FAIL  \(name) \(detail)")
    if !ok { failed += 1 }
}
@discardableResult func git(_ arguments: [String], in dir: URL) -> String {
    let process = Process()
    let pipe = Pipe()
    process.executableURL = URL(filePath: "/usr/bin/git")
    process.arguments = ["-C", dir.path] + arguments
    process.standardOutput = pipe
    process.standardError = pipe
    try! process.run()
    let out = pipe.fileHandleForReading.readDataToEndOfFile()
    process.waitUntilExit()
    return String(decoding: out, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
}
func all(_ nodes: [Node]) -> [Node] { nodes.flatMap { [$0] + all($0.nodes ?? []) + ($0.rows ?? []).flatMap { all($0.nodes) } } }

/// Where two JSON values differ, for the message of a check.
func differences(_ a: JSON, _ b: JSON) -> String {
    switch (a, b) {
    case (.object(let one), .object(let two)): Set(one.keys).union(two.keys).sorted().map { differences(one[$0] ?? .null, two[$0] ?? .null) }.joined()
    case (.list(let one), .list(let two)) where one.count == two.count: zip(one, two).map(differences).joined()
    default: a == b ? "" : "\n  \(a)\n  \(b)"
    }
}

/// A photo as a phone makes it: large, turned, and with the place.
func phonePhoto(_ green: Double = 0.5, red: Double = 0.1, blue: Double = 0.4) -> Data {
    let context = CGContext(
        data: nil, width: 4000, height: 3000, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.displayP3)!,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    context.setFillColor(CGColor(red: red, green: green, blue: blue, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: 4000, height: 3000))
    let out = NSMutableData()
    let target = CGImageDestinationCreateWithData(out, UTType.heic.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(
        target, context.makeImage()!,
        [
            kCGImagePropertyOrientation: 6,
            kCGImagePropertyGPSDictionary: [kCGImagePropertyGPSLatitude: 47.37, kCGImagePropertyGPSLongitude: 8.54],
        ] as CFDictionary)
    CGImageDestinationFinalize(target)
    return out as Data
}

let arg = CommandLine.arguments
switch arg[1] {
case "forms": try await forms(URL(filePath: arg[2]))
case "host":
    try await host(arg[2], folder: URL(filePath: arg[3]), reader: URL(filePath: arg[4]), writer: arg.count > 5 ? URL(filePath: arg[5]) : nil, writes: false)
case "web": try await host(arg[2], folder: URL(filePath: arg[3]), reader: nil, writer: nil, writes: arg.count > 4)
case "demo":
    try await demo(URL(filePath: arg[2]), in: URL(filePath: arg[3]))
    try await pages(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "pages"))
    try await copies(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "copies"))
    try await files(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "files"))
    try await lists(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "lists"))
    try await stops(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "stops"))
    try await ages(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "ages"))
case "showcase":
    try await showcase(URL(filePath: arg[2]), in: URL(filePath: arg[3]))
    try await library(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "library"))
    try await search(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "search"))
    try await suggestions(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "suggestions"))
    try await several(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "several"))
case "safety": try await safety(URL(filePath: arg[2]), in: URL(filePath: arg[3]))
case "speed": try await speed(URL(filePath: arg[2]))
case "account": try await account(Array(arg.dropFirst(2)))
case "large": try await large(Array(arg.dropFirst(2)))
default: try await run(Array(arg.dropFirst(2)))
}
print(failed == 0 ? "All checks passed." : "\(failed) checks failed.")
exit(failed == 0 ? 0 : 1)
