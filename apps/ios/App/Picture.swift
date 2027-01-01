import MicaContent
import SwiftUI

/// A picture of the media library, read small. One in Git LFS comes to this phone when a screen shows it.
struct Picture: View {
    let workspace: Workspace
    let path: String
    let side: Int
    var fills = true
    @State private var image: CGImage?
    @State private var isLoading = false
    @Environment(\.screenHeight) private var screenHeight

    /// On the screen, or almost: a long list does not get all its images at once.
    @State private var isNear = false

    private struct Need: Equatable { let file: URL, date: Date?, tries: Int, isNear: Bool }

    var body: some View {
        // Somebody else can put another image in the same place.
        let _ = workspace.version
        let file = workspace.file(path)
        let date = (try? FileManager.default.attributesOfItem(atPath: file.path))?[.modificationDate] as? Date
        ZStack {
            Color.ground
            if let image = image ?? Thumbnails.find(file, date, side) {
                Image(decorative: image, scale: 1).resizable().aspectRatio(contentMode: fills ? .fill : .fit)
            } else if isLoading {
                ProgressView()
            } else {
                Image(systemName: "photo").foregroundStyle(.tertiary)
            }
        }
        .onGeometryChange(for: Bool.self) { [screenHeight] place in
            let frame = place.frame(in: .global)
            return frame.maxY > -200 && frame.minY < screenHeight + 200
        } action: {
            isNear = $0
        }
        .task(id: Need(file: file, date: date, tries: date == nil ? workspace.tries : 0, isNear: date != nil || isNear)) {
            isLoading = false
            if date == nil {
                image = nil
                guard isNear else { return }
                isLoading = true
                // Not for a row that only passes by.
                try? await Task.sleep(for: .milliseconds(150))
                guard !Task.isCancelled else { return }
                await workspace.load(path)
                guard !Task.isCancelled else { return }
                isLoading = false
            }
            if let known = Thumbnails.find(file, date, side) {
                image = known
                return
            }
            let side = side
            let small = await Task.detached { Photo.thumbnail(of: file, longestSide: side) }.value
            // Another image can be in this place by now.
            if !Task.isCancelled {
                image = small
                Thumbnails.keep(small, file, date, side)
            }
        }
    }
}

/// The small pictures of this run of the app, so that a row that comes back has its picture at once.
@MainActor private enum Thumbnails {
    private final class Box {
        let image: CGImage
        init(_ image: CGImage) { self.image = image }
    }
    private static let all = {
        let all = NSCache<NSString, Box>()
        all.totalCostLimit = 60_000_000
        return all
    }()

    private static func key(_ file: URL, _ date: Date?, _ side: Int) -> NSString {
        "\(side) \(date?.timeIntervalSinceReferenceDate ?? 0) \(file.path)" as NSString
    }
    static func find(_ file: URL, _ date: Date?, _ side: Int) -> CGImage? { date == nil ? nil : all.object(forKey: key(file, date, side))?.image }
    static func keep(_ image: CGImage?, _ file: URL, _ date: Date?, _ side: Int) {
        guard let image, date != nil else { return }
        all.setObject(Box(image), forKey: key(file, date, side), cost: image.bytesPerRow * image.height)
    }
}
