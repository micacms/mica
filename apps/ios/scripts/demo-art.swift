// demo-art.swift <folder>: draws the pictures and the slides of the demo in Demo/content/media. Nobody else has rights in them.
import AppKit
import UniformTypeIdentifiers

let folder = URL(filePath: CommandLine.arguments[1])

struct Random: RandomNumberGenerator {
    var state: UInt64
    mutating func next() -> UInt64 { state &+= 0x9E37_79B9_7F4A_7C15; var z = state; z = (z ^ (z >> 30)) &* 0xBF58_476D_1CE4_E5B9; z = (z ^ (z >> 27)) &* 0x94D0_49BB_1331_11EB; return z ^ (z >> 31) }
    mutating func of(_ range: ClosedRange<CGFloat>) -> CGFloat { .random(in: range, using: &self) }
}
func hex(_ value: Int, _ alpha: CGFloat = 1) -> CGColor { CGColor(srgbRed: CGFloat(value >> 16 & 255) / 255, green: CGFloat(value >> 8 & 255) / 255, blue: CGFloat(value & 255) / 255, alpha: alpha) }

/// A sheet of paper: the start is at the top left, and the width is 1000.
struct Sheet {
    let c: CGContext, h: CGFloat
    let w: CGFloat = 1000
    var r: Random
    let p: [Int]
    func fill(_ path: CGPath, _ color: Int, _ alpha: CGFloat = 1) { c.addPath(path); c.setFillColor(hex(color, alpha)); c.fillPath() }
    func line(_ path: CGPath, _ color: Int, _ width: CGFloat) { c.addPath(path); c.setStrokeColor(hex(color)); c.setLineWidth(width); c.setLineCap(.round); c.setLineJoin(.round); c.strokePath() }
    func box(_ x: CGFloat, _ y: CGFloat, _ w: CGFloat, _ h: CGFloat, _ color: Int) { fill(CGPath(rect: CGRect(x: x, y: y, width: w, height: h), transform: nil), color) }
    func circle(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ color: Int, _ alpha: CGFloat = 1) { fill(CGPath(ellipseIn: CGRect(x: x - r, y: y - r, width: 2 * r, height: 2 * r), transform: nil), color, alpha) }
    func shape(_ points: [CGPoint], _ color: Int, _ alpha: CGFloat = 1) { let path = CGMutablePath(); path.addLines(between: points); path.closeSubpath(); fill(path, color, alpha) }
    /// A part of a circle, in degrees; 0 is at the right, and it goes down.
    func pie(_ x: CGFloat, _ y: CGFloat, _ r: CGFloat, _ from: CGFloat, _ to: CGFloat, _ color: Int) {
        let path = CGMutablePath(); path.move(to: CGPoint(x: x, y: y)); path.addArc(center: CGPoint(x: x, y: y), radius: r, startAngle: from * .pi / 180, endAngle: to * .pi / 180, clockwise: false); path.closeSubpath(); fill(path, color)
    }
    func leaf(_ x: CGFloat, _ y: CGFloat, _ length: CGFloat, _ width: CGFloat, _ angle: CGFloat, _ color: Int) {
        let path = CGMutablePath(); path.move(to: .zero); path.addQuadCurve(to: CGPoint(x: length, y: 0), control: CGPoint(x: length / 2, y: -width)); path.addQuadCurve(to: .zero, control: CGPoint(x: length / 2, y: width))
        var turn = CGAffineTransform(translationX: x, y: y).rotated(by: angle * .pi / 180); fill(path.copy(using: &turn)!, color)
    }
    func ground(_ color: Int) { box(0, 0, w, h, color) }
}

