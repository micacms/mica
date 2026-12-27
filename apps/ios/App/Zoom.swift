import MicaContent
import SwiftUI

/// A picture that opens as large as the screen, to look at a detail.
struct Zoomable<Content: View>: View {
    let workspace: Workspace
    let path: String
    @ViewBuilder let content: Content
    @State private var isLarge = false

    var body: some View {
        Button {
            hideKeyboard()
            isLarge = true
        } label: {
            content.overlay(alignment: .bottomTrailing) {
                Icon("maximize-2", 16).foregroundStyle(Color.ink).padding(8).background(Color.surface.opacity(0.9), in: .circle).padding(8)
            }
            .contentShape(.rect)
        }
        .buttonStyle(.plain).accessibilityLabel("Show the image large")
        .fullScreenCover(isPresented: $isLarge) { ZoomScreen(workspace: workspace, path: path) }
    }
}

struct ZoomScreen: View {
    let workspace: Workspace
    let path: String
    @State private var image: UIImage?
    @State private var hasFailed = false
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        ZStack {
            Color.black
            if let image {
                ZoomView(image: image) { dismiss() }
            } else if hasFailed {
                Text("The file is not on this phone yet. Try again when you have a connection.").text(.body).foregroundStyle(.white).multilineTextAlignment(
                    .center
                ).padding(32)
            } else {
                ProgressView().tint(.white)
            }
        }
        .ignoresSafeArea()
        .overlay(alignment: .topTrailing) {
            Button {
                dismiss()
            } label: {
                Icon("x", 20).foregroundStyle(.white).frame(width: 44, height: 44).background(.black.opacity(0.5), in: .circle).contentShape(.circle)
            }
            .buttonStyle(.plain).padding(12).accessibilityLabel("Close")
        }
        .statusBarHidden()
        .task {
            await workspace.load(path)
            let file = workspace.file(path)
            // Sharp at a large zoom, and still small enough for the memory of a phone.
            let large = await Task.detached { Photo.thumbnail(of: file, longestSide: 5000) }.value
            image = large.map { UIImage(cgImage: $0) }
            hasFailed = large == nil
        }
    }
}

/// Two fingers or a double tap zoom, as in the Photos app. A pull down closes.
private struct ZoomView: UIViewRepresentable {
    let image: UIImage
    let close: () -> Void

    func makeUIView(context: Context) -> ZoomScroll { ZoomScroll(image, close) }
    func updateUIView(_ view: ZoomScroll, context: Context) {}
}

final class ZoomScroll: UIScrollView, UIScrollViewDelegate {
    private let picture: UIImageView
    private let close: () -> Void
    private var seen = CGSize.zero

    init(_ image: UIImage, _ close: @escaping () -> Void) {
        picture = UIImageView(image: image)
        self.close = close
        super.init(frame: .zero)
        delegate = self
        contentInsetAdjustmentBehavior = .never
        showsVerticalScrollIndicator = false
        showsHorizontalScrollIndicator = false
        alwaysBounceVertical = true
        decelerationRate = .fast
        addSubview(picture)
        let tap = UITapGestureRecognizer(target: self, action: #selector(tapped))
        tap.numberOfTapsRequired = 2
        addGestureRecognizer(tap)
    }
    required init?(coder: NSCoder) { nil }

    override func layoutSubviews() {
        super.layoutSubviews()
        if bounds.size != seen, let size = picture.image?.size, size.width > 0, size.height > 0, bounds.width > 0 {
            // The first look, or the phone turned: the whole picture.
            seen = bounds.size
            zoomScale = 1
            let fit = min(bounds.width / size.width, bounds.height / size.height)
            picture.frame = CGRect(x: 0, y: 0, width: size.width * fit, height: size.height * fit)
            contentSize = picture.frame.size
            maximumZoomScale = max(4, 2 / fit)
        }
        // In the middle while it is smaller than the screen.
        picture.frame.origin = CGPoint(x: max(0, (bounds.width - picture.frame.width) / 2), y: max(0, (bounds.height - picture.frame.height) / 2))
    }

    func viewForZooming(in view: UIScrollView) -> UIView? { picture }
    func scrollViewDidEndDragging(_ view: UIScrollView, willDecelerate: Bool) { if zoomScale <= 1.01, contentOffset.y < -70 { close() } }

    @objc private func tapped(_ tap: UITapGestureRecognizer) { zoom(at: tap.location(in: picture)) }
    func zoom(at place: CGPoint) {
        guard zoomScale < 1.01 else { return setZoomScale(1, animated: true) }
        let scale = min(3, maximumZoomScale)
        let size = CGSize(width: bounds.width / scale, height: bounds.height / scale)
        zoom(to: CGRect(x: place.x - size.width / 2, y: place.y - size.height / 2, width: size.width, height: size.height), animated: true)
    }
}
