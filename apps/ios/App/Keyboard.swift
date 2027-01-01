import MicaContent
import SwiftUI

@MainActor func hideKeyboard() { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }

/// The keyboard comes when the new screen is in its place: iOS does not take it before.
@MainActor func focusSoon(_ focus: () -> Void) async {
    try? await Task.sleep(for: .milliseconds(500))
    if !Task.isCancelled { focus() }
}

/// The fields of a page that take the keyboard, in their order.
@MainActor struct FieldOrder {
    struct Stop { let field: String, row: String }
    let stops: [Stop]
    let focus: FocusState<String?>.Binding
    let page: ScrollViewProxy

    func stop(_ step: Int) -> Stop? {
        guard let now = stops.firstIndex(where: { $0.field == focus.wrappedValue }), stops.indices.contains(now + step) else { return nil }
        return stops[now + step]
    }

    func go(_ step: Int) {
        guard let next = stop(step) else { return hideKeyboard() }
        // A long list has only the rows near the screen.
        page.scrollTo(next.row)
        Task {
            try? await Task.sleep(for: .milliseconds(50))
            focus.wrappedValue = next.field
        }
    }
}

extension EnvironmentValues {
    @Entry var fieldOrder: FieldOrder?
}

extension View {
    /// Return and the buttons over the keyboard go from one of these fields to the next.
    func fieldOrder(_ stops: [FieldOrder.Stop]) -> some View { modifier(Ordered(stops: stops)) }
}

private struct Ordered: ViewModifier {
    let stops: [FieldOrder.Stop]
    @FocusState private var focus: String?

    func body(content: Content) -> some View {
        ScrollViewReader { page in
            let order = FieldOrder(stops: stops, focus: $focus, page: page)
            content.environment(\.fieldOrder, order).toolbar { KeyboardBar(order: order) }
        }
    }
}

/// The buttons over the keyboard in a form.
struct KeyboardBar: ToolbarContent {
    var order: FieldOrder?

    var body: some ToolbarContent {
        ToolbarItemGroup(placement: .keyboard) {
            if let order, order.stops.count > 1 {
                Button("Previous field", systemImage: "chevron.up") { order.go(-1) }.disabled(order.stop(-1) == nil)
                Button("Next field", systemImage: "chevron.down") { order.go(1) }.disabled(order.stop(1) == nil)
            }
            Spacer()
            Button("Done", action: hideKeyboard).font(.headline)
        }
    }
}

/// Binds an input to its place in the order of the page, if it has one.
struct InOrder: ViewModifier {
    let id: String?
    @Environment(\.fieldOrder) private var order
    func body(content: Content) -> some View { if let id, let order { content.focused(order.focus, equals: id) } else { content } }
}
