import MicaContent
import SwiftUI

/// A document as a form. The model gives every field.
struct EditorView: View {
    let workspace: Workspace
    let part: Part
    let id: String?
    @State private var editor: Editor?
    @State private var problem: String?
    @State private var language: String?

    var body: some View {
        Group {
            if let editor {
                FormScreen(workspace: workspace, editor: editor, place: nil, language: $language)
            } else {
                Page(title: part.label) {
                    if let problem { Notice(kind: .error, text: Text("Mica cannot open this"), detail: problem) } else { Waiting() }
                }
            }
        }
        .task {
            guard editor == nil else { return }
            await workspace.prepare()
            do { editor = try workspace.editor(part, id) } catch { problem = error.localizedDescription }
        }
        .onDisappear { editor?.save() }
    }
}

extension EnvironmentValues {
    /// The screen is a part of the sheet for a new entry.
    @Entry var isNewEntry = false
}

/// A new entry in a sheet: a few questions, or the whole form. It saves by itself from its title on, and Cancel takes it away again.
struct NewEntryView: View {
    let workspace: Workspace
    let part: Part
    var start = Start.empty
    @State private var editor: Editor?
    @State private var problem: String?
    @State private var language: String?
    @State private var looks: Bool?
    @State private var asks = false
    @State private var needsTitle = false
    @State private var photoHasNoPlace = false
    @State private var showsForm = false
    /// The first screen of the assistant. It stays while the answers change what is missing.
    @State private var first: Assistant.Screen?
    @Environment(\.dismiss) private var dismiss

    /// What the new entry has at the start: nothing, the place where the person is, a photo, or the values of another entry.
    enum Start: Identifiable {
        case empty, here
        case photo(NewPhoto)
        case copy(String)
        case unfinished(Editor)
        var id: String {
            switch self {
            case .empty: "empty"
            case .here: "here"
            case .photo(let photo): "photo \(photo.id)"
            case .copy(let id): "copy \(id)"
            case .unfinished(let editor): "\(ObjectIdentifier(editor))"
            }
        }
    }

    var body: some View {
        Sheet {
            Group {
                if let editor {
                    if let first, !showsForm {
                        assistant(editor).view(first)
                    } else {
                        FormScreen(workspace: workspace, editor: editor, place: nil, language: $language)
                    }
                } else {
                    Page(title: part.label) { if let problem { Notice(kind: .error, text: Text("Mica cannot open this"), detail: problem) } else { Waiting() } }
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") {
                        if isEmpty {
                            dismiss()
                        } else {
                            hideKeyboard()
                            asks = true
                        }
                    }
                    .confirmationDialog("Discard the new entry?", isPresented: $asks, titleVisibility: .visible) {
                        Button("Discard", role: .destructive, action: discard)
                        if editor?.id == nil { Button("Finish it later") { postpone() } }
                    }
                }
                if first == nil || showsForm { ToolbarItem(placement: .confirmationAction) { Button("Done", action: finish) } }
            }
        }
        // The form starts without the way through the questions.
        .id(showsForm)
        .environment(\.isNewEntry, true).environment(\.looksForPlace, looks).environment(\.photoHasNoPlace, photoHasNoPlace)
        .interactiveDismissDisabled()
        .alert(editor?.hasProblem == true ? "Correct the marked field first." : "Give the entry a title first.", isPresented: $needsTitle) {
            Button("OK") {}
            if editor?.hasProblem != true { Button("Finish it later") { postpone() } }
        }
        .task {
            guard editor == nil else { return }
            await workspace.prepare()
            do {
                switch start {
                case .copy(let id): editor = try workspace.copy(of: id, in: part)
                case .unfinished(let open): editor = open
                case .empty, .here, .photo: editor = try workspace.editor(part, "")
                }
                // A copy has its values already.
                if case .copy = start {} else if let editor { first = assistant(editor).next(after: []) }
            } catch { problem = error.localizedDescription }
            guard let editor else { return }
            // People can write the title while the photo comes, and while the phone looks for its place.
            switch start {
            case .here: await findPlace(editor)
            case .photo(let photo):
                // The photo comes also when the person closes this sheet to finish the entry later.
                Task {
                    await editor.start {
                        let data = try await photo.load()
                        let facts = photo.isNew ? .now : await Task.detached { Photo.facts(of: data) }.value
                        photoHasNoPlace = !photo.isNew && facts.place == nil
                        return (data, facts)
                    }
                }
                if photo.isNew { await findPlace(editor) }
            default: break
            }
        }
    }

    /// Nothing is in the entry, and nothing is on its way to it.
    private var isEmpty: Bool { editor.map { $0.isUntouched && !$0.isLoading } ?? true }

    /// People take the photo now and write the text later, so Done does not ask for a title.
    private var waits: Bool {
        switch start {
        case .photo, .unfinished: true
        default: false
        }
    }

    private func findPlace(_ editor: Editor) async {
        guard let path = part.place else { return }
        looks = true
        if let here = await Whereabouts.shared.find(exact: true), let node = editor.node(path), node.latitude == nil {
            editor.setPlace(node, latitude: here.coordinate.latitude, longitude: here.coordinate.longitude)
        }
        looks = false
    }

    private func assistant(_ editor: Editor) -> Assistant {
        Assistant(
            workspace: workspace, editor: editor,
            showForm: {
                hideKeyboard()
                showsForm = true
            }, postpone: postpone, discard: discard, finish: finish)
    }

    private func finish() {
        hideKeyboard()
        Task {
            await workspace.settle()
            editor?.save()
            if isEmpty || editor?.id != nil && editor?.hasProblem == false {
                dismiss()
            } else if waits, editor?.hasProblem == false {
                postpone()
            } else {
                needsTitle = true
            }
        }
    }

    private func discard() {
        if let editor { Task { if await workspace.abandon(editor) { dismiss() } } }
    }

    private func postpone() {
        hideKeyboard()
        if let editor { workspace.postpone(editor) }
        dismiss()
    }
}

