import CoreGraphics
import Foundation
import ImageIO
import MicaContent
import MicaGit
import UniformTypeIdentifiers

// Checks the content part without a screen: `forms <clone>` for any website, `demo …`, `showcase …`, `safety …` and `run …` for what the app does,
// `large …` for images in Git LFS, `account …` for the sign-in with GitHub, `host …` and `web …` for a real host, `speed <clone>` for the time.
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
    try await host(arg[2], folder: URL(filePath: arg[3]), reader: URL(filePath: arg[4]), writer: arg.count > 5 ? URL(filePath: arg[5]) : nil)
case "web": try await web(arg[2], folder: URL(filePath: arg[3]), writes: arg.count > 4)
case "demo":
    let (source, place) = (URL(filePath: arg[2]), URL(filePath: arg[3]))
    try await demo(source, in: place)
    try await pages(source, in: place.appending(path: "pages"))
    try await copies(source, in: place.appending(path: "copies"))
    try await files(source, in: place.appending(path: "files"))
    try await lists(source, in: place.appending(path: "lists"))
    try await stops(source, in: place.appending(path: "stops"))
    try await ages(source, in: place.appending(path: "ages"))
case "showcase":
    let (source, place) = (URL(filePath: arg[2]), URL(filePath: arg[3]))
    try await showcase(source, in: place)
    try await library(source, in: place.appending(path: "library"))
    try await search(source, in: place.appending(path: "search"))
    try await suggestions(source, in: place.appending(path: "suggestions"))
    try await several(source, in: place.appending(path: "several"))
case "safety": try await safety(URL(filePath: arg[2]), in: URL(filePath: arg[3]))
case "speed": try await speed(URL(filePath: arg[2]))
case "account": try await account(Array(arg.dropFirst(2)))
case "large": try await large(Array(arg.dropFirst(2)))
default: try await run(Array(arg.dropFirst(2)))
}
print(failed == 0 ? "All checks passed." : "\(failed) checks failed.")
exit(failed == 0 ? 0 : 1)
