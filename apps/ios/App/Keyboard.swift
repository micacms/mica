import MicaContent
import SwiftUI

@MainActor func hideKeyboard() { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }

/// The next or the last input on the screen. A form does not know its inputs: they come from the model.
/// `canScroll`: a long list has only the inputs near the screen, so the page moves first when the next one is far away.
@MainActor func moveFocus(_ step: Int, canScroll: Bool = true) {
    func inputs(_ view: UIView) -> [UIView] {
        guard !view.isHidden, view.alpha > 0, view.isUserInteractionEnabled else { return [] }
        if let text = view as? UITextView { return text.isEditable ? [text] : [] }
        return view is UITextField ? [view] : view.subviews.flatMap(inputs)
    }
    guard let window = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first else { return }
    // A sheet keeps the screen below it in the window.
    var top = window.rootViewController
    while let next = top?.presentedViewController, !next.isBeingDismissed { top = next }
    guard let view = top?.view else { return }
    let all = inputs(view).map { (view: $0, place: $0.convert(CGPoint.zero, to: nil)) }.sorted { ($0.place.y, $0.place.x) < ($1.place.y, $1.place.x) }.map(
        \.view)
    guard let now = all.firstIndex(where: \.isFirstResponder) else { return hideKeyboard() }
    let next = all.indices.contains(now + step) ? all[now + step] : nil
    let way = next.map { abs($0.convert(CGPoint.zero, to: all[now]).y) } ?? .infinity
    if canScroll, way > 400,
        let page = sequence(first: all[now], next: \.superview).lazy.compactMap({ $0 as? UIScrollView }).first(where: { !($0 is UITextView) })
    {
        let field = all[now].convert(all[now].bounds, to: page)
        let inset = page.adjustedContentInset
        let last = max(-inset.top, page.contentSize.height + inset.bottom - page.bounds.height)
        let y = min(max(step > 0 ? field.minY - inset.top - 16 : field.maxY + inset.bottom + 16 - page.bounds.height, -inset.top), last)
        if abs(y - page.contentOffset.y) > 1 {
            page.contentOffset.y = y
            Task {
                try? await Task.sleep(for: .milliseconds(50))
                moveFocus(step, canScroll: false)
            }
            return
        }
    }
    guard let next else { return hideKeyboard() }
    next.becomeFirstResponder()
}

/// The buttons over the keyboard in a form.
/// The keyboard comes when the new screen is in its place: iOS does not take it before.
@MainActor func focusSoon(_ focus: () -> Void) async {
    try? await Task.sleep(for: .milliseconds(500))
    if !Task.isCancelled { focus() }
}

struct KeyboardBar: ToolbarContent {
    var body: some ToolbarContent {
        ToolbarItemGroup(placement: .keyboard) {
            Button {
                moveFocus(-1)
            } label: {
                Image(systemName: "chevron.up")
            }.accessibilityLabel("Previous field")
            Button {
                moveFocus(1)
            } label: {
                Image(systemName: "chevron.down")
            }.accessibilityLabel("Next field")
            Spacer()
            Button("Done", action: hideKeyboard).font(.headline)
        }
    }
}
