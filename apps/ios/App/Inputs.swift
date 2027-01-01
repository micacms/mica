import MicaContent
import SwiftUI

struct Issue: View {
    let text: String
    var body: some View { Text(verbatim: text).font(.footnote).foregroundStyle(Color.danger).fixedSize(horizontal: false, vertical: true) }
}

/// A field: its label, its control, and what helps or is wrong.
struct Field<Control: View>: View {
    /// Nil when it stands above the row.
    var label: String?
    var help: String?
    var issue: String?
    /// The input itself tells VoiceOver its label.
    var isTyped = false
    @ViewBuilder let control: Control

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            if let label { Text(verbatim: label).font(.footnote).foregroundStyle(Color.inkSubtle).accessibilityHidden(isTyped) }
            control
            if let issue { Issue(text: issue) }
            if let help { Help(verbatim: help) }
        }
    }
}

extension Color {
    /// Lighter than a value, and still dark enough to read that a field needs one.
    static var placeholder: Color { .inkSubtle.opacity(0.75) }
}

/// A line of text, or several.
struct TextInput: View {
    @Binding var text: String
    let label: String
    var prompt: String?
    var font = Font.body
    var lines: ClosedRange<Int> = 1...6
    /// Return goes to the next field, and not to a new line.
    var isLine = false
    /// Its place in the `fieldOrder` of the page.
    var id: String?
    @State private var typed: String
    /// What this input gave away while a person types: an answer that comes late must not replace newer letters.
    @State private var sent = Sent()
    private final class Sent { var texts: Set<String> = [] }
    @FocusState private var isActive: Bool
    @Environment(\.goesOn) private var goesOn
    @Environment(\.fieldOrder) private var order

    init(
        text: Binding<String>, label: String, prompt: String? = nil, font: Font = .body, lines: ClosedRange<Int> = 1...6, isLine: Bool = false,
        id: String? = nil
    ) {
        _text = text
        self.label = label
        self.prompt = prompt
        self.font = font
        self.lines = lines
        self.isLine = isLine
        self.id = id
        _typed = State(initialValue: text.wrappedValue)
    }

    var body: some View {
        TextField(text: $typed, prompt: Text(verbatim: prompt ?? "").foregroundStyle(Color.placeholder), axis: .vertical) { Text(verbatim: label) }
            .font(font)
            .lineLimit(lines)
            .focused($isActive).modifier(InOrder(id: id))
            .submitLabel(!isLine ? .return : goesOn == nil && order == nil ? .done : .next)
            .accessibilityLabel(Text(verbatim: label))
            .frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
            .onTapGesture { isActive = true }
            .task { if goesOn != nil, text.isEmpty { await focusSoon { isActive = true } } }
            .onChange(of: typed) { _, now in
                if now.plainLines != now {
                    // A paste from another system. The change comes here again.
                    typed = now.plainLines
                } else if isLine, now.contains(where: \.isNewline) {
                    let plain = now.filter { !$0.isNewline }
                    // Return alone, in any place; the keyboard can also correct the last word with it.
                    let isReturn = plain == text || now.count == plain.count + 1 && now.last?.isNewline == true
                    typed = isReturn ? plain : now.split(whereSeparator: \.isNewline).joined(separator: " ")
                    // The text without the new line goes to the form first.
                    if isReturn { if let goesOn { Task { goesOn() } } else if let order { order.go(1) } else { hideKeyboard() } }
                } else if now != text {
                    sent.texts.insert(now)
                    text = now
                }
            }
            .onChange(of: text) { _, now in if now != typed, !(isActive && sent.texts.contains(now)) { typed = now } }
            .onChange(of: isActive) {
                sent.texts = []
                if !isActive, typed != text { typed = text }
            }
    }
}
