import MicaContent
import SwiftUI

/// The fields of a document, of a row, or of a group.
struct FormScreen: View {
    let workspace: Workspace
    let editor: Editor
    /// The path of the row or the group; nil for the whole document.
    let place: String?
    /// The part of a long form or group that this page shows; nil for all of it.
    var section: String?
    /// The language of the form, such as `de`; nil for the first of the website.
    @Binding var language: String?
    /// The button at the end, for an image or a block of a text.
    var ending: Ending?
    @Environment(\.isNewEntry) private var isNew
    @State private var removal: Removal?
    @State private var discards = false
    @State private var copies = false
    @State private var failure: String?
    @State private var preview: PreviewStart?
    /// The groups that somebody opened or closed.
    @State private var opened: [String: Bool] = [:]
    @Environment(\.isInPreview) private var isInPreview
    @Environment(\.dismiss) private var dismiss
    @Environment(Shell.self) private var shell: Shell?
    @Environment(AppModel.self) private var app: AppModel?

    struct Ending {
        let title: Text
        /// It adds what the form makes, and does not take it away.
        var isMain = false
        var isReady = true
        let run: () -> Void
    }

    /// The form of a saved entry or a singleton, and not a part of one.
    private var isDocument: Bool { place == nil && section == nil && !editor.isPiece && !isNew }
    private var draft: Draft? { isDocument ? workspace.drafts.first { $0.kind == .document && $0.part == editor.part && $0.entry == editor.id } : nil }

    var body: some View {
        // Nobody can change the ID of a saved entry, so it does not stand in the way.
        let isFixed = { (node: Node) in node.kind == "id" && node.locked && place == nil && !isNew }
        let whole = place.map { editor.form.screen($0) } ?? (editor.form.title, editor.form.nodes)
        let sections = editor.isPiece ? [] : FormSection.all(in: (whole?.nodes ?? []).filter { !isFixed($0) })
        let screen = section.map { id in sections.first { $0.id == id }.map { ($0.title, $0.nodes) } } ?? whole
        // A group with a page of its own has nowhere else to say what it is for.
        let help = section == nil ? place.flatMap(editor.node)?.help : nil
        let languages = Language.all(in: screen?.nodes ?? [])
        let title =
            isNew && place == nil && section == nil && !editor.isPiece
            ? String(localized: "New: \(editor.part.single ?? editor.part.label)") : screen?.title ?? ""
        ListPage(title: title) {
            if let locked = editor.part.locked { Notice(kind: .warning, text: Text(verbatim: workspace.age?.words ?? locked)).bare() }
            if let problem = failure ?? editor.problem { Notice(kind: .error, text: Text(verbatim: problem)).bare() }
            if let help { Section { Text(verbatim: help).font(.subheadline).foregroundStyle(Color.inkSubtle).bareText() }.listSectionSpacing(8) }
            if let screen {
                if section == nil, FormSection.isLong(sections) {
                    FormOverview(workspace: workspace, editor: editor, place: place, sections: sections, language: $language)
                } else {
                    FieldSections(
                        workspace: workspace, editor: editor, nodes: screen.nodes.filter { !isFixed($0) }, title: title, language: $language, opened: $opened)
                }
                ForEach(screen.nodes.filter(isFixed)) { node in
                    LabeledContent(node.label) { Text(verbatim: node.text ?? "").textSelection(.enabled) }
                }
            }
            if let ending, !ending.isMain { Section { last(ending.title) { ending.run() } } }
            if isDocument, editor.part.collection, editor.part.locked == nil, let id = editor.id {
                Section { last(Text("Delete \(editor.part.single ?? editor.form.title)")) { delete(id) }.disabled(workspace.isBusy) }
            }
        }
        .contentMargins(.top, languages.count > 1 ? 12 : nil, for: .scrollContent)
        .navigationSubtitle(state)
        .safeAreaBar(edge: .top) {
            if languages.count > 1, let screen { LanguageBar(editor: editor, languages: languages, nodes: screen.nodes, language: $language) }
        }
        .safeAreaBar(edge: .bottom) {
            if let ending, ending.isMain {
                Button {
                    hideKeyboard()
                    ending.run()
                } label: {
                    ending.title
                }.mainButton().disabled(!ending.isReady).padding(.horizontal, 20).padding(.bottom, 8)
            }
        }
        .opens(workspace, editor, $language)
        .fieldOrder(FieldSections.order(of: screen?.nodes ?? [], language, opened))
        .disabled(workspace.isLocked)
        .toolbar(editor.isPiece ? .hidden : .automatic, for: .tabBar)
        .toolbar {
            if canPreview { ToolbarItem(placement: .topBarTrailing) { Button("Preview", systemImage: "eye") { showPreview(languages.first?.id) } } }
            if isDocument { ToolbarItem(placement: .topBarTrailing) { more(languages.first?.id) } }
        }
        .asksRemoval($removal, of: editor.form.title) { remove($0, withFiles: $1) }
        // An alert: iOS 26 ends the app when a confirmation dialog points at a menu of the toolbar and the text has its largest size.
        .alert("Discard this change?", isPresented: $discards) {
            Button("Discard", role: .destructive, action: discard)
            Button("Cancel", role: .cancel) {}
        } message: {
            draft?.review.isNew == true ? Text("It is new, so nothing of it stays.") : Text("\(editor.form.title) goes back to what is on the website.")
        }
        .fullScreenCover(item: $preview) { PreviewScreen(workspace: workspace, start: $0) }
        .sheet(isPresented: $copies) { if let id = editor.id { NewEntryView(workspace: workspace, part: editor.part, start: .copy(id)) } }
    }

