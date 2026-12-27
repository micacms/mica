import MicaContent
import SwiftUI

/// What belongs to the whole app: the tab that shows, and the last thing that somebody deleted.
@MainActor @Observable
final class Shell {
    enum Tab: Hashable {
        case content, images, publish
        /// A favourite, by its name in the model.
        case part(String)
    }
    struct Step: Identifiable {
        let id = UUID()
        let text: String
        /// False as soon as something else changed that the way back needs.
        let isValid: () -> Bool
        let back: () -> Void
    }

    var tab = Tab.content
    /// The collection that opens by itself, for entries that came from the share menu.
    var part: Part?
    private(set) var step: Step?

    /// Offers the way back for a few seconds.
    func offer(_ text: String, while isValid: @escaping () -> Bool = { true }, _ back: @escaping () -> Void) {
        let new = Step(text: text, isValid: isValid, back: back)
        withAnimation(.easeOut(duration: 0.2)) { step = new }
        UIAccessibility.post(notification: .announcement, argument: text)
        Task {
            // VoiceOver needs time to come to the button.
            try? await Task.sleep(for: .seconds(UIAccessibility.isVoiceOverRunning ? 20 : 6))
            if step?.id == new.id { withAnimation(.easeOut(duration: 0.2)) { step = nil } }
        }
    }

    func takeBack() {
        let last = step
        withdraw()
        if last?.isValid() == true { last?.back() }
    }

    func withdraw() { if step != nil { withAnimation(.easeOut(duration: 0.2)) { step = nil } } }
}

struct StepBack: View {
    let step: Shell.Step
    let back: () -> Void
    var body: some View {
        HStack(spacing: 8) {
            Text(verbatim: step.text).text(.label).foregroundStyle(Color.onBar).lineLimit(2)
            Spacer(minLength: 0)
            Button("Undo", action: back).text(.label).foregroundStyle(Color.glint).frame(minHeight: 44).padding(.horizontal, 8).contentShape(.rect)
        }
        .padding(.leading, 16).padding(.trailing, 8).padding(.vertical, 2)
        .background(Color.bar, in: .rect(cornerRadius: 14))
        .padding(.horizontal, 16).padding(.bottom, 8).frame(maxWidth: 560)
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }
}
