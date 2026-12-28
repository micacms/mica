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
    /// The keyboard opens with the screen, and Return goes on.
    @Entry var goesOn: (@MainActor () -> Void)?
}

/// One field on a page of its own.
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
        let count = asked.count + missing.count { !asked.contains($0) }
        let name = String(localized: "New: \(editor.part.single ?? editor.part.label)")
        Group { if let node = editor.node(field) { page(node, Shown(node, nil)) } else { Color.ground } }
            .navigationSubtitle(
                isExtra || count < 2 ? Text(verbatim: name) : Text(verbatim: "\(name) · \(String(localized: "Step \(asked.count) of \(count)"))")
            )
            .safeAreaBar(edge: .bottom) {
                VStack(spacing: 4) {
                    Button {
                        go()
                    } label: {
                        isExtra ? Text("Done") : Text("Continue")
                    }.mainButton().disabled(isMissing && !hasStart)
                    if isMissing, !isExtra {
                        // Without a title there is no entry yet, so there is nothing to go on with.
                        if editor.id != nil || missing.first != field {
                            Button("Skip") { next = assistant.next(after: asked) }.frame(minHeight: 44)
                        } else if !editor.isUntouched || editor.isLoading {
                            Button("Finish it later", action: assistant.postpone).frame(minHeight: 44)
                        }
                    }
                }
                .padding(.horizontal, 20).padding(.bottom, 8)
            }
            .toolbar { if !isExtra { Exits(assistant: assistant) } }
            .navigationDestination(item: $next) { assistant.view($0) }
    }

    /// The options are on the page itself: nobody has to open a field first.
    @ViewBuilder private func page(_ node: Node, _ shown: Shown) -> some View {
        let one = shown.node
        if ["select", "relation"].contains(one.kind) {
            ChoicesPage(
                title: shown.label, workspace: assistant.workspace, editor: editor, node: one, isQuestion: true,
                chose: {
                    // The tick shows first.
                    Task {
                        try? await Task.sleep(for: .milliseconds(250))
                        if next == nil { go() }
                    }
                },
                head: { head(node, shown) })
        } else if one.kind == "tags" {
            TagsPage(title: shown.label, editor: editor, node: one, isQuestion: true) { head(node, shown) }
        } else {
            ListPage(title: shown.label, isLarge: true) {
                head(node, shown)
                if isExtra, node.localized == true, let texts = node.nodes, texts.count > 1 {
                    ForEach(texts) { FieldView(workspace: assistant.workspace, editor: editor, node: $0, label: $0.languageName, help: nil) }
                } else if !one.isSimple {
                    FieldSections(workspace: assistant.workspace, editor: editor, nodes: [node], title: shown.label, language: .constant(nil))
                } else if one.kind == "date" {
                    DateInput(editor: editor, node: one, label: shown.label, isOpen: true)
                    if editor.fromPhoto.contains(one.id) { PhotoHint() }
                    if let issue = one.issue { Issue(text: issue) }
                } else {
                    Section { FieldView(workspace: assistant.workspace, editor: editor, node: one, label: shown.label, help: nil) }
                        .environment(\.isTitled, true).environment(\.goesOn, answer(one))
                }
            }
            .opens(assistant.workspace, editor, .constant(nil))
        }
    }

    /// What the question means, and the photo that the entry started with.
    @ViewBuilder private func head(_ node: Node, _ shown: Shown) -> some View {
        let language = shown.node.id != node.id && !isExtra && (node.nodes?.count ?? 0) > 1 ? shown.node.languageName : nil
        // A group and a list say it at their section.
        let help = [language, shown.node.isSimple ? shown.help : nil].compactMap { $0 }.joined(separator: " · ")
        let hasPicture = node.id != editor.part.photo && (editor.picture != nil || editor.isLoading)
        if !help.isEmpty || hasPicture {
            HStack(alignment: .top, spacing: 12) {
                Text(verbatim: help).foregroundStyle(.secondary)
                Spacer(minLength: 0)
                if hasPicture { NewPicture(assistant: assistant) }
            }.padding(.horizontal, 4).bare()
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
        let empty = nodes.filter { $0.isEmpty && !isOpen($0) }
        let filled = nodes.filter { !$0.isEmpty && !isOpen($0) }
        ListPage(title: editor.form.title, isLarge: true) {
            HStack(alignment: .top, spacing: 12) {
                Text(missing.isEmpty ? "It has all that it needs. Add more now, or at any time later." : "You can publish it when nothing is missing.")
                    .foregroundStyle(.secondary)
                Spacer(minLength: 0)
                NewPicture(assistant: assistant)
            }.padding(.horizontal, 4).bare()
            if !open.isEmpty { Section("Still missing") { ForEach(open) { row($0, "exclamationmark.circle", .danger) } } }
            if !empty.isEmpty { Section("Add more") { ForEach(empty) { row($0, "plus", .malachite) } } }
            if !filled.isEmpty { Section("Already in it") { ForEach(filled) { row($0, nil, .ink) } } }
        }
        .navigationSubtitle(Text("New: \(editor.part.single ?? editor.part.label)"))
        .safeAreaBar(edge: .bottom) { Button("Done", action: assistant.finish).mainButton().padding(.horizontal, 20).padding(.bottom, 8) }
        .toolbar { Exits(assistant: assistant) }
        .navigationDestination(item: $opened) { QuestionScreen(assistant: assistant, asked: [$0], isExtra: true) }
        .sensoryFeedback(.success, trigger: missing.isEmpty) { _, isComplete in isComplete }
    }

    private func row(_ node: Node, _ icon: String?, _ color: Color) -> some View {
        Button {
            opened = node.id
        } label: {
            if let icon {
                Label {
                    Text(verbatim: node.label).foregroundStyle(Color.ink)
                } icon: {
                    Image(systemName: icon).foregroundStyle(color)
                }
            } else {
                HStack {
                    Field(label: node.label) { Value(text: node.words(editor), empty: "None") }
                    Spacer(minLength: 0)
                    Image(systemName: "chevron.forward").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                }.foregroundStyle(Color.ink)
            }
        }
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
            Picture(workspace: assistant.workspace, path: path, side: 160).frame(width: 64, height: 64).clipShape(.rect(cornerRadius: 10)).accessibilityHidden(
                true)
        } else if assistant.editor.isLoading {
            ProgressView().frame(width: 64, height: 64).background(Color.surface, in: .rect(cornerRadius: 10))
        }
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
