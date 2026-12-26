import AppKit
import CoreText

// brand.swift <icon.svg> <icon.png>: the app icon. iOS rounds the corners itself.
// brand.swift <font.woff2> <font.ttf>: CoreText unpacks the tables, and this writes them as a plain font file.
let a = CommandLine.arguments
if a[1].hasSuffix(".svg") {
    let icon = NSImage(contentsOfFile: a[1])!, all = NSRect(x: 0, y: 0, width: 1024, height: 1024)
    let picture = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: 1024, pixelsHigh: 1024, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: picture)
    icon.draw(in: all)
    // The colour of the icon's ground, also in the corners
    let ground = picture.colorAt(x: 512, y: 40)!
    ground.setFill()
    all.fill()
    icon.draw(in: all)
    let flat = picture.cgImage!, sheet = CGContext(data: nil, width: 1024, height: 1024, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    sheet.draw(flat, in: all)
    try! NSBitmapImageRep(cgImage: sheet.makeImage()!).representation(using: .png, properties: [:])!.write(to: URL(filePath: a[2]))
    exit(0)
}
guard let ds = CTFontManagerCreateFontDescriptorsFromURL(URL(filePath: a[1]) as CFURL) as? [CTFontDescriptor], let d = ds.first else { print("cannot read", a[1]); exit(1) }
let font = CTFontCreateWithFontDescriptor(d, 16, nil)
let raw = CTFontCopyAvailableTables(font, [])!
var tables: [(UInt32, Data)] = []
for i in 0..<CFArrayGetCount(raw) {
    let tag = UInt32(UInt(bitPattern: CFArrayGetValueAtIndex(raw, i)))
    if let t = CTFontCopyTable(font, tag, []) { tables.append((tag, t as Data)) }
}
tables.sort { $0.0 < $1.0 }
func be32(_ v: UInt32) -> Data { withUnsafeBytes(of: v.bigEndian) { Data($0) } }
func be16(_ v: Int) -> Data { withUnsafeBytes(of: UInt16(v).bigEndian) { Data($0) } }
func sum(_ d: Data) -> UInt32 { var s: UInt32 = 0; var p = d; while p.count % 4 != 0 { p.append(0) }; let b = [UInt8](p); for i in stride(from: 0, to: b.count, by: 4) { s = s &+ (UInt32(b[i]) << 24 | UInt32(b[i+1]) << 16 | UInt32(b[i+2]) << 8 | UInt32(b[i+3])) }; return s }
let n = tables.count, log = Int(log2(Double(n))), sr = (1 << log) * 16
let cff = tables.contains { $0.0 == 0x43464620 }
var head = be32(cff ? 0x4F54544F : 0x00010000) + be16(n) + be16(sr) + be16(log) + be16(n * 16 - sr), body = Data()
let start = 12 + 16 * n
for i in tables.indices where tables[i].0 == 0x68656164 { tables[i].1.replaceSubrange(8..<12, with: be32(0)) }
var headAt = 0
for (tag, data) in tables {
    if tag == 0x68656164 { headAt = start + body.count }
    head += be32(tag) + be32(sum(data)) + be32(UInt32(start + body.count)) + be32(UInt32(data.count))
    body += data; while body.count % 4 != 0 { body.append(0) }
}
var out = head + body
out.replaceSubrange(headAt + 8..<headAt + 12, with: be32(0xB1B0AFBA &- sum(out)))
try! out.write(to: URL(filePath: a[2]))
