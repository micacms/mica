import MicaContent
import SwiftUI

/// A new entry as a few questions: what it must have, one after the other, and then an overview to add more.
/// The questions come from the model: they are the fields that would stop a publish.
struct Assistant {
    let workspace: Workspace
    let editor: Editor
    let showForm: () -> Void, postpone: () -> Void, discard: () -> Void, finish: () -> Void

    enum Screen: Hashable {
        /// `asked`: the fields of the questions up to this one, which is the last.
        case question(asked: [String])
        case overview(asked: [String])
    }

    /// Only the way to a screen counts, so a person can go back, change an answer, and go on.
    @MainActor func next(after asked: [String]) -> Screen {
        editor.missing().first { !asked.contains($0) }.map { .question(asked: asked + [$0]) } ?? .overview(asked: asked)
    }

    @MainActor @ViewBuilder func view(_ screen: Screen) -> some View {
        switch screen {
        case .question(let asked): QuestionScreen(assistant: self, asked: asked)
        case .overview(let asked): OverviewScreen(assistant: self, asked: asked)
        }
    }
}

extension EnvironmentValues {
    /// The question above the field has its label and its help.
    @Entry var isQuestion = false
    /// The keyboard opens with the screen, and Return goes on.
    @Entry var goesOn: (@MainActor () -> Void)?
}

/// One field on a screen of its own.
private struct QuestionScreen: View {
    let assistant: Assistant
    let asked: [String]
    /// From the overview: the way goes back there.
    var isExtra = false
    @State private var next: Assistant.Screen?
    @Environment(\.dismiss) private var dismiss

    private var editor: Editor { assistant.editor }
    private var field: String { asked.last ?? "" }

    var body: some View {
        let missing = editor.missing()
        let isMissing = missing.contains(field)
        let rest = missing.count { !asked.contains($0) }
        Page(title: String(localized: "New: \(editor.part.single ?? editor.part.label)")) {
            if !isExtra, asked.count + rest > 1 { Progress(step: asked.count, of: asked.count + rest) }
            if let node = editor.node(field) {
                let shown = Shown(node, nil)
                HStack(alignment: .top, spacing: 12) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(verbatim: shown.label).text(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                        if shown.node.id != node.id, !isExtra, (node.nodes?.count ?? 0) > 1 { Help(verbatim: shown.node.languageName) }
                        if let help = shown.help { Help(verbatim: help) }
                    }
                    Spacer(minLength: 0)
                    if node.id != editor.part.photo { NewPicture(assistant: assistant) }
                }
                control(node, shown)
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            VStack(spacing: 4) {
                Button {
                    go()
                } label: {
                    isExtra ? Text("Done") : Text("Continue")
                }.buttonStyle(MicaButton(kind: .primary, isWide: true)).disabled(isMissing && !hasStart)
                if isMissing, !isExtra {
                    // Without a title there is no entry yet, so there is nothing to go on with.
                    if editor.id != nil || missing.first != field {
                        Button("Skip") { next = assistant.next(after: asked) }.buttonStyle(MicaButton(kind: .ghost))
                    } else if !editor.isUntouched || editor.isLoading {
                        Button("Finish it later", action: assistant.postpone).buttonStyle(MicaButton(kind: .ghost))
                    }
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 8).frame(maxWidth: 720).frame(maxWidth: .infinity).background(Color.ground)
        }
        .toolbar { if !isExtra { Exits(assistant: assistant) } }
        .navigationDestination(item: $next) { assistant.view($0) }
    }

    @ViewBuilder private func control(_ node: Node, _ shown: Shown) -> some View {
        if isExtra, node.localized == true, let texts = node.nodes, texts.count > 1 {
            ForEach(texts) { FieldView(workspace: assistant.workspace, editor: editor, node: $0, label: $0.languageName, help: nil) }
        } else if !shown.node.isSimple {
            FieldSections(workspace: assistant.workspace, editor: editor, nodes: [node], language: .constant(nil))
        } else if shown.node.kind == "date" {
            inline(DateInput(editor: editor, node: shown.node, label: shown.label, isOpen: true), shown.node)
        } else if ["select", "relation", "tags"].contains(shown.node.kind) {
            // The options are on the page itself: nobody has to open a field first.
            Group {
                if shown.node.kind == "tags" {
                    TagsList(editor: editor, node: shown.node)
                } else {
                    ChoicesList(workspace: assistant.workspace, editor: editor, node: shown.node) {
                        // The tick shows first.
                        Task {
                            try? await Task.sleep(for: .milliseconds(250))
                            if next == nil { go() }
                        }
                    }
                }
            }
            .environment(\.isQuestion, true)
            if let issue = shown.node.issue { Issue(text: issue) }
        } else {
            FieldView(workspace: assistant.workspace, editor: editor, node: shown.node, label: shown.label, help: nil)
                .environment(\.isQuestion, true).environment(\.goesOn, answer(shown.node))
        }
    }

    private func inline(_ input: DateInput, _ node: Node) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Card { input }
            if editor.fromPhoto.contains(node.id) { PhotoHint() }
            if let issue = node.issue { Issue(text: issue) }
        }
    }

    private func answer(_ node: Node) -> (@MainActor () -> Void)? {
        if node.isTyped { return go }
        return nil
    }

    /// The calendar shows a day from the start, and Continue takes it.
    private var emptyDate: Node? { editor.node(field).flatMap { $0.kind == "date" && $0.isEmpty ? $0 : nil } }
    private var hasStart: Bool { emptyDate != nil }

    private func go() {
        if let node = emptyDate { DateInput(editor: editor, node: node, label: "").takeStart() }
        guard !editor.missing().contains(field) else { return }
        editor.save()
        if isExtra { dismiss() } else { next = assistant.next(after: asked) }
    }
}

