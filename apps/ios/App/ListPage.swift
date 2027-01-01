import MicaContent
import SwiftUI

/// A page of rows, as the lists and forms of iOS have it, in the colours of Mica.
struct ListPage<Content: View>: View {
    let title: String
    var isLarge = false
    @ViewBuilder let content: Content

    var body: some View {
        List { Group { content }.listRowBackground(Color.surface) }
            .micaList()
            .scrollDismissesKeyboard(.interactively)
            .messages()
            .navigationTitle(title).navigationBarTitleDisplayMode(isLarge ? .large : .inline)
    }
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

extension View {
    /// The actions of VoiceOver for a row in a list with `moves`: nobody can drag with it.
    func movable(_ index: Int, of count: Int, _ move: @escaping (_ from: Int, _ to: Int) -> Void) -> some View {
        accessibilityActions {
            if index > 0 { Button("Move up") { move(index, index - 1) } }
            if index < count - 1 { Button("Move down") { move(index, index + 1) } }
        }
    }
}

extension DynamicViewContent {
    /// People hold a row and move it. Such a row has no context menu: it would come with the same touch. `to` is its place after the move: it counts without the row itself.
    func moves(when isOn: Bool = true, _ move: @escaping (_ from: Int, _ to: Int) -> Void) -> some DynamicViewContent {
        onMove(
            perform: isOn
                ? { rows, to in
                    guard let from = rows.first else { return }
                    let after = to > from ? to - 1 : to
                    if after != from { move(from, after) }
                } : nil)
    }
}

/// The last row of a page: it takes something away.
struct RemoveButton: View {
    let title: Text
    let remove: () -> Void
    var body: some View { Button(role: .destructive, action: remove) { title.foregroundStyle(Color.danger).frame(maxWidth: .infinity) } }
}

/// An entry or a part that is not published yet, at the end of its row.
struct DraftMark: View {
    let text: Text
    var body: some View {
        HStack(spacing: 5) {
            Circle().fill(.glint).frame(width: 8, height: 8)
            text.font(.subheadline).foregroundStyle(Color.inkSubtle)
        }
        .fixedSize().accessibilityElement(children: .combine)
    }
}
