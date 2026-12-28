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
    var required = false
    var help: String?
    var issue: String?
    /// The input itself tells VoiceOver its label.
    var isTyped = false
    @ViewBuilder let control: Control
    @Environment(\.isInRow) private var isInRow

    var body: some View {
        VStack(alignment: .leading, spacing: isInRow ? 3 : 6) {
            if let label {
                if isInRow {
                    Text(verbatim: label).font(.footnote).foregroundStyle(.secondary).accessibilityHidden(isTyped)
                } else {
                    FieldLabel(label: label, required: required)
                }
            }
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

struct FieldLabel: View {
    let label: String
    var required = false
    var style = TextStyle.label
    var body: some View {
        Text(words).text(style).accessibilityLabel(Text(verbatim: required ? "\(label), \(String(localized: "required"))" : label))
    }

    /// The star stays with the last word.
    private var words: AttributedString {
        var name = AttributedString(label)
        name.foregroundColor = .ink
        guard required else { return name }
        var star = AttributedString("\u{202F}*")
        star.foregroundColor = .danger
        return name + star
    }
}

private struct InputFrame: ViewModifier {
    let isActive: Bool, isWrong: Bool
    @Environment(\.isEnabled) private var isEnabled
    @Environment(\.isInRow) private var isInRow

    func body(content: Content) -> some View {
        if isInRow { content.frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect) } else { framed(content) }
    }

    private func framed(_ content: Content) -> some View {
        content
            .foregroundStyle(isEnabled ? Color.ink : .inkSubtle)
            .padding(.horizontal, 12).padding(.vertical, 9)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .background(isEnabled ? Color.surface : .sidebar, in: .rect(cornerRadius: 6))
            .overlay {
                RoundedRectangle(cornerRadius: 6).strokeBorder(isWrong ? Color.danger : .lineStrong)
                if isActive { RoundedRectangle(cornerRadius: 9).strokeBorder(Color.strata, lineWidth: 2).padding(-4) }
            }
            .contentShape(.rect)
    }
}

extension View {
    func inputFrame(isActive: Bool = false, isWrong: Bool = false) -> some View { modifier(InputFrame(isActive: isActive, isWrong: isWrong)) }
}

/// A line of text, or several, in the frame of an input.
struct TextInput: View {
    @Binding var text: String
    let label: String
    var prompt: String?
    var style = TextStyle.body
    var lines: ClosedRange<Int> = 1...6
    var isWrong = false
    /// Return goes to the next field, and not to a new line.
    var isLine = false
    @State private var typed: String
    /// What this input gave away while a person types: an answer that comes late must not replace newer letters.
    @State private var sent = Sent()
    private final class Sent { var texts: Set<String> = [] }
    @FocusState private var isActive: Bool
    @Environment(\.goesOn) private var goesOn

    init(
        text: Binding<String>, label: String, prompt: String? = nil, style: TextStyle = .body, lines: ClosedRange<Int> = 1...6, isWrong: Bool = false,
        isLine: Bool = false
    ) {
        _text = text
        self.label = label
        self.prompt = prompt
        self.style = style
        self.lines = lines
        self.isWrong = isWrong
        self.isLine = isLine
        _typed = State(initialValue: text.wrappedValue)
    }

    var body: some View {
        TextField(text: $typed, prompt: Text(verbatim: prompt ?? "").foregroundStyle(Color.placeholder), axis: .vertical) { Text(verbatim: label) }
            .text(style)
            .lineLimit(lines)
            .focused($isActive)
            .submitLabel(isLine ? .next : .return)
            .accessibilityLabel(Text(verbatim: label))
            .inputFrame(isActive: isActive, isWrong: isWrong)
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
                    if isReturn { if let goesOn { Task { goesOn() } } else { moveFocus(1) } }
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

struct SearchInput: View {
    @Binding var text: String
    var prompt: LocalizedStringKey = "Search"
    /// Somebody is about to type.
    var starts: () -> Void = {}
    @FocusState private var isActive: Bool
    var body: some View {
        HStack(spacing: 8) {
            Icon("search").foregroundStyle(Color.inkSubtle)
            TextField(text: $text, prompt: Text(prompt).foregroundStyle(Color.inkSubtle)) { Text(prompt) }.text(.body).submitLabel(.search).focused($isActive)
                .autocorrectionDisabled()
            if !text.isEmpty {
                Button {
                    text = ""
                } label: {
                    Icon("x")
                }.foregroundStyle(Color.inkSubtle).accessibilityLabel("Clear")
            }
        }
        .inputFrame(isActive: isActive)
        .onChange(of: isActive) { if isActive { starts() } }
    }
}