/// The form itself, or one row or group of it on a screen of its own.
struct FormScreen: View {
    let workspace: Workspace
    let editor: Editor
    /// The path of the row or the group; nil for the whole document.
    let place: String?
    /// The language of the form, such as `de`; nil for the first of the website.
    @Binding var language: String?
    /// The button at the end, for an image or a block of a text.
    var ending: Ending?
    @Environment(\.isNewEntry) private var isNew
    @State private var removal: Removal?
    @State private var failure: String?
    @Environment(\.dismiss) private var dismiss
    @Environment(Shell.self) private var shell: Shell?
    @Environment(AppModel.self) private var app: AppModel?

    struct Ending {
        let title: Text, kind: MicaButton.Kind
        var isReady = true
        let run: () -> Void
    }

    var body: some View {
        let screen = place.map { editor.form.screen($0) } ?? (editor.form.title, editor.form.nodes)
        let languages = Language.all(in: screen?.nodes ?? [])
        Page(title: isNew && place == nil && !editor.isPiece ? String(localized: "New: \(editor.part.single ?? editor.part.label)") : screen?.title ?? "") {
            status
        } content: {
            if let locked = editor.part.locked { Notice(kind: .warning, text: Text(verbatim: locked)) }
            if let problem = editor.problem { Notice(kind: .error, text: Text(verbatim: problem)) }
            if languages.count > 1, editor.part.locked == nil, let screen {
                TranslateButton(editor: editor, missing: MissingTexts(in: screen.nodes, to: language ?? languages[0].id))
            }
            if let screen {
                // Nobody can change the ID of a saved entry, so it does not stand in the way.
                let isFixed = { (node: Node) in node.kind == "id" && node.locked && place == nil && !isNew }
                FieldSections(
                    workspace: workspace, editor: editor, nodes: screen.nodes.filter { !isFixed($0) } + screen.nodes.filter(isFixed), language: $language)
            }
            if let ending {
                Button {
                    hideKeyboard()
                    ending.run()
                } label: {
                    ending.title
                }.buttonStyle(MicaButton(kind: ending.kind, isWide: ending.kind == .primary)).disabled(!ending.isReady)
            }
            if place == nil, !editor.isPiece, !isNew, let link = link(language ?? languages.first?.id) { PageLink(url: link) }
            if place == nil, !editor.isPiece, !isNew, editor.part.collection, editor.part.locked == nil, let id = editor.id {
                delete(id).disabled(workspace.isBusy)
            }
        }
        .safeAreaInset(edge: .top, spacing: 0) { if languages.count > 1 { switcher(languages).background(Color.ground) } }
        .disabled(workspace.isLocked)
        .toolbar(editor.isPiece ? .hidden : .automatic, for: .tabBar)
        .toolbar { KeyboardBar() }
    }