func lights(_ s: inout Sheet) {
    s.ground(s.p[0])
    for _ in 0..<70 { s.circle(s.r.of(0...1000), s.r.of(0...(s.h * 0.6)), s.r.of(1.5...4), s.p[4], 0.8) }
    for band in 0..<4 {
        let base = s.h * (0.2 + 0.1 * CGFloat(band)) + s.r.of(-40...40), wave = s.r.of(50...120), shift = s.r.of(0...6), long = s.r.of(150...260)
        for x in stride(from: CGFloat(-20), to: 1020, by: 14) {
            let y = base + sin(x / long + shift) * wave + cos(x / 90 + shift) * 18, height = 210 + sin(x / 130 + shift) * 90
            s.c.saveGState(); s.c.clip(to: CGRect(x: x, y: y - height, width: 9, height: height))
            let fade = CGGradient(colorsSpace: nil, colors: [hex(s.p[1 + band % 3], 0), hex(s.p[1 + band % 3], 0.9)] as CFArray, locations: [0, 1])!
            s.c.drawLinearGradient(fade, start: CGPoint(x: 0, y: y - height), end: CGPoint(x: 0, y: y), options: []); s.c.restoreGState()
        }
    }
    for layer in 0..<2 {
        var points = [CGPoint(x: 0, y: s.h)], x: CGFloat = -60, up = layer == 0
        while x < 1100 { points.append(CGPoint(x: x, y: s.h * (0.78 + 0.08 * CGFloat(layer)) + (up ? -s.r.of(40...150) : s.r.of(0...40)))); x += s.r.of(80...170); up.toggle() }
        s.shape(points + [CGPoint(x: 1000, y: s.h)], layer == 0 ? s.p[5] : s.p[6])
    }
}
func bird(_ s: inout Sheet) {
    s.ground(s.p[0]); s.circle(s.r.of(200...800), s.h * 0.3, s.r.of(200...300), s.p[1])
    let x: CGFloat = 480, y = s.h * 0.52, size = s.r.of(210...270), long = s.r.of(0...1) > 0.5
    for leg in [-40, 50] as [CGFloat] { let path = CGMutablePath(); path.addLines(between: [CGPoint(x: x + leg, y: y + size * 0.8), CGPoint(x: x + leg, y: s.h * 0.86), CGPoint(x: x + leg + 60, y: s.h * 0.86)]); s.line(path, s.p[5], 12) }
    s.shape([CGPoint(x: x - size * 0.6, y: y), CGPoint(x: x - size * (long ? 2 : 1.5), y: y + size * (long ? 0.9 : 0.2)), CGPoint(x: x - size * 0.3, y: y + size * 0.7)], s.p[3])
    s.pie(x, y, size, -20, 200, s.p[2]); s.circle(x + size * 0.45, y - size * 0.45, size * 0.52, s.p[2])
    s.shape([CGPoint(x: x + size * 0.9, y: y - size * 0.62), CGPoint(x: x + size * (long ? 1.75 : 1.35), y: y - size * 0.42), CGPoint(x: x + size * 0.93, y: y - size * 0.25)], s.p[4])
    for (index, part) in [0.72, 0.52, 0.32].enumerated() { s.pie(x - size * 0.12, y + size * 0.12, size * part, 0, 180, [s.p[3], s.p[1], s.p[4]][index]) }
    s.circle(x + size * 0.55, y - size * 0.55, size * 0.13, s.p[0]); s.circle(x + size * 0.57, y - size * 0.55, size * 0.07, s.p[5]); s.box(0, s.h * 0.86, 1000, 12, s.p[5])
    for index in 0..<5 { s.leaf(80 + CGFloat(index) * 190, s.h * 0.86, s.r.of(90...190), 40, -90 + s.r.of(-25...25), s.p[4]) }
}
func town(_ s: inout Sheet) {
    s.ground(s.p[0]); s.circle(s.r.of(250...750), s.h * 0.22, s.r.of(90...150), s.p[1])
    for row in 0..<3 {
        let floor = s.h * (0.55 + 0.12 * CGFloat(row)); var x: CGFloat = -40
        while x < 1000 {
            let width = s.r.of(90...170), height = s.r.of(130...300), color = s.p[2 + Int(s.r.of(0...3.99))]
            s.box(x, floor - height, width, s.h, color)
            s.r.of(0...1) > 0.35 ? s.shape([CGPoint(x: x, y: floor - height + 1), CGPoint(x: x + width / 2, y: floor - height - width * 0.6), CGPoint(x: x + width, y: floor - height + 1)], s.p[6]) : s.box(x - 6, floor - height - 14, width + 12, 16, s.p[6])
            for wx in stride(from: x + 18, to: x + width - 30, by: 38) { for wy in stride(from: floor - height + 26, to: floor - 10, by: 52) { s.box(wx, wy, 20, 30, s.r.of(0...1) > 0.45 ? s.p[1] : s.p[0]) } }
            x += width + s.r.of(0...8)
        }
    }
    s.box(0, s.h * 0.8, 1000, s.h, s.p[7])
    for index in 0..<26 { s.box(s.r.of(0...900), s.h * 0.815 + CGFloat(index) * s.h * 0.007, s.r.of(40...220), 5, s.p[index % 3 == 0 ? 1 : 0]) }
}
func coffee(_ s: inout Sheet) {
    let side: CGFloat = 250
    for row in 0...Int(s.h / side) { for column in 0..<4 {
        let x = CGFloat(column) * side, y = CGFloat(row) * side, kind = Int(s.r.of(0...4.99)), a = s.p[(row + column) % 4], b = s.p[(row * 2 + column + 1) % 4 == (row + column) % 4 ? 4 : (row * 2 + column + 1) % 4]
        s.box(x, y, side + 1, side + 1, a)
        switch kind {
        case 0: s.pie(x + 115, y + 105, 78, 0, 180, b); s.box(x + 37, y + 92, 156, 15, b); s.c.setStrokeColor(hex(b)); s.c.setLineWidth(14); s.c.strokeEllipse(in: CGRect(x: x + 172, y: y + 104, width: 44, height: 44)); s.box(x + 45, y + 200, 140, 12, b)
        case 1: s.leaf(x + 50, y + 200, 212, 135, -45, b); s.leaf(x + 60, y + 190, 184, 22, -45, a)
        case 2: s.pie(x, y, side, 0, 90, b); s.pie(x, y, side * 0.62, 0, 90, a); s.pie(x, y, side * 0.3, 0, 90, b)
        case 3: for n in 0..<3 { s.pie(x + side / 2, y + side * CGFloat(n + 1) / 3, side / 3, 180, 360, b); s.pie(x + side / 2, y + side * CGFloat(n + 1) / 3, side / 6, 180, 360, a) }
        default: s.circle(x + side / 2, y + side / 2, 96, b); s.circle(x + side / 2, y + side / 2, 58, a); s.circle(x + side / 2, y + side / 2, 24, b)
        }
    } }
}
func jazz(_ s: inout Sheet) {
    s.ground(s.p[0]); s.c.setBlendMode(.multiply)
    for index in 0..<6 { let x = s.r.of(150...850), y = s.r.of(s.h * 0.15...s.h * 0.8), r = s.r.of(110...300); index % 3 == 2 ? s.pie(x, y, r, CGFloat(index) * 45, CGFloat(index) * 45 + 180, s.p[1 + index % 4]) : s.circle(x, y, r, s.p[1 + index % 4]) }
    s.c.setBlendMode(.normal)
    let tilt = s.r.of(-120...120)
    for string in 0..<5 { let x = 380 + CGFloat(string) * 48, path = CGMutablePath(); path.move(to: CGPoint(x: x - tilt, y: -10)); path.addLine(to: CGPoint(x: x + tilt, y: s.h + 10)); s.line(path, s.p[5], 4 + CGFloat(string)) }
    for note in 0..<4 { let x = s.r.of(120...880), y = s.r.of(s.h * 0.15...s.h * 0.85); s.circle(x, y, 26, s.p[5]); s.box(x + 18, y - 130, 8, 130, s.p[5]); if note % 2 == 0 { s.box(x + 18, y - 130, 70, 20, s.p[5]) } }
}
func herb(_ s: inout Sheet) {
    s.ground(s.p[0]); let kind = Int(s.r.of(0...2.99)), bend = s.r.of(-70...70)
    let at = { (part: CGFloat, h: CGFloat) in CGPoint(x: 500 + sin(part * 2.4) * bend, y: h * (0.9 - 0.74 * part)) }
    let stem = CGMutablePath(); stem.move(to: at(0, s.h)); for n in 1...40 { stem.addLine(to: at(CGFloat(n) / 40, s.h)) }; s.line(stem, s.p[1], 12)
    for n in 1...9 {
        let part = CGFloat(n) / 10, p = at(part, s.h), long = (1.15 - part * 0.7) * s.r.of(230...280), wide = [100, 60, 170][kind] * (1.2 - part * 0.6), color = s.p[n % 2 == 0 ? 1 : 2]
        s.leaf(p.x, p.y, long, wide, -32, color); s.leaf(p.x, p.y, long, wide, -148, color)
        if kind != 1 { s.leaf(p.x, p.y, long * 0.85, 7, -32, s.p[0]); s.leaf(p.x, p.y, long * 0.85, 7, -148, s.p[0]) }
    }
    let top = at(1, s.h)
    if kind == 1 { for n in 0..<12 { s.leaf(top.x, top.y, 95, 34, CGFloat(n) * 30, s.p[3]) }; s.circle(top.x, top.y, 32, s.p[4]) } else { s.leaf(top.x, top.y + 20, 150, 70, -90, s.p[3]) }
}
func moon(_ s: inout Sheet) {
    s.ground(s.p[0]); let y = s.h * 0.42, light = s.r.of(-0.8...0.8)
    for ring in (1...7).reversed() { s.circle(500, y, 150 + CGFloat(ring) * 52, s.p[ring % 2 == 0 ? 0 : 5]) }
    s.circle(500, y, 180, s.p[1]); s.c.saveGState(); s.c.addEllipse(in: CGRect(x: 320, y: y - 180, width: 360, height: 360)); s.c.clip(); s.circle(500 + light * 360, y, 200, s.p[2]); s.c.restoreGState()
    for n in 0..<7 { let x = 140 + CGFloat(n) * 120, low = s.h * 0.88; s.circle(x, low, 38, s.p[1]); s.c.saveGState(); s.c.addEllipse(in: CGRect(x: x - 39, y: low - 39, width: 78, height: 78)); s.c.clip(); s.circle(x + (CGFloat(n) - 3) * 26, low, 40, n == 3 ? s.p[1] : s.p[2]); s.c.restoreGState() }
    for _ in 0..<40 { s.circle(s.r.of(20...980), s.r.of(20...(s.h * 0.8)), s.r.of(2...5), s.p[3]) }
}
func sea(_ s: inout Sheet) {
    s.ground(s.p[0]); let x = s.r.of(330...670), foot = s.h * 0.66
    s.shape([CGPoint(x: x, y: s.h * 0.2), CGPoint(x: -50, y: s.h * 0.02), CGPoint(x: -50, y: s.h * 0.24)], s.p[1]); s.shape([CGPoint(x: x, y: s.h * 0.2), CGPoint(x: 1050, y: s.h * 0.06), CGPoint(x: 1050, y: s.h * 0.34)], s.p[1])
    let half = { (part: CGFloat) in 44 + 46 * part }, top = s.h * 0.25
    for n in 0..<6 { let a = CGFloat(n) / 6, b = CGFloat(n + 1) / 6; s.shape([CGPoint(x: x - half(a), y: top + (foot - top) * a), CGPoint(x: x + half(a), y: top + (foot - top) * a), CGPoint(x: x + half(b), y: top + (foot - top) * b), CGPoint(x: x - half(b), y: top + (foot - top) * b)], n % 2 == 0 ? s.p[2] : s.p[3]) }
    s.box(x - 34, s.h * 0.175, 68, s.h * 0.08, s.p[1]); s.box(x - 60, s.h * 0.25, 120, 14, s.p[4]); s.pie(x, s.h * 0.178, 48, 180, 360, s.p[2])
    for row in 0..<9 { let y = s.h * 0.68 + CGFloat(row) * 62; for column in -1..<10 { let left = CGFloat(column) * 124 + (row % 2 == 0 ? 0 : 62) + 40; s.circle(left, y + 40, 62, s.p[5]); s.circle(left, y + 40, 46, s.p[3]); s.circle(left, y + 40, 28, s.p[4 + row % 2]) } }
}
func pencils(_ s: inout Sheet) {
    s.ground(s.p[0]); let count = Int(s.r.of(6...9.99)), width = 880 / CGFloat(count)
    for n in 0..<count {
        let x = 60 + CGFloat(n) * width, top = s.h * s.r.of(0.12...0.45), color = s.p[1 + n % (s.p.count - 2)], body = width * 0.78
        s.box(x, top + body, body, s.h, color); s.box(x + body * 0.33, top + body, body * 0.34, s.h, s.p.last!); s.box(x + body * 0.38, top + body, body * 0.24, s.h, color)
        s.shape([CGPoint(x: x, y: top + body + 1), CGPoint(x: x + body / 2, y: top - body * 0.5), CGPoint(x: x + body, y: top + body + 1)], 0xEBCFA4)
        s.shape([CGPoint(x: x + body * 0.34, y: top), CGPoint(x: x + body / 2, y: top - body * 0.5), CGPoint(x: x + body * 0.66, y: top)], color)
    }
}
func layers(_ s: inout Sheet) {
    s.ground(s.p[0])
    for n in 0..<7 {
        let path = CGMutablePath(), base = s.h * (0.2 + 0.12 * CGFloat(n)), a = s.r.of(120...240), b = s.r.of(0...6); path.move(to: CGPoint(x: 0, y: s.h))
        for x in stride(from: CGFloat(0), through: 1000, by: 10) { path.addLine(to: CGPoint(x: x, y: base + sin(x / a + b) * 60)) }
        path.addLine(to: CGPoint(x: 1000, y: s.h)); s.c.saveGState(); s.c.setShadow(offset: CGSize(width: 0, height: 10), blur: 24, color: hex(0, 0.25)); s.fill(path, s.p[1 + n % (s.p.count - 1)]); s.c.restoreGState()
    }
}

