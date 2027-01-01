import MicaContent
import SwiftUI

/// The native control for a kind of field, as one row of a form or as a few. A kind that is not here is shown, and cannot be changed.
struct FieldView: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    let help: String?
    @Environment(\.isTitled) private var isTitled
    @Environment(\.mostLines) private var mostLines

    // A person can still open a file that they cannot change.
    var body: some View { control.disabled(node.locked && node.kind != "media") }

    @ViewBuilder private var control: some View {
        switch node.kind {
        case "text": input()
        case "email": input().keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "url": input().keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "id": input(.subheadline.monospaced()).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "textarea": input(lines: 1...(mostLines ?? max(12, node.lines ?? 0)), isLine: false)
        case "richText":
            if let (text, blocks) = editor.richText(node) {
                NavigationLink {
                    RichTextScreen(workspace: workspace, editor: editor, node: node, label: label, text: text, blocks: blocks)
                } label: {
                    field { Value(text: node.plain ?? "", empty: "Write a text") }
                }
            } else {
                input(lines: 5...30, isLine: false)
                Help("This text has parts that only its source can show. Change the words, and leave the signs as they are.")
            }
        case "number":
            field(isTyped: true) {
                NumberInput(editor: editor, node: node)
                if node.issue == nil, let limits { Help(limits) }
            }
        case "boolean":
            noted { Toggle(isOn: Binding(get: { node.on ?? false }, set: { editor.set(node, $0) })) { Text(verbatim: label) }.tint(Color.malachite) }
        case "date":
            noted {
                DateInput(editor: editor, node: node, label: label)
                if editor.fromPhoto.contains(node.id) { PhotoHint() }
            }
        case "color": noted { ColorInput(editor: editor, node: node, label: label) }
        case "select", "relation":
            if node.multiple == true || editor.choices(node).count > 20 {
                NavigationLink {
                    ChoicesPage(title: label, workspace: workspace, editor: editor, node: node) {}
                } label: {
                    let options = editor.choices(node)
                    let names = (node.chosen ?? []).map { one in options.first { $0.value == one }?.label ?? one }
                    field { Value(text: names.joined(separator: ", "), empty: node.required ? "Required" : "None") }
                }
            } else {
                noted { ChoiceInput(workspace: workspace, editor: editor, node: node, label: label) }
            }
        case "tags":
            NavigationLink {
                TagsPage(title: label, editor: editor, node: node) {}
            } label: {
                field { Value(text: (node.chosen ?? []).joined(separator: ", "), empty: node.required ? "Required" : "None") }
            }
        case "location": PlaceInput(editor: editor, node: node, label: label, help: help)
        case "media": field { PhotosInput(workspace: workspace, editor: editor, node: node, label: label) }
        default: field { Text("This app cannot change this field yet.").foregroundStyle(Color.inkSubtle) }
        }
    }

    /// The label above the value.
    private func field(isTyped: Bool = false, @ViewBuilder _ value: () -> some View) -> some View {
        Field(label: isTitled ? nil : label, help: help, issue: node.issue, isTyped: isTyped, control: value)
    }

    /// The control has the label itself.
    private func noted(@ViewBuilder _ control: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            control()
            if let issue = node.issue { Issue(text: issue) }
            if let help { Help(verbatim: help) }
        }
    }

    /// Nobody needs to read that a price is not below zero.
    private var limits: LocalizedStringKey? {
        // A year has no sign for the thousands.
        let words = { (number: Double) in
            number.formatted(.number.grouping(abs(number) < 10_000 ? .never : .automatic).precision(.fractionLength(0...10)).locale(Speech.shared.locale))
        }
        switch (node.least, node.most) {
        case (let least?, let most?): return "From \(words(least)) to \(words(most))"
        case (nil, let most?): return "At most \(words(most))"
        case (let least?, nil) where least != 0: return "At least \(words(least))"
        default: return nil
        }
    }

    private func input(_ font: Font = .body, lines: ClosedRange<Int> = 1...6, isLine: Bool = true) -> some View {
        // The place of an example cannot also say that the field needs a value.
        let isMarked = node.required && node.isEmpty && node.placeholder != nil
        return Field(
            label: isTitled ? nil : isMarked ? "\(label) · \(String(localized: "Required"))" : label, help: help, issue: node.issue, isTyped: true
        ) {
            TextInput(
                text: Binding(get: { node.text ?? "" }, set: { editor.set(node, $0) }), label: label,
                prompt: node.placeholder ?? (node.required ? String(localized: "Required") : nil), font: font, lines: lines, isLine: isLine)
            if editor.suggested.contains(node.id) { SuggestionHint() }
            // Only when the limit gets close, as in the Mica editor, and with the same count.
            if let limit = node.limit, let count = node.text?.utf16.count, Double(count) > Double(limit) * 0.7 {
                Text(verbatim: "\(count) / \(limit)").font(.footnote).monospacedDigit().foregroundStyle(count > limit ? Color.danger : .inkSubtle)
                    .frame(maxWidth: .infinity, alignment: .trailing).accessibilityLabel("\(count) of \(limit) characters")
            }
        }
    }
}

/// What a field has now, in a row that opens a page to change it.
struct Value: View {
    let text: String
    let empty: LocalizedStringKey
    var body: some View {
        if text.isEmpty { Text(empty).foregroundStyle(Color.placeholder) } else { Text(verbatim: text).lineLimit(3).multilineTextAlignment(.leading) }
    }
}

extension EnvironmentValues {
    /// The label of the field stands above its row already.
    @Entry var isTitled = false
}
