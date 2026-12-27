import SwiftUI

/// How a list names the way out of it.
struct RemovalWords {
    var swipe: LocalizedStringKey = "Delete"
    var menu: LocalizedStringKey = "Delete"
    var symbol = "trash"
    static let favourite = RemovalWords(swipe: "Remove", menu: "Remove from favourites", symbol: "star.slash")
}

/// A row that a swipe to the left deletes, as in every list of iOS: a short swipe shows the button, and a long one deletes.
struct SwipeRow<ID: Hashable, Content: View>: View {
    let id: ID
    /// The row of the list that shows its button.
    @Binding var open: ID?
    var isOff = false
    var words = RemovalWords()
    /// Asks the person before the row goes; it returns false when there is nothing to ask.
    var asks: () async -> Bool = { false }
    let delete: () async -> Void
    @ViewBuilder let content: Content
    @State private var offset: CGFloat = 0
    @State private var size = CGSize.zero
    @State private var isFull = false
    @State private var isGone = false
    @State private var isAsking = false

    private let button: CGFloat = 96

    var body: some View {
        content
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.surface)
            .overlay { if open == id { Color.clear.contentShape(.rect).onTapGesture { close() }.accessibilityHidden(true) } }
            .offset(x: offset)
            .background(alignment: .trailing) {
                if offset < 0 {
                    Button {
                        remove()
                    } label: {
                        Text(words.swipe).text(.strong).foregroundStyle(Color.surface).fixedSize()
                            .frame(width: button).frame(maxWidth: .infinity, maxHeight: .infinity, alignment: isFull ? .leading : .trailing)
                            .background(Color.danger).contentShape(.rect)
                    }
                    .buttonStyle(.plain).frame(width: -offset).clipped()
                }
            }
            .background { SwipeSensor(isOff: isOff || isGone, isOpen: open == id) { follow($0) } }
            .onGeometryChange(for: CGSize.self) {
                $0.size
            } action: {
                if !isGone { size = $0 }
            }
            .frame(maxHeight: isGone ? 0 : nil, alignment: .top)
            .clipped()
            .sensoryFeedback(.impact, trigger: isFull) { _, now in now }
            .onChange(of: open) { if open != id, offset != 0, !isGone { withAnimation(.easeOut(duration: 0.2)) { offset = 0 } } }
            .accessibilityActions { if !isOff { Button(words.menu) { remove() } } }
    }

    private func follow(_ step: SwipeView.Step) {
        switch step {
        case .moved(let distance):
            if open != id { open = nil }
            offset = min(0, max(-size.width, (open == id ? -button : 0) + distance))
            let now = -offset > size.width * 0.6
            if now != isFull { withAnimation(.easeOut(duration: 0.15)) { isFull = now } }
        case .ended(let speed):
            if isFull, speed < 300 {
                remove()
            } else if speed < -300 || speed < 300 && -offset > button / 2 {
                open = id
                withAnimation(.easeOut(duration: 0.2)) {
                    offset = -button
                    isFull = false
                }
            } else {
                close()
            }
        }
    }

    private func close() {
        if open == id { open = nil }
        withAnimation(.easeOut(duration: 0.2)) {
            offset = 0
            isFull = false
        }
    }

    private func remove() {
        guard !isGone, !isAsking else { return }
        isAsking = true
        Task {
            let hasQuestion = await asks()
            isAsking = false
            if hasQuestion { close() } else { leave() }
        }
    }

    private func leave() {
        withAnimation(.easeOut(duration: 0.2)) {
            offset = -size.width
            isGone = true
        } completion: {
            Task {
                open = nil
                await delete()
                // The next row can take the place of this one: it must not start as a row that is gone.
                var still = Transaction()
                still.disablesAnimations = true
                withTransaction(still) {
                    offset = 0
                    isFull = false
                    isGone = false
                }
            }
        }
    }
}

private struct SwipeSensor: UIViewRepresentable {
    let isOff: Bool, isOpen: Bool
    let follow: (SwipeView.Step) -> Void
    func makeUIView(context: Context) -> SwipeView { SwipeView() }
    func updateUIView(_ view: SwipeView, context: Context) {
        view.isOff = isOff
        view.isOpen = isOpen
        view.follow = follow
    }
}

/// Lies behind a row and watches the page for a swipe over it. The page scrolls only when the finger goes up or down.
final class SwipeView: UIView, UIGestureRecognizerDelegate {
    enum Step {
        case moved(CGFloat)
        case ended(CGFloat)
    }
    var isOff = false, isOpen = false
    var follow: (Step) -> Void = { _ in }
    private lazy var pan = UIPanGestureRecognizer(target: self, action: #selector(panned))

    override func didMoveToWindow() {
        super.didMoveToWindow()
        pan.view?.removeGestureRecognizer(pan)
        guard window != nil else { return }
        pan.delegate = self
        pan.maximumNumberOfTouches = 1
        page?.addGestureRecognizer(pan)
    }

    private var page: UIScrollView? { sequence(first: self as UIView, next: \.superview).lazy.compactMap { $0 as? UIScrollView }.first }

    @objc private func panned() {
        switch pan.state {
        case .began, .changed: follow(.moved(pan.translation(in: self).x))
        case .ended: follow(.ended(pan.velocity(in: self).x))
        case .cancelled, .failed: follow(.ended(0))
        default: break
        }
    }

    func gestureRecognizer(_ pan: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool { !isOff && bounds.contains(touch.location(in: self)) }
    override func gestureRecognizerShouldBegin(_ recognizer: UIGestureRecognizer) -> Bool {
        guard recognizer === pan else { return true }
        let way = pan.velocity(in: self)
        // To the right, a closed row leaves the finger to the way back.
        return abs(way.x) > abs(way.y) && (way.x < 0 || isOpen)
    }
    func gestureRecognizer(_ pan: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool { other === page?.panGestureRecognizer }
}