typealias Draw = (inout Sheet) -> Void
func context(_ width: Int, _ height: Int) -> CGContext {
    let c = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    c.translateBy(x: 0, y: CGFloat(height)); c.scaleBy(x: CGFloat(width) / 1000, y: -CGFloat(width) / 1000); return c
}
func picture(_ name: String, _ draw: Draw, _ palette: [Int], _ seed: UInt64, isWide: Bool = false) {
    let (w, h) = isWide ? (1350, 900) : (960, 1280), file = folder.appending(path: name + ".jpg")
    var sheet = Sheet(c: context(w, h), h: CGFloat(h) / CGFloat(w) * 1000, r: Random(state: seed), p: palette); draw(&sheet)
    try! FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    let out = CGImageDestinationCreateWithURL(file as CFURL, UTType.jpeg.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(out, sheet.c.makeImage()!, [kCGImageDestinationLossyCompressionQuality: 0.68] as CFDictionary); CGImageDestinationFinalize(out)
}
func slides(_ name: String, _ pages: [String], _ draw: Draw, _ palette: [Int]) {
    var box = CGRect(x: 0, y: 0, width: 1000, height: 562); let file = folder.appending(path: name + ".pdf")
    try! FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
    let c = CGContext(file as CFURL, mediaBox: &box, nil)!
    for (index, title) in pages.enumerated() {
        c.beginPDFPage(nil); c.saveGState(); c.translateBy(x: 0, y: 562); c.scaleBy(x: 1, y: -1)
        var sheet = Sheet(c: c, h: 562, r: Random(state: UInt64(index + 5)), p: palette); draw(&sheet); sheet.box(0, 400, 1000, 162, palette[0]); c.restoreGState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: c, flipped: false)
        (title as NSString).draw(at: CGPoint(x: 48, y: 56), withAttributes: [.font: NSFont.systemFont(ofSize: 44, weight: .semibold), .foregroundColor: NSColor(cgColor: hex(palette.last!))!]); c.endPDFPage()
    }
    c.closePDF()
}

