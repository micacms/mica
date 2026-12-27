import MicaContent
import SwiftUI

/// The native control for a kind of field. A kind that is not here is shown, and cannot be changed.
struct FieldView: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    let help: String?
    @Environment(\.isQuestion) private var isQuestion

    var body: some View {
        Group {
            if node.kind == "boolean" {
                VStack(alignment: .leading, spacing: 6) {
                    Toggle(isOn: Binding(get: { node.on ?? false }, set: { editor.set(node, $0) })) { FieldLabel(label: label, required: node.required) }.tint(
                        Color.malachite
                    ).frame(minHeight: 44)
                    if let issue = node.issue { Issue(text: issue) }
                    if let help { Help(verbatim: help) }
                }
            } else if isQuestion {
                VStack(alignment: .leading, spacing: 6) {
                    control
                    if let issue = node.issue { Issue(text: issue) }
                }
            } else {
                Field(label: label, required: node.required, help: help, issue: node.issue) { control }
            }
        }
        // A person can still open a file that they cannot change.
        .disabled(node.locked && node.kind != "media")
    }

    @ViewBuilder private var control: some View {
        switch node.kind {
        case "text": input(isLine: true)
        case "email": input(isLine: true).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "url": input(isLine: true).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "id": input(.code, isLine: true).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "textarea": input(lines: (node.lines ?? 4)...max(12, node.lines ?? 0))
        case "richText":
            if let (text, blocks) = editor.richText(node) {
                NavigationLink {
                    RichTextScreen(workspace: workspace, editor: editor, node: node, label: label, text: text, blocks: blocks)
                } label: {
                    HStack(alignment: .top, spacing: 8) {
                        if let plain = node.plain, !plain.isEmpty {
                            Text(verbatim: plain).text(.body).lineLimit(8).multilineTextAlignment(.leading)
                        } else {
                            Text("Write a text").text(.body).foregroundStyle(Color.inkSubtle)
                        }
                        Spacer(minLength: 0)
                        Chevron().padding(.top, 3)
                    }
                    .inputFrame(isWrong: node.issue != nil)
                }
                .buttonStyle(.plain)
            } else {
                input(lines: 5...30)
                Help("This text has parts that only its source can show. Change the words, and leave the signs as they are.")
            }
        case "number":
            NumberInput(editor: editor, node: node)
            if node.issue == nil, let limits { Help(limits) }
        case "date":
            DateInput(editor: editor, node: node, label: label)
            if editor.fromPhoto.contains(node.id) { PhotoHint() }
        case "color": ColorInput(editor: editor, node: node, label: label)
        case "select", "relation": ChoiceInput(workspace: workspace, editor: editor, node: node, label: label)
        case "tags":
            NavigationLink {
                TagsScreen(editor: editor, node: node, label: label)
            } label: {
                ChipsFrame(texts: node.chosen ?? [], empty: "New tag", isWrong: node.issue != nil)
            }.buttonStyle(.plain)
        case "location":
            PlaceInput(editor: editor, node: node, label: label)
            if editor.fromPhoto.contains(node.id) { PhotoHint() }
        case "media": PhotosInput(workspace: workspace, editor: editor, node: node, label: label)
        default: Text("This app cannot change this field yet.").text(.body).inputFrame().disabled(true)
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

    private func input(_ style: TextStyle = .body, lines: ClosedRange<Int> = 1...6, isLine: Bool = false) -> some View {
        VStack(alignment: .trailing, spacing: 4) {
            TextInput(
                text: Binding(get: { node.text ?? "" }, set: { editor.set(node, $0) }), label: label, prompt: node.placeholder, style: style, lines: lines,
                isWrong: node.issue != nil, isLine: isLine)
            if editor.suggested.contains(node.id) { SuggestionHint() }
            // Only when the limit gets close, as in the Mica editor, and with the same count.
            if let limit = node.limit, let count = node.text?.utf16.count, Double(count) > Double(limit) * 0.7 {
                Text(verbatim: "\(count) / \(limit)").text(.help).monospacedDigit().foregroundStyle(count > limit ? Color.danger : .inkSubtle)
                    .accessibilityLabel("\(count) of \(limit) characters")
            }
        }
    }
}