/// What the entry has, and what it can still get.
private struct OverviewScreen: View {
    let assistant: Assistant
    let asked: [String]
    @State private var opened: String?

    private var editor: Editor { assistant.editor }

    var body: some View {
        let missing = editor.missing()
        let nodes = editor.form.nodes.filter { !$0.locked && $0.kind != "id" }
        let open = missing.compactMap(editor.node)
        let isOpen = { (node: Node) in missing.contains { $0 == node.id || $0.hasPrefix(node.id + ".") } }
        Page(title: String(localized: "New: \(editor.part.single ?? editor.part.label)")) {
            HStack(alignment: .top, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(verbatim: editor.form.title).text(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                    if missing.isEmpty {
                        Help("It has all that it needs. Add more now, or at any time later.")
                    } else {
                        Help("You can publish it when nothing is missing.")
                    }
                }
                Spacer(minLength: 0)
                NewPicture(assistant: assistant)
            }
            if !open.isEmpty { section("Still missing") { rows(open) { row($0, icon: "circle-alert") } } }
            let empty = nodes.filter { $0.isEmpty && !isOpen($0) }
            let filled = nodes.filter { !$0.isEmpty && !isOpen($0) }
            if !empty.isEmpty { section("Add more") { rows(empty) { row($0, icon: "plus") } } }
            if !filled.isEmpty { section("Already in it") { rows(filled) { row($0, icon: nil) } } }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            Button("Done", action: assistant.finish).buttonStyle(MicaButton(kind: .primary, isWide: true))
                .padding(.horizontal, 16).padding(.vertical, 8).frame(maxWidth: 720).frame(maxWidth: .infinity).background(Color.ground)
        }
        .toolbar { Exits(assistant: assistant) }
        .navigationDestination(item: $opened) { QuestionScreen(assistant: assistant, asked: [$0], isExtra: true) }
        .sensoryFeedback(.success, trigger: missing.isEmpty) { _, isComplete in isComplete }
    }