    private func link(_ language: String?) -> URL? {
        guard app?.link() != nil, let path = workspace.page(of: editor.part, editor.id, language: language) else { return nil }
        return app?.link(to: path)
    }

    @ViewBuilder private var status: some View {
        if editor.isPiece || isNew {
            EmptyView()
        } else if editor.hasProblem {
            StatusPill(kind: .error, text: "Not saved yet: correct the marked field")
        } else if workspace.isDraft(editor.part, editor.id) {
            let pill = StatusPill(kind: .draft, text: "Saved · not published")
            if let shell {
                Button {
                    shell.tab = .publish
                } label: {
                    HStack(spacing: 6) {
                        pill
                        Chevron()
                    }.contentShape(.rect)
                }.buttonStyle(.plain)
            } else {
                pill
            }
        } else if workspace.waiting > 0 {
            StatusPill(kind: .busy, text: "Waits for the network")
        } else {
            StatusPill(kind: .success, text: "Published")
        }
    }

    @ViewBuilder private func delete(_ id: String) -> some View {
        if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
        Button("Delete \(editor.part.single ?? editor.form.title)") {
            hideKeyboard()
            Task { do { removal = try await workspace.removal(of: editor.part, id) } catch { failure = error.localizedDescription } }
        }
        .buttonStyle(MicaButton(kind: .danger))
        .asksRemoval($removal, of: editor.form.title) { delete(id, $0, withFiles: $1) }
    }

    private func delete(_ id: String, _ removal: Removal, withFiles: Bool) {
        Task {
            do {
                let title = editor.form.title
                let removed = try await workspace.remove(editor.part, id, removal, withFiles: withFiles)
                shell?.offer(String(localized: "“\(title)” deleted")) { Task { try? await workspace.putBack(removed) } }
                dismiss()
            } catch { failure = error.localizedDescription }
        }
    }

    private func switcher(_ languages: [Language]) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 4) {
                ForEach(languages) { one in
                    let isChosen = one.id == language ?? languages[0].id
                    Button {
                        hideKeyboard()
                        language = one.id
                    } label: {
                        HStack(spacing: 6) {
                            Text(verbatim: one.id.uppercased())
                            if one.issues > 0 { Count(number: one.issues, isWrong: true) } else if one.missing > 0 { Count(number: one.missing) }
                        }
                        .text(.label).foregroundStyle(isChosen ? Color.onMalachite : .ink)
                        .padding(.horizontal, 12).frame(minHeight: 32).background(isChosen ? Color.malachite : .clear, in: .capsule)
                        .frame(minHeight: 44).contentShape(.rect)
                    }
                    .accessibilityAddTraits(isChosen ? .isSelected : [])
                }
            }
            .padding(.horizontal, 12)
        }
        .scrollIndicators(.hidden)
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
    var isEmpty: Bool {
        (text ?? "").isEmpty && number == nil && latitude == nil && kind != "boolean" && (files ?? []).isEmpty && (rows ?? []).isEmpty && (chosen ?? []).isEmpty
            && (nodes ?? []).allSatisfy(\.isEmpty)
    }
}

/// A field as the form shows it: a translated field shows one language, under the name of the field.
struct Shown: Identifiable {
    let node: Node, label: String, help: String?
    var id: String { node.id }

    init(_ field: Node, _ language: String?) {
        let one = field.localized == true ? field.nodes?.first { $0.language == language } ?? field.nodes?.first : nil
        node = one ?? field
        label = field.label
        help = field.help ?? one?.help
    }
}

/// Lays the fields out as the Mica editor does: simple fields on the ground, each group and each list in a card.
struct FieldSections: View {
    let workspace: Workspace
    let editor: Editor
    let nodes: [Node]
    @Binding var language: String?
    /// The groups that somebody opened or closed.
    @State private var opened: [String: Bool] = [:]

    private struct Box: Identifiable {
        let title: String?
        var fields: [Shown]
        var id: String { fields[0].id }
    }

