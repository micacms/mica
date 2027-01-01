import MicaContent
import SwiftUI

/// A drawing for a part of the website, which its model can name.
struct Icon: View {
    let name: String
    @ScaledMetric private var size: CGFloat

    init(_ name: String, _ size: CGFloat = 16) {
        self.name = name
        _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
    }

    var body: some View { Image(decorative: name).resizable().frame(width: size, height: size) }
}

/// Two things next to each other. With the very large text sizes of iOS there is no room for that, and the second one goes below.
struct Beside<First: View, Second: View>: View {
    var alignment = VerticalAlignment.center
    var spacing: CGFloat = 12
    @ViewBuilder let first: First
    @ViewBuilder let second: Second
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        if size.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 6) {
                first
                second
            }.frame(maxWidth: .infinity, alignment: .leading)
        } else {
            HStack(alignment: alignment, spacing: spacing) {
                first
                Spacer(minLength: 0)
                second
            }
        }
    }
}

struct Notice<Action: View>: View {
    enum Kind { case success, warning, error }
    let kind: Kind
    let text: Text
    var detail: String?
    /// Something still goes on.
    var isBusy = false
    @ViewBuilder var action: Action
    @State private var showsDetail = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                if isBusy {
                    ProgressView().frame(width: 20, height: 20)
                } else {
                    Image(systemName: kind == .success ? "checkmark.circle" : "exclamationmark.triangle").accessibilityHidden(true)
                }
                text.foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true)
            }
            action
            if let detail {
                Button {
                    showsDetail.toggle()
                } label: {
                    HStack(spacing: 6) {
                        Image(systemName: "chevron.down").imageScale(.small).rotationEffect(.degrees(showsDetail ? 180 : 0))
                        Text("Details")
                    }
                }
                .font(.subheadline).buttonStyle(.plain).foregroundStyle(Color.inkMuted).frame(minHeight: 28)
                if showsDetail { Text(verbatim: detail).font(.subheadline.monospaced()).foregroundStyle(Color.ink).textSelection(.enabled) }
            }
        }
        .foregroundStyle(kind == .success ? Color.malachite : kind == .error ? .danger : .ink)
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(kind == .success ? Color.malachiteSoft : kind == .error ? .dangerSoft : .glintSoft, in: .rect(cornerRadius: 26))
    }
}

extension Notice where Action == EmptyView {
    init(kind: Kind, text: Text, detail: String? = nil) { self.init(kind: kind, text: text, detail: detail) { EmptyView() } }
}

/// Puts small pieces next to each other, and into the next line when the line is full.
struct Flow: Layout {
    var gap: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { places(proposal.width ?? .infinity, subviews).size }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (view, place) in zip(subviews, places(bounds.width, subviews).points) {
            view.place(
                at: CGPoint(x: bounds.minX + place.x, y: bounds.minY + place.y),
                proposal: ProposedViewSize(width: min(bounds.width, view.sizeThatFits(.unspecified).width), height: nil))
        }
    }

    private func places(_ width: CGFloat, _ views: Subviews) -> (points: [CGPoint], size: CGSize) {
        var points: [CGPoint] = []
        var x: CGFloat = 0
        var y: CGFloat = 0
        var height: CGFloat = 0
        var widest: CGFloat = 0
        for view in views {
            var size = view.sizeThatFits(.unspecified)
            // One that is wider than a line gets more lines.
            if size.width > width { size = view.sizeThatFits(ProposedViewSize(width: width, height: nil)) }
            if x > 0, x + size.width > width {
                x = 0
                y += height + gap
                height = 0
            }
            points.append(CGPoint(x: x, y: y))
            x += size.width + gap
            height = max(height, size.height)
            widest = max(widest, x - gap)
        }
        return (points, CGSize(width: min(widest, width), height: y + height))
    }
}

/// Something is on its way. It shows only after a moment, so that a quick answer does not flicker.
struct Waiting: View {
    @State private var isSlow = false
    var body: some View {
        ProgressView().opacity(isSlow ? 1 : 0).frame(maxWidth: .infinity)
            .task {
                try? await Task.sleep(for: .milliseconds(300))
                isSlow = true
            }
    }
}