    private func section(_ title: LocalizedStringKey, @ViewBuilder _ content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader)
            Card { content() }
        }
    }

    private func rows(_ nodes: [Node], _ row: @escaping (Node) -> some View) -> some View {
        ForEach(nodes) { node in
            if node.id != nodes.first?.id { Line() }
            row(node)
        }
    }

    private func row(_ node: Node, icon: String?) -> some View {
        Button {
            opened = node.id
        } label: {
            HStack(spacing: 12) {
                if let icon { Icon(icon, 20).foregroundStyle(icon == "plus" ? Color.malachite : .danger) }
                VStack(alignment: .leading, spacing: 1) {
                    if icon == nil {
                        Help(verbatim: node.label)
                        Text(verbatim: node.words(editor)).text(.body).foregroundStyle(Color.ink).lineLimit(2)
                    } else {
                        Text(verbatim: node.label).text(.body).foregroundStyle(Color.ink)
                    }
                }
                Spacer(minLength: 0)
                Chevron()
            }
            .multilineTextAlignment(.leading)
        }
        .buttonStyle(RowButton())
    }
}

/// The ways out of the assistant. The first screen has Cancel too.
private struct Exits: ToolbarContent {
    let assistant: Assistant
    @State private var asks = false

    var body: some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Menu {
                Button {
                    assistant.showForm()
                } label: {
                    Label("Show all fields", systemImage: "list.bullet.rectangle")
                }
                if assistant.editor.id == nil, !assistant.editor.isUntouched {
                    Button {
                        assistant.postpone()
                    } label: {
                        Label("Finish it later", systemImage: "clock")
                    }
                }
                Button(role: .destructive) {
                    asks = true
                } label: {
                    Label("Discard", systemImage: "trash")
                }
            } label: {
                Image(systemName: "ellipsis")
            }
            .accessibilityLabel("More")
            .confirmationDialog("Discard the new entry?", isPresented: $asks, titleVisibility: .visible) {
                Button("Discard", role: .destructive, action: assistant.discard)
            }
        }
    }
}

/// The photo that the entry started with stays in view, or its place while it comes.
private struct NewPicture: View {
    let assistant: Assistant
    var body: some View {
        if let path = assistant.editor.picture {
            Picture(workspace: assistant.workspace, path: path, side: 160).frame(width: 64, height: 64).clipShape(.rect(cornerRadius: 10))
                .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.line) }.accessibilityHidden(true)
        } else if assistant.editor.isLoading {
            ProgressView().frame(width: 64, height: 64).background(Color.surface, in: .rect(cornerRadius: 10))
        }
    }
}

private struct Progress: View {
    let step: Int, of: Int
    var body: some View {
        HStack(spacing: 4) { ForEach(0..<of, id: \.self) { Capsule().fill($0 < step ? Color.malachite : .line).frame(height: 4) } }
            .accessibilityElement().accessibilityLabel("Step \(step) of \(of)")
    }
}

extension Node {
    /// People type into it, and one line is the answer.
    fileprivate var isTyped: Bool { ["text", "email", "url", "number"].contains(kind) }
    fileprivate var languageName: String { Speech.shared.locale.localizedString(forIdentifier: language) ?? language.uppercased() }

    /// The value as one short text.
    @MainActor fileprivate func words(_ editor: Editor) -> String {
        switch kind {
        case "date": return DateInput.words(self) ?? text ?? ""
        case "number":
            return [number?.formatted(.number.grouping(.never).precision(.fractionLength(0...10)).locale(Speech.shared.locale)), unit].compactMap { $0 }.joined(
                separator: " ")
        case "boolean": return on == true ? String(localized: "Yes") : String(localized: "No")
        case "location":
            return [latitude, longitude].compactMap { $0?.formatted(.number.precision(.fractionLength(4)).locale(Speech.shared.locale)) }.joined(
                separator: " / ")
        case "select", "relation", "tags":
            let options = editor.choices(self)
            return (chosen ?? []).map { one in options.first { $0.value == one }?.label ?? one }.joined(separator: ", ")
        case "media": return (files ?? []).map { $0.alt.isEmpty ? (($0.path ?? $0.url ?? "") as NSString).lastPathComponent : $0.alt }.joined(separator: ", ")
        default:
            if localized == true { return nodes?.first { !$0.isEmpty }?.words(editor) ?? "" }
            return plain ?? text ?? rows?.map(\.title).joined(separator: ", ")
                ?? (nodes ?? []).filter { !$0.isEmpty }.map { $0.words(editor) }.joined(separator: ", ")
        }
    }
}