    private var boxes: [Box] {
        nodes.reduce(into: []) { boxes, node in
            let field = Shown(node, language)
            if field.node.isSimple, let last = boxes.last, last.fields[0].node.isSimple, last.title == node.group {
                boxes[boxes.count - 1].fields.append(field)
            } else {
                boxes.append(Box(title: field.node.isSimple ? node.group : field.label, fields: [field]))
            }
        }
    }

    var body: some View {
        ForEach(boxes) { box in
            let first = box.fields[0]
            if first.node.rows != nil {
                Rows(workspace: workspace, editor: editor, node: first.node, label: first.label, help: first.help, language: $language)
            } else if let title = box.title {
                // A closed group must not hide what is wrong in it.
                let folds = first.node.folds == true
                let isOpen = !folds || first.node.hasIssue || opened[box.id] ?? (first.node.folded != true)
                let head = VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: title).text(.strong).foregroundStyle(Color.ink)
                    if !first.node.isSimple {
                        if let help = first.help { Help(verbatim: help) }
                        if let issue = first.node.issue { Issue(text: issue) }
                    }
                }
                Card {
                    if folds {
                        Button {
                            hideKeyboard()
                            withAnimation(.easeOut(duration: 0.2)) { opened[box.id] = !isOpen }
                        } label: {
                            HStack(spacing: 8) {
                                head.multilineTextAlignment(.leading)
                                Spacer(minLength: 0)
                                Icon("chevron-down").foregroundStyle(Color.inkSubtle).rotationEffect(.degrees(isOpen ? 180 : 0))
                            }
                        }
                        .buttonStyle(RowButton()).disabled(first.node.hasIssue).accessibilityAddTraits(.isHeader).accessibilityValue(
                            isOpen ? Text("open") : Text("closed"))
                    } else {
                        head.padding(.horizontal, 16).padding(.vertical, 12).accessibilityElement(children: .combine).accessibilityAddTraits(.isHeader)
                    }
                    if isOpen {
                        Line()
                        fields(first.node.nodes.map { $0.map { Shown($0, language) } } ?? box.fields).padding(16)
                    }
                }
                // It stays open after the correction.
                .onChange(of: first.node.hasIssue, initial: true) { _, isWrong in if folds, isWrong { opened[box.id] = true } }
            } else {
                fields(box.fields)
            }
        }
    }

    private func fields(_ fields: [Shown]) -> some View {
        VStack(alignment: .leading, spacing: 20) {
            ForEach(fields) { field in
                if field.node.isSimple {
                    FieldView(workspace: workspace, editor: editor, node: field.node, label: field.label, help: field.help)
                } else {
                    // A list or a group inside a group gets a screen of its own.
                    Field(label: field.label, help: field.help, issue: field.node.issue) {
                        NavigationLink {
                            FormScreen(workspace: workspace, editor: editor, place: field.id, language: $language)
                        } label: {
                            HStack {
                                Text(verbatim: summary(field)).text(.body).lineLimit(2).multilineTextAlignment(.leading)
                                Spacer(minLength: 0)
                                Chevron()
                            }.inputFrame()
                        }
                        .buttonStyle(.plain)
                    }
                }
            }
        }
    }

    private func summary(_ field: Shown) -> String {
        let parts = field.node.rows?.map(\.title) ?? field.node.nodes?.map { Shown($0, language).node.text ?? "" } ?? []
        let text = parts.filter { !$0.isEmpty }.joined(separator: ", ")
        return text.isEmpty ? String(localized: "empty") : text
    }
}