    /// Only what is not as usual.
    private var state: Text {
        if editor.isPiece || isNew { return Text(verbatim: "") }
        if editor.hasProblem { return Text("Not finished yet") }
        if workspace.isDraft(editor.part, editor.id) { return Text("Draft") }
        if workspace.waiting > 0 { return Text("Waits for the network") }
        if place == nil, section == nil { return Text(verbatim: "") }
        // A part of a group belongs to the group.
        return Text(verbatim: section == nil ? editor.form.title : place.flatMap { editor.form.screen($0)?.title } ?? editor.form.title)
    }

    /// The last row takes something away.
    private func last(_ title: Text, _ run: @escaping () -> Void) -> some View {
        RemoveButton(title: title) {
            hideKeyboard()
            run()
        }
    }

    // MARK: The menu

    @ViewBuilder private func more(_ first: String?) -> some View {
        let link = link(language ?? first)
        let canCopy = editor.part.collection && editor.part.locked == nil && editor.id != nil
        if link != nil || canCopy || draft != nil {
            Menu("More", systemImage: "ellipsis") {
                if let link { PageLink(url: link) }
                if draft != nil { Button("Show the change", systemImage: "arrow.left.arrow.right") { shell?.tab = .changes } }
                if canCopy { Button("Duplicate", systemImage: "plus.square.on.square") { copies = true }.disabled(workspace.isBusy) }
                if draft != nil {
                    Divider()
                    Button("Discard the change", systemImage: "arrow.uturn.backward", role: .destructive) { discards = true }.disabled(workspace.isBusy)
                }
            }
        }
    }

    /// The document has a page, and this form is not on top of it already.
    private var canPreview: Bool {
        !editor.isPiece && !isNew && !isInPreview && section == nil && (editor.id != nil || !editor.part.collection)
            && workspace.offersPreview && workspace.previewPath(of: editor.part, editor.id) != nil
    }

    private func showPreview(_ first: String?) {
        hideKeyboard()
        editor.save()
        preview = PreviewStart(part: editor.part, entry: editor.id, place: place, language: language ?? first)
    }

    private func link(_ language: String?) -> URL? {
        guard app?.link() != nil, let path = workspace.page(of: editor.part, editor.id, language: language) else { return nil }
        return app?.link(to: path)
    }

    private func discard() {
        hideKeyboard()
        Task {
            guard let draft else { return }
            await workspace.discard(draft)
            if draft.review.isNew { dismiss() }
        }
    }

