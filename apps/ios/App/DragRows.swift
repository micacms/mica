import MicaContent
import SwiftUI

/// The rows of a list: people drag them by the handle at the end of each row, and delete one with a swipe. A long press shows what else they can do.
struct DragRows<Item: Identifiable, Content: View>: View {
    let items: [Item]
    let name: (Item) -> String
    var canMove = true
    var canDelete: (Item) -> Bool = { _ in false }
    /// Asks the person before a row goes; it returns false when there is nothing to ask.
    var asks: (Item) -> Bool = { _ in false }
    var delete: (Item, Int) async -> Void = { _, _ in }
    /// Nil when nobody can copy a row.
    var copy: ((Item, Int) -> Void)?
    /// The old and the new index of a row.
    let move: (Int, Int) -> Void
    @ViewBuilder let content: (Item, Int) -> Content
    @State private var heights: [Item.ID: CGFloat] = [:]
    @State private var drag: Drag?
    @State private var swiped: Item.ID?

    private struct Drag { let from: Int; var target: Int; var offset: CGFloat = 0; var isOver = false }
    private var sizes: [CGFloat] { items.map { heights[$0.id] ?? 0 } }

    var body: some View {
        VStack(spacing: 0) {
            ForEach(Array(items.enumerated()), id: \.element.id) { index, item in
                let isDragged = drag?.from == index
                SwipeRow(id: item.id, open: $swiped, isOff: !canDelete(item), asks: { asks(item) }, delete: { await delete(item, index) }) {
                    HStack(spacing: 0) {
                        content(item, index).contextMenu { menu(item, index) }
                        if canMove, items.count > 1 { handle(item, index).padding(.trailing, 4) }
                    }
                }
                .background { Color.surface.shadow(color: .black.opacity(isDragged ? 0.15 : 0), radius: 8, y: 2) }
                .overlay(alignment: .top) { if index > 0 || isDragged { Line() } }
                .overlay(alignment: .bottom) { if isDragged { Line() } }
                .onGeometryChange(for: CGFloat.self) { $0.size.height } action: { heights[item.id] = $0 }
                .offset(y: offset(index))
                .zIndex(isDragged ? 1 : 0)
                .animation(drag == nil || isDragged ? nil : .easeOut(duration: 0.15), value: drag?.target)
            }
        }
        .sensoryFeedback(.selection, trigger: drag?.target)
        .onChange(of: items.count) { drag = nil }
    }

    @ViewBuilder private func menu(_ item: Item, _ index: Int) -> some View {
        if let copy { Button { hideKeyboard(); copy(item, index) } label: { Label("Duplicate", systemImage: "plus.square.on.square") } }
        if canDelete(item) {
            Button(role: .destructive) { hideKeyboard(); if !asks(item) { Task { await delete(item, index) } } } label: { Label("Delete", systemImage: "trash") }
        }
    }

    private func handle(_ item: Item, _ index: Int) -> some View {
        // The handle of the lists of iOS.
        Image(systemName: "line.3.horizontal").font(.body).foregroundStyle(Color(uiColor: .tertiaryLabel)).frame(width: 44, height: 44)
            .overlay { DragHandle { follow(index, $0) } }
            .accessibilityElement()
            .accessibilityLabel("Move \(name(item))")
            // Nobody can drag with VoiceOver.
            .accessibilityActions {
                if index > 0 { Button("Move up") { move(index, index - 1) } }
                if index < items.count - 1 { Button("Move down") { move(index, index + 1) } }
            }
    }

    private func offset(_ index: Int) -> CGFloat {
        // A row can leave while another one moves.
        guard let drag, items.indices.contains(drag.from) else { return 0 }
        if index == drag.from { return drag.offset }
        let height = sizes[drag.from]
        if index > drag.from, index <= drag.target { return -height }
        return index < drag.from && index >= drag.target ? height : 0
    }