/// The rows of a list, or the blocks of a page.
struct Rows: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    let help: String?
    @Binding var language: String?

    @Environment(Shell.self) private var shell: Shell?
    @ScaledMetric(relativeTo: .body) private var numberWidth: CGFloat = 116

    private var rows: [Row] { node.rows ?? [] }

    var body: some View {
        Card {
            HStack(spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    FieldLabel(label: label, required: node.required, style: .strong).accessibilityAddTraits(.isHeader)
                    if let help { Help(verbatim: help) }
                    if let issue = node.issue { Issue(text: issue) }
                }
                .padding(.vertical, 6)
                Spacer(minLength: 0)
            }
            .padding(.leading, 16).padding(.trailing, 6).padding(.vertical, 6).frame(minHeight: 48)
            if !rows.isEmpty { Line() }
            DragRows(
                items: rows, name: \.title, canMove: !node.locked, canDelete: { _ in !node.locked && node.canRemove != false },
                delete: { [editor] row, index in
                    let back = editor.removeRow(node, index)
                    // Another change of the rows can give the place to another row.
                    let shape = editor.shape
                    shell?.offer(String(localized: "“\(row.title)” deleted"), while: { [weak editor] in editor?.shape == shape }, back)
                }, copy: node.canAdd == true && !node.locked ? { editor.copyRow(node, $1) } : nil
            ) {
                let title = rows[$0].title
                let back = editor.moveRow(node, from: $0, to: $1 > $0 ? $1 + 1 : $1)
                let shape = editor.shape
                shell?.offer(String(localized: "“\(title)” moved"), while: { [weak editor] in editor?.shape == shape }, back)
            } content: { row, _ in
                open(row, hasHandle: !node.locked && rows.count > 1)
            }
            if node.canAdd == true, !node.locked {
                Line()
                add
            }
        }
    }

    private func open(_ row: Row, hasHandle: Bool) -> some View {
        HStack(spacing: 8) {
            NavigationLink {
                FormScreen(workspace: workspace, editor: editor, place: row.id, language: $language)
            } label: {
                HStack(spacing: 8) {
                    name(row)
                    Spacer(minLength: 0)
                    if row.number == nil, !hasHandle { Chevron() }
                }.frame(minHeight: 44).contentShape(.rect)
            }
            if let number = row.number {
                NumberInput(editor: editor, node: number).frame(width: min(numberWidth, 180))
                if !hasHandle {
                    NavigationLink {
                        FormScreen(workspace: workspace, editor: editor, place: row.id, language: $language)
                    } label: {
                        Chevron().frame(width: 24, height: 44).contentShape(.rect)
                    }.accessibilityHidden(true)
                }
            }
        }
        .buttonStyle(.plain)
        .disabled(row.unknown == true)
        .padding(.leading, 16).padding(.trailing, hasHandle ? 0 : row.number == nil ? 16 : 8).padding(.vertical, 8)
    }

    private func name(_ row: Row) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            RowLabel(workspace: workspace, title: row.title, summary: row.summary, thumbnail: row.thumbnail)
            if let issue = row.issue { Issue(text: issue) }
        }
    }

    @ViewBuilder private var add: some View {
        let label = (node.addLabel.map { Titled("plus", verbatim: $0) } ?? Titled("plus", "Add")).text(.strong).foregroundStyle(Color.ink)
        if let blocks = node.blocks {
            Menu {
                ForEach(blocks, id: \.value) { block in Button(block.label) { editor.addRow(node, block: block.value) } }
            } label: {
                label.frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).padding(.horizontal, 16).padding(.vertical, 4).contentShape(.rect)
            }
        } else {
            Button {
                editor.addRow(node)
            } label: {
                label
            }.buttonStyle(RowButton())
        }
    }
}

extension View {
    /// Asks before an entry goes: what still links to it, and what happens to the files that only it uses.
    func asksRemoval(_ removal: Binding<Removal?>, of title: String, delete: @escaping (Removal, Bool) -> Void) -> some View {
        confirmationDialog(
            "Delete “\(title)”?", isPresented: Binding(get: { removal.wrappedValue != nil }, set: { if !$0 { removal.wrappedValue = nil } }),
            titleVisibility: .visible, presenting: removal.wrappedValue
        ) { removal in
            Button("Delete", role: .destructive) { delete(removal, false) }
            if !removal.files.isEmpty { Button("Delete with \(removal.files.count) files", role: .destructive) { delete(removal, true) } }
        } message: { removal in
            let saved = Text("It leaves the website when you publish.")
            let links =
                removal.referrers.isEmpty
                ? Text(verbatim: "")
                : Text(verbatim: "\n\n") + Text("Still links to it, change this first:") + Text(verbatim: "\n" + removal.referrers.joined(separator: "\n"))
            let files = removal.files.isEmpty ? Text(verbatim: "") : Text(verbatim: "\n\n") + Text("Nothing else uses \(removal.files.count) of its files.")
            saved + links + files
        }
    }
}