    private func delete(_ id: String) {
        Task { do { removal = try await workspace.removal(of: editor.part, id) } catch { failure = error.localizedDescription } }
    }

    private func remove(_ removal: Removal, withFiles: Bool) {
        guard let id = editor.id else { return }
        Task {
            do {
                let title = editor.form.title
                let removed = try await workspace.remove(editor.part, id, removal, withFiles: withFiles)
                shell?.offer(String(localized: "“\(title)” deleted")) { Task { try? await workspace.putBack(removed) } }
                dismiss()
            } catch { failure = error.localizedDescription }
        }
    }
}

/// The languages of a form. A dot says that a text is missing or wrong in one.
private struct LanguageBar: View {
    let editor: Editor
    let languages: [Language]
    let nodes: [Node]
    @Binding var language: String?
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let chosen = Binding(
            get: { language ?? languages[0].id },
            set: {
                hideKeyboard()
                language = $0
            })
        VStack(spacing: 8) {
            let picker = Picker("Language", selection: chosen) {
                ForEach(languages) { one in
                    let mark = one.issues + one.missing > 0 ? " •" : ""
                    Text(verbatim: one.id.uppercased() + mark).tag(one.id)
                }
            }
            // The text of segments does not grow.
            if size.isAccessibilitySize { picker.pickerStyle(.menu) } else { picker.pickerStyle(.segmented) }
            if editor.part.locked == nil { TranslateButton(editor: editor, missing: MissingTexts(in: nodes, to: chosen.wrappedValue)) }
        }
        .padding(.horizontal, 20).padding(.bottom, 8)
    }
}

/// A language of the website, with what its translation needs.
struct Language: Identifiable {
    let id: String
    var missing = 0, issues = 0

    static func all(in nodes: [Node]) -> [Language] {
        var found: [Language] = []
        func read(_ nodes: [Node]) {
            for node in nodes {
                if node.localized == true, let texts = node.nodes {
                    let isUsed = texts.contains { !$0.isEmpty }
                    for text in texts {
                        let id = text.language
                        if !found.contains(where: { $0.id == id }) { found.append(Language(id: id)) }
                        let index = found.firstIndex { $0.id == id }!
                        if isUsed, text.isEmpty { found[index].missing += 1 }
                        if text.issue != nil { found[index].issues += 1 }
                    }
                } else {
                    read(node.nodes ?? [])
                    for row in node.rows ?? [] { read(row.nodes) }
                }
            }
        }
        read(nodes)
        return found
    }
}

extension Node {
    /// It fits into the form itself. A list and a group do not.
    var isSimple: Bool { nodes == nil && rows == nil }
    var takesKeyboard: Bool { !locked && ["text", "email", "url", "id", "textarea", "number"].contains(kind) }
    var isEmpty: Bool {
        (text ?? "").isEmpty && number == nil && latitude == nil && kind != "boolean" && (files ?? []).isEmpty && (rows ?? []).isEmpty && (chosen ?? []).isEmpty
            && (nodes ?? []).allSatisfy(\.isEmpty)
    }
}

/// A field as the form shows it: a translated field shows one language, under the name of the field.
struct Shown: Identifiable {
    let node: Node, label: String, help: String?
    var id: String { node.id }
    /// It has a section with its own name, when it is in no group.
    var isAlone: Bool { !node.isSimple || ["media", "richText", "location"].contains(node.kind) }

    init(_ field: Node, _ language: String?) {
        let one = field.localized == true ? field.nodes?.first { $0.language == language } ?? field.nodes?.first : nil
        node = one ?? field
        label = field.label
        help = field.help ?? one?.help
    }
}

/// Lays the fields out in sections: simple fields together, and each group, each list, each photo and each formatted text on its own.
struct FieldSections: View {
    let workspace: Workspace
    let editor: Editor
    let nodes: [Node]
    /// The title of the page, which nobody has to read twice.
    var title = ""
    @Binding var language: String?
    /// The groups that somebody opened or closed.
    @Binding var opened: [String: Bool]

