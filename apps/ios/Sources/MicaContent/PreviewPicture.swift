import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

/// How a page wants a picture. The names are the ones of Astro's images.
public struct PreviewPicture: Sendable, CustomStringConvertible {
    public var width: Int?, height: Int?
    public var fit = "cover", position = "center"

    public init(width: Int? = nil, height: Int? = nil, fit: String? = nil, position: String? = nil) {
        (self.width, self.height) = (width, height)
        self.fit = fit ?? "cover"
        self.position = position ?? "center"
    }

    public var description: String { "\(width ?? 0)x\(height ?? 0) \(fit) \(position)" }
    /// No phone shows more points than this.
    private static let widest = 1600

    static func isPicture(_ path: String) -> Bool {
        ["jpg", "jpeg", "png", "webp", "avif", "gif", "heic", "tif", "tiff", "svg"].contains((path as NSString).pathExtension.lowercased())
    }

    /// The width, the height and the format, upright, as Astro notes them.
    static func size(of file: URL) -> [Any]? {
        guard let source = CGImageSourceCreateWithURL(file as CFURL, nil),
            let facts = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
            let width = facts[kCGImagePropertyPixelWidth] as? Int, let height = facts[kCGImagePropertyPixelHeight] as? Int
        else { return nil }
        let isTurned = (facts[kCGImagePropertyOrientation] as? Int ?? 1) > 4
        let format = (CGImageSourceGetType(source) as String?).flatMap { UTType($0)?.preferredFilenameExtension } ?? "jpeg"
        return [isTurned ? height : width, isTurned ? width : height, format]
    }

    static func type(of data: Data) -> String { data.starts(with: [0x89, 0x50]) ? "image/png" : "image/jpeg" }

    /// The picture in this size: a JPEG, or a PNG when something shows through it.
    func make(from file: URL) -> Data? {
        guard let source = CGImageSourceCreateWithURL(file as CFURL, nil), let all = Self.size(of: file), let w = all[0] as? Int, let h = all[1] as? Int, w > 0,
            h > 0
        else { return nil }
        let own = CGSize(width: w, height: h)
        var goal = CGSize(width: CGFloat(width ?? 0), height: CGFloat(height ?? 0))
        if goal.width == 0, goal.height == 0 { goal = own }
        if goal.width == 0 { goal.width = goal.height * own.width / own.height }
        if goal.height == 0 { goal.height = goal.width * own.height / own.width }
        let less = min(1, CGFloat(Self.widest) / goal.width)
        goal = CGSize(width: goal.width * less, height: goal.height * less)
        let crops = fit == "cover" && width != nil && height != nil
        let scale = min(1, crops ? max(goal.width / own.width, goal.height / own.height) : min(goal.width / own.width, goal.height / own.height))
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true,
            kCGImageSourceThumbnailMaxPixelSize: max(1, Int((max(own.width, own.height) * scale).rounded(.up))),
        ]
        guard var image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
        if crops {
            // A small original keeps its size, and only its form changes.
            let form = goal.width / goal.height
            let (iw, ih) = (CGFloat(image.width), CGFloat(image.height))
            let part = iw / ih > form ? CGSize(width: ih * form, height: ih) : CGSize(width: iw, height: iw / form)
            let (x, y) = place
            let frame = CGRect(x: (iw - part.width) * x, y: (ih - part.height) * y, width: part.width, height: part.height).integral
            image = image.cropping(to: frame) ?? image
        }
        let shows = ![.none, .noneSkipFirst, .noneSkipLast].contains(image.alphaInfo)
        let out = NSMutableData()
        guard let target = CGImageDestinationCreateWithData(out, (shows ? UTType.png : .jpeg).identifier as CFString, 1, nil) else { return nil }
        CGImageDestinationAddImage(target, image, [kCGImageDestinationLossyCompressionQuality: 0.8] as CFDictionary)
        return CGImageDestinationFinalize(target) ? out as Data : nil
    }

    /// The part that stays: `top`, `right top`, or `30% 70%`, such as a focus point of a photo.
    private var place: (x: CGFloat, y: CGFloat) {
        var (x, y): (CGFloat?, CGFloat?) = (nil, nil)
        for word in position.lowercased().split(separator: " ") {
            switch word {
            case "left": x = 0
            case "right": x = 1
            case "top": y = 0
            case "bottom": y = 1
            default:
                guard let share = Double(word.replacing("%", with: "")).map({ CGFloat(min(max($0 / 100, 0), 1)) }) else { continue }
                if x == nil { x = share } else { y = share }
            }
        }
        return (x ?? 0.5, y ?? 0.5)
    }
}
