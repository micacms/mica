import MicaContent
import SwiftUI

/// A page of rows, as the lists and forms of iOS have it, in the colours of Mica.
struct ListPage<Content: View>: View {
    let title: String
    var isLarge = false
    @ViewBuilder let content: Content

    var body: some View {
        List { Group { content }.listRowBackground(Color.surface) }
            .listStyle(.insetGrouped).scrollContentBackground(.hidden).background(Color.ground)
            .scrollDismissesKeyboard(.interactively)
            .environment(\.isInRow, true)
            .messages()
            .navigationTitle(title).navigationBarTitleDisplayMode(isLarge ? .large : .inline)
    }
}

extension EnvironmentValues {
    /// The row of a list is the frame of a field.
    @Entry var isInRow = false
}

/// What the whole app has to say, at the bottom of each page: the way back from the last step, and how far a long action is.
private struct AppMessages: ViewModifier {
    @Environment(Shell.self) private var shell: Shell?
    @Environment(AppModel.self) private var app: AppModel?
    /// The forms wait for this, so each page says why.
    private var work: Work? { shell == nil ? nil : app?.workspace?.work.flatMap { $0.isLong ? $0 : nil } }

    func body(content: Content) -> some View {
        content.safeAreaBar(edge: .bottom, spacing: 0) {
            VStack(spacing: 0) {
                if let step = shell?.step, step.isValid() { StepBack(step: step) { shell?.takeBack() } }
                if let work { WorkInset(work: work, host: app?.website?.address?.host.name) }
            }
        }
        .animation(.easeOut(duration: 0.2), value: work == nil)
    }
}

extension View {
    func messages() -> some View { modifier(AppMessages()) }

    /// A panel or a text that stands between the sections, without a row around it.
    func bare() -> some View { listRowInsets(EdgeInsets()).listRowBackground(Color.clear).listRowSeparator(.hidden) }

    /// The one action that a page is for.
    func mainButton() -> some View { buttonStyle(MainButton()).buttonSizing(.flexible).controlSize(.large) }
}

/// The system writes in white on the button, also on the light green and the light red of a dark screen.
private struct MainButton: PrimitiveButtonStyle {
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        Button(role: configuration.role, action: configuration.trigger) {
            configuration.label.foregroundStyle(isEnabled ? AnyShapeStyle(Color.onMalachite) : AnyShapeStyle(.secondary))
        }.buttonStyle(.glassProminent)
    }
}

/// The handle of a row that people can move. It always shows, and a touch on it starts the move of the list at once.
/// The row needs `onMove` around it: without this handle, a person holds the row first.
struct ReorderHandle: View {
    let name: String
    /// Nobody can drag with VoiceOver. Nil at the end of the list.
    var up: (() -> Void)?
    var down: (() -> Void)?

    var body: some View {
        Image(systemName: "line.3.horizontal").foregroundStyle(.tertiary).frame(width: 44, height: 44).background { Mark() }
            .padding(.trailing, -12).padding(.vertical, -6)
            .accessibilityElement().accessibilityLabel("Move \(name)")
            .accessibilityActions {
                if let up { Button("Move up", action: up) }
                if let down { Button("Move down", action: down) }
            }
    }

    private struct Mark: UIViewRepresentable {
        func makeUIView(context: Context) -> Pad { Pad() }
        func updateUIView(_ pad: Pad, context: Context) {}
    }

    /// Marks the place of the handle. The touch belongs to one recogniser on the list, which wins over a tap on the row and over the scrolling.
    /// A list of SwiftUI is a collection view. If that changes one day, people hold a row to move it.
    fileprivate final class Pad: UIView {
        override func didMoveToWindow() {
            super.didMoveToWindow()
            guard window != nil, let list = sequence(first: self as UIView, next: \.superview).lazy.compactMap({ $0 as? UICollectionView }).first else {
                return
            }
            if !(list.gestureRecognizers ?? []).contains(where: { $0 is Reorder }) { list.addGestureRecognizer(Reorder()) }
        }
    }

    private final class Reorder: UILongPressGestureRecognizer, UIGestureRecognizerDelegate {
        /// From the finger to the middle of the row.
        private var offset = 0.0
        private var moves = false
        private var list: UICollectionView? { view as? UICollectionView }

        init() {
            super.init(target: nil, action: nil)
            minimumPressDuration = 0
            allowableMovement = .infinity
            delegate = self
            addTarget(self, action: #selector(follow))
        }

        private func hasPad(_ view: UIView, at point: CGPoint) -> Bool {
            view is Pad ? view.bounds.contains(view.convert(point, from: list)) : view.subviews.contains { hasPad($0, at: point) }
        }

        func gestureRecognizer(_ me: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
            guard let list, let path = list.indexPathForItem(at: touch.location(in: list)), let cell = list.cellForItem(at: path) else { return false }
            return hasPad(cell, at: touch.location(in: list))
        }
        func gestureRecognizer(_ me: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool { true }

        @objc private func follow() {
            guard let list else { return }
            let finger = location(in: list)
            switch state {
            case .began:
                hideKeyboard()
                guard let path = list.indexPathForItem(at: finger), let cell = list.cellForItem(at: path) else { return }
                offset = cell.center.y - finger.y
                moves = list.beginInteractiveMovementForItem(at: path)
                if moves { UIImpactFeedbackGenerator(style: .medium).impactOccurred() }
            case .changed: if moves { list.updateInteractiveMovementTargetPosition(CGPoint(x: list.bounds.midX, y: finger.y + offset)) }
            case .ended: if moves { list.endInteractiveMovement() }
            default: if moves { list.cancelInteractiveMovement() }
            }
        }
    }
}

extension Array {
    /// The indexes of `onMove` as the place of one row before and after: `after` counts without the row itself.
    static func step(_ from: IndexSet, _ to: Int) -> (from: Int, to: Int)? {
        guard let first = from.first else { return nil }
        let after = to > first ? to - 1 : to
        return after == first ? nil : (first, after)
    }
}

/// An entry or a part that is not published yet, at the end of its row.
struct DraftMark: View {
    let text: LocalizedStringKey
    var body: some View {
        HStack(spacing: 5) {
            Circle().fill(.glint).frame(width: 8, height: 8)
            Text(text).font(.subheadline).foregroundStyle(.secondary)
        }
        .fixedSize().accessibilityElement(children: .combine)
    }
}