    private func follow(_ index: Int, _ step: HandleView.Step) {
        if case .began = step, drag == nil { hideKeyboard(); swiped = nil; drag = Drag(from: index, target: index) }
        guard var now = drag, now.from == index, !now.isOver, items.indices.contains(index) else { return }
        switch step {
        case .began: break
        case .moved(let distance):
            let before = sizes[..<index].reduce(0, +), after = sizes[(index + 1)...].reduce(0, +)
            now.offset = min(max(distance, -before), after)
            now.target = DragOrder.target(of: index, offset: now.offset, heights: sizes)
            drag = now
        case .ended(let isDone):
            now.isOver = true
            if !isDone { now.target = index }
            now.offset = DragOrder.distance(from: index, to: now.target, heights: sizes)
            withAnimation(.easeOut(duration: 0.15)) { drag = now } completion: { land(now) }
        }
    }

    /// The rows are where they belong already, so the new order must not move them again.
    private func land(_ end: Drag) {
        guard drag?.isOver == true else { return }
        var still = Transaction()
        still.disablesAnimations = true
        withTransaction(still) {
            if end.target != end.from, items.indices.contains(end.from), items.indices.contains(end.target) { move(end.from, end.target) }
            drag = nil
        }
    }
}

private struct DragHandle: UIViewRepresentable {
    let follow: (HandleView.Step) -> Void
    func makeUIView(context: Context) -> HandleView { HandleView() }
    func updateUIView(_ view: HandleView, context: Context) { view.follow = follow }
}

/// Follows a finger from the first touch, so that the page does not scroll in its place. At the edge of the page it scrolls on.
final class HandleView: UIView {
    enum Step { case began, moved(CGFloat), ended(Bool) }
    var follow: (Step) -> Void = { _ in }
    private weak var page: UIScrollView?
    private var start: CGFloat = 0
    private var finger = CGPoint.zero
    private var clock: CADisplayLink?
    private var lastStep: CFTimeInterval?

    init() {
        super.init(frame: .zero)
        let press = UILongPressGestureRecognizer(target: self, action: #selector(pressed))
        press.minimumPressDuration = 0
        press.allowableMovement = .infinity
        addGestureRecognizer(press)
    }
    required init?(coder: NSCoder) { nil }

    @objc private func pressed(_ press: UIGestureRecognizer) { track(press.state, press.location(in: nil)) }

    /// `point` is a place in the window.
    func track(_ state: UIGestureRecognizer.State, _ point: CGPoint) {
        finger = point
        switch state {
        case .began:
            page = sequence(first: self as UIView, next: \.superview).lazy.compactMap { $0 as? UIScrollView }.first
            start = place
            follow(.began)
            lastStep = nil
            clock = CADisplayLink(target: self, selector: #selector(scroll))
            clock?.add(to: .main, forMode: .common)
        case .changed: follow(.moved(place - start))
        default: stop(state == .ended)
        }
    }

    override func willMove(toWindow window: UIWindow?) { if window == nil { stop(false) } }

    private func stop(_ isDone: Bool) {
        guard let clock else { return }
        clock.invalidate()
        self.clock = nil
        follow(.ended(isDone))
    }

    /// The height of the finger in the content of the page: it grows also while the page scrolls.
    private var place: CGFloat { page?.convert(finger, from: nil).y ?? finger.y }

    @objc private func scroll(_ clock: CADisplayLink) {
        guard let page else { return }
        let edge: CGFloat = 96, inset = page.adjustedContentInset, y = place - page.contentOffset.y
        let above = inset.top + edge - y, below = y - (page.bounds.height - inset.bottom - edge)
        let push = above > 0 ? -min(above / edge, 1) : max(0, min(below / edge, 1))
        let last = max(-inset.top, page.contentSize.height + inset.bottom - page.bounds.height)
        // By the time since the last step: a slow phone scrolls as fast as a quick one.
        let time = min(clock.timestamp - (lastStep ?? clock.timestamp), 0.1)
        lastStep = clock.timestamp
        let next = min(max(page.contentOffset.y + (push * 700 + (push < 0 ? -200 : 200)) * time, -inset.top), last)
        guard push != 0, next != page.contentOffset.y else { return }
        page.contentOffset.y = next
        follow(.moved(place - start))
    }
}
