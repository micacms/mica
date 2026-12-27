import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

public enum Photo {
    /// A photo for the website: upright, not larger than needed, as JPEG, and without the place where it was taken.
    static func jpeg(from data: Data, longestSide: Int = 2400) throws -> Data {
        let out = NSMutableData()
        guard let source = CGImageSourceCreateWithData(data as CFData, nil), let image = small(source, longestSide),
            let target = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil)
        else { throw EngineError(message: String(localized: "This file is not a photo that the app can read.")) }
        CGImageDestinationAddImage(target, image, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
        guard CGImageDestinationFinalize(target) else { throw EngineError(message: String(localized: "The photo could not be saved.")) }
        return out as Data
    }

    /// A small picture for a list.
    public static func thumbnail(of file: URL, longestSide: Int) -> CGImage? {
        CGImageSourceCreateWithURL(file as CFURL, nil).flatMap { small($0, longestSide) }
    }

    private static func small(_ source: CGImageSource, _ longestSide: Int) -> CGImage? {
        CGImageSourceCreateThumbnailAtIndex(
            source, 0,
            [
                kCGImageSourceCreateThumbnailFromImageAlways: true,
                kCGImageSourceCreateThumbnailWithTransform: true,
                kCGImageSourceThumbnailMaxPixelSize: longestSide,
            ] as CFDictionary)
    }
}