    private struct Box: Identifiable {
        let title: String?
        var fields: [Shown]
        /// The title is the label of the only field.
        var isLabel = false
        var id: String { fields[0].id }
    }

    private var boxes: [Box] {
        nodes.reduce(into: []) { boxes, node in
            let field = Shown(node, language)
            if !field.node.isSimple || node.group == nil && field.isAlone {
                boxes.append(Box(title: field.label, fields: [field], isLabel: true))
            } else if let last = boxes.last, !last.isLabel, last.title == node.group {
                boxes[boxes.count - 1].fields.append(field)
            } else {
                boxes.append(Box(title: node.group, fields: [field]))
            }
        }
    }

    var body: some View {
        ForEach(boxes) { box in
            let first = box.fields[0]
            let title = box.title == title ? nil : box.title
            if first.node.rows != nil {
                Rows(workspace: workspace, editor: editor, node: first.node, title: title, help: first.help, language: $language)
            } else if first.node.folds == true, nodes.count > 1 {
                Section { fold(box) }
            } else {
                Section {
                    if let nodes = first.node.nodes {
                        if let issue = first.node.issue { Issue(text: issue) }
                        fields(nodes.map { Shown($0, language) })
                    } else if box.isLabel {
                        FieldView(workspace: workspace, editor: editor, node: first.node, label: first.label, help: nil).environment(\.isTitled, true)
                    } else {
                        fields(box.fields)
                    }
                } header: {
                    if let title { Text(verbatim: title) }
                } footer: {
                    if box.isLabel, let help = first.help { Text(verbatim: help) }
                }
            }
        }
    }

    /// The fields that take the keyboard, from the top to the bottom. Those in a closed group do not show.
    static func order(of nodes: [Node], _ language: String?, _ opened: [String: Bool]) -> [FieldOrder.Stop] {
        var stops: [FieldOrder.Stop] = []
        func add(_ node: Node, in row: String) { if node.takesKeyboard { stops.append(.init(field: node.id, row: row)) } }
        for field in nodes {
            let node = Shown(field, language).node
            for row in node.rows ?? [] { if let number = row.number { add(number, in: row.id) } }
            let isClosed = node.folds == true && nodes.count > 1 && !isOpen(node, opened)
            for one in isClosed ? [] : node.nodes?.map({ Shown($0, language).node }) ?? [node] { add(one, in: one.id) }
        }
        return stops
    }

    /// A closed group must not hide what is wrong in it.
    private static func isOpen(_ group: Node, _ opened: [String: Bool]) -> Bool { group.hasIssue || opened[group.id] ?? (group.folded != true) }

    private func fold(_ box: Box) -> some View {
        let group = box.fields[0]
        let isWrong = group.node.hasIssue
        let isOpen = Binding(get: { Self.isOpen(group.node, opened) }, set: { opened[box.id] = $0 })
        return DisclosureGroup(isExpanded: isOpen) {
            if let issue = group.node.issue { Issue(text: issue) }
            fields((group.node.nodes ?? []).map { Shown($0, language) })
        } label: {
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: group.label).foregroundStyle(Color.ink)
                if let help = group.help { Help(verbatim: help) }
            }
        }
        // It stays open after the correction.
        .onChange(of: isWrong, initial: true) { if isWrong { opened[box.id] = true } }
    }

    private func fields(_ fields: [Shown]) -> some View {
        ForEach(fields) { field in
            if field.node.isSimple {
                FieldView(workspace: workspace, editor: editor, node: field.node, label: field.label, help: field.help)
            } else {
                // A list or a group inside a group gets a screen of its own.
                NavigationLink {
                    FormScreen(workspace: workspace, editor: editor, place: field.id, language: $language)
                } label: {
                    Field(label: field.label, help: field.help, issue: field.node.issue) { Value(text: summary(field), empty: "empty") }
                }
            }
        }
    }

    private func summary(_ field: Shown) -> String {
        let parts = field.node.rows?.map(\.title) ?? field.node.nodes?.map { Shown($0, language).node.text ?? "" } ?? []
        return parts.filter { !$0.isEmpty }.joined(separator: ", ")
    }
}
