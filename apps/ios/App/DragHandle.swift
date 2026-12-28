import SwiftUI

struct DragHandle: UIViewRepresentable {
    /// How long a finger rests on it before it moves something.
    var hold: TimeInterval = 0
    var tap: (() -> Void)?
    let follow: (HandleView.Step) -> Void
    func makeUIView(context: Context) -> HandleView { HandleView(hold: hold) }
    func updateUIView(_ view: HandleView, context: Context) {
        view.follow = follow
        view.tap = tap
    }
}

/// Follows a finger, so that the page does not scroll in its place. At the edge of the page it scrolls on.
final class HandleView: UIView {
    enum Step {
        case began
        case moved(CGSize)
        case ended(Bool)
    }
    var follow: (Step) -> Void = { _ in }
    var tap: (() -> Void)?
    private weak var page: UIScrollView?
    private var start = CGPoint.zero
    private var finger = CGPoint.zero
    private var clock: CADisplayLink?
    private var lastStep: CFTimeInterval?

    init(hold: TimeInterval = 0) {
        super.init(frame: .zero)
        let press = UILongPressGestureRecognizer(target: self, action: #selector(pressed))
        press.minimumPressDuration = hold
        if hold == 0 { press.allowableMovement = .infinity } else { addGestureRecognizer(UITapGestureRecognizer(target: self, action: #selector(tapped))) }
        addGestureRecognizer(press)
    }
    required init?(coder: NSCoder) { nil }

    @objc private func pressed(_ press: UIGestureRecognizer) { track(press.state, press.location(in: nil)) }

    @objc private func tapped() { tap?() }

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
        case .changed: follow(.moved(way))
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

    /// The finger in the content of the page: it moves also while the page scrolls.
    private var place: CGPoint { page?.convert(finger, from: nil) ?? finger }
    private var way: CGSize { CGSize(width: place.x - start.x, height: place.y - start.y) }

    @objc private func scroll(_ clock: CADisplayLink) {
        guard let page else { return }
        let edge: CGFloat = 96
        let inset = page.adjustedContentInset
        let y = place.y - page.contentOffset.y
        let above = inset.top + edge - y
        let below = y - (page.bounds.height - inset.bottom - edge)
        let push = above > 0 ? -min(above / edge, 1) : max(0, min(below / edge, 1))
        let last = max(-inset.top, page.contentSize.height + inset.bottom - page.bounds.height)
        // By the time since the last step: a slow phone scrolls as fast as a quick one.
        let time = min(clock.timestamp - (lastStep ?? clock.timestamp), 0.1)
        lastStep = clock.timestamp
        let next = min(max(page.contentOffset.y + (push * 700 + (push < 0 ? -200 : 200)) * time, -inset.top), last)
        guard push != 0, next != page.contentOffset.y else { return }
        page.contentOffset.y = next
        follow(.moved(way))
    }
}