let sets: [(String, Draw, [Int], Int, Int)] = [
    ("northern-lights", lights, [0x101B3B, 0x4FD1A5, 0x8AE3C4, 0x7A6BD8, 0xF6F1DC, 0x1C2C57, 0x0A1128], 6, 2),
    ("bird-atlas", bird, [0xF4E9D2, 0xE9B44C, 0x1F5673, 0xD9572B, 0x5B8E7D, 0x22252B], 12, 0),
    ("river-town", town, [0xF7E7CE, 0xF2C14E, 0xD9572B, 0x3E6990, 0xEAB595, 0x79ADA0, 0x33312E, 0x274C5E], 6, 3),
    ("corner-coffee", coffee, [0xF3E3CB, 0x7B3F27, 0xE2A25B, 0x2F4B3C, 0xD9572B], 5, 1),
    ("autumn-jazz", jazz, [0xF6EBD6, 0xE8743B, 0xF0B53C, 0x4C9C9A, 0xC63F52, 0x1F1D2B], 7, 0),
    ("herbs", herb, [0xFBF6E9, 0x2F6B4F, 0x7FA968, 0xC9853B, 0xE3B23C], 9, 0),
    ("moon-calendar", moon, [0x15183A, 0xF3E6C0, 0x232858, 0xE0A526, 0x7A3B69, 0x1D2150], 12, 0),
    ("lighthouse", sea, [0xF8D9B0, 0xFFF3D6, 0xC8412F, 0xF7F1E5, 0x1F3A5F, 0x3F7C95], 5, 1),
]
/// Other birds and herbs have other colours.
let birds = [[0xF4E9D2, 0xE9B44C, 0x1F5673, 0xD9572B, 0x5B8E7D, 0x22252B], [0xDDE8E2, 0xF7F1E5, 0xC8412F, 0x2D4A60, 0xE0A526, 0x22252B], [0xF6D8C6, 0xFBF3E4, 0x2F6B4F, 0xE8743B, 0xE3B23C, 0x2A2320], [0x20354F, 0xF2C14E, 0xF4E9D2, 0xD9572B, 0x79ADA0, 0xF4E9D2], [0xF0E3F0, 0xE9B44C, 0x7A3B69, 0x3E6990, 0xE8743B, 0x2B2030], [0xE3EBC9, 0xD9572B, 0x33312E, 0xE9B44C, 0x5B8E7D, 0x33312E]]
let herbs = [[0xFBF6E9, 0x2F6B4F, 0x7FA968, 0xC9853B, 0xE3B23C], [0x20352B, 0xA9C58B, 0x6D9A62, 0xE3B23C, 0xF6EBD6], [0xF3DCD0, 0x7A3B4E, 0xC46A6A, 0xE0A526, 0xFBF6E9], [0xE4ECEA, 0x274C5E, 0x5B8E9E, 0xD9572B, 0xF2C14E]]
for (name, draw, palette, count, wide) in sets {
    for n in 1...count { picture("projects/\(name)/\(name)-\(n)", draw, name == "bird-atlas" ? birds[(n - 1) % birds.count] : name == "herbs" ? herbs[(n - 1) % herbs.count] : palette, UInt64(n * 7 + 3), isWide: n > count - wide) }
}
picture("posts/new-pencils/pencils", pencils, [0xF3E3CB, 0xD9572B, 0x3E6990, 0xE9B44C, 0x5B8E7D, 0x7A3B69, 0x22252B], 4, isWide: true)
picture("posts/three-layers/layers", layers, [0xF6EBD6, 0xE8743B, 0xF0B53C, 0x4C9C9A], 9, isWide: true)
picture("posts/three-layers/first-colour", layers, [0xF6EBD6, 0xF0B53C], 9)
picture("posts/three-layers/second-colour", layers, [0xF6EBD6, 0xF0B53C, 0xE8743B], 9)
picture("posts/three-layers/third-colour", layers, [0xF6EBD6, 0xF0B53C, 0xE8743B, 0x1F1D2B], 9)
picture("posts/ten-days-north/fjord", lights, [0x1B2A49, 0xF2A65A, 0xF7C59F, 0xEF6F6C, 0xF6F1DC, 0x34476F, 0x101A30], 21, isWide: true)
picture("posts/ten-days-north/harbour", sea, [0xBFD7EA, 0xF7F1E5, 0xE0A526, 0x274C5E, 0x15324A, 0x5B8E9E], 13)
picture("posts/ten-days-north/village", town, [0xDCE6E4, 0xF7E3A1, 0xB23A2E, 0x2D4A60, 0xE4DCC8, 0x7C9A92, 0x22252B, 0x46707E], 31)
picture("posts/a-wall-in-four-days/wall", town, [0xF7E7CE, 0xF2C14E, 0xD9572B, 0x3E6990, 0xEAB595, 0x79ADA0, 0x33312E, 0x274C5E], 77, isWide: true)
for n in 1...3 { picture("sketches/sketch-\(n)", [bird, herb, jazz][n - 1], [0xF4F0E6, 0x8C8778, 0x55524A, 0xB9B3A2, 0x6F6B60, 0x2B2A27], UInt64(n * 13)) }
/// The icon of the website, beside its content.
let icon = context(360, 360); var sign = Sheet(c: icon, h: 1000, r: Random(state: 3), p: birds[0]); bird(&sign)
let iconFile = CGImageDestinationCreateWithURL(folder.deletingLastPathComponent().deletingLastPathComponent().appending(path: "icon.png") as CFURL, UTType.png.identifier as CFString, 1, nil)!
CGImageDestinationAddImage(iconFile, icon.makeImage()!, nil); CGImageDestinationFinalize(iconFile)
slides("talks/colour-with-three-inks/slides", ["Colour with three inks", "Paper is the first colour", "Print the light ink first", "Where two inks meet", "Leave something out"], jazz, sets[4].2)
slides("talks/a-bird-in-twelve-shapes/worksheet", ["A bird in twelve shapes", "Start with two circles", "Now the wing", "Give it a place to stand"], bird, sets[1].2)
