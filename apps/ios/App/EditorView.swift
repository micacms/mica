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
            if let editor { FormScreen(workspace: workspace, editor: editor, place: nil, language: $language) } else {
                Page(title: part.label) { PageHeader(title: part.label) {} side: {} } content: {
                    if let problem { Notice(kind: .error, text: Text("Mica cannot open this"), detail: problem) }
                }
            }
        }
        .onAppear {
            guard editor == nil else { return }
            do { editor = try workspace.editor(part, id) } catch { problem = error.localizedDescription }
        }
        .onDisappear { editor?.save() }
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
    @State private var removal: Removal?
    @State private var failure: String?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let screen = place.map { editor.form.screen($0) } ?? (editor.form.title, editor.form.nodes)
        let languages = Language.all(in: screen?.nodes ?? [])
        Page(title: screen?.title ?? "") {
            PageHeader(title: screen?.title ?? "") { status } side: {}
            if languages.count > 1 { Line(); switcher(languages) }
        } content: {
            if let locked = editor.part.locked { Notice(kind: .warning, text: Text(verbatim: locked)) }
            if let problem = editor.problem { Notice(kind: .error, text: Text(verbatim: problem)) }
            if let screen { FieldSections(workspace: workspace, editor: editor, nodes: screen.nodes, language: $language) }
            if place == nil, editor.part.collection, editor.part.locked == nil, let id = editor.id { delete(id) }
        }
        .disabled(workspace.isBusy)
        .toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done", action: hideKeyboard).text(.strong)
            }
        }
    }

    @ViewBuilder private var status: some View {
        if editor.hasProblem { StatusPill(kind: .error, text: "Not saved yet: correct the marked field") } else if workspace.drafts.contains(where: { $0.part == editor.part && $0.entry == editor.id && !$0.isOrder }) {
            StatusPill(kind: .draft, text: "Saved · not published")
        } else if workspace.waiting > 0 { StatusPill(kind: .busy, text: "Waits for the network") } else if editor.id != "" { StatusPill(kind: .success, text: "Published") }
    }

    @ViewBuilder private func delete(_ id: String) -> some View {
        if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
        Button("Delete \(editor.part.single ?? editor.form.title)") {
            hideKeyboard()
            do { removal = try workspace.removal(of: editor.part, id) } catch { failure = error.localizedDescription }
        }
        .buttonStyle(MicaButton(kind: .danger))
        .confirmationDialog("Delete “\(editor.form.title)”?", isPresented: Binding(get: { removal != nil }, set: { if !$0 { removal = nil } }), titleVisibility: .visible, presenting: removal) { removal in
            Button("Delete", role: .destructive) { delete(id, removal, withFiles: false) }
            if !removal.files.isEmpty { Button("Delete with \(removal.files.count) files", role: .destructive) { delete(id, removal, withFiles: true) } }
        } message: { removal in
            let saved = Text("It leaves the website when you publish.")
            let links = removal.referrers.isEmpty ? Text(verbatim: "") : Text(verbatim: "\n\n") + Text("Still links to it, change this first:") + Text(verbatim: "\n" + removal.referrers.joined(separator: "\n"))
            let files = removal.files.isEmpty ? Text(verbatim: "") : Text(verbatim: "\n\n") + Text("Nothing else uses \(removal.files.count) of its files.")
            saved + links + files
        }
    }

    private func delete(_ id: String, _ removal: Removal, withFiles: Bool) {
        Task {
            do { try await workspace.remove(editor.part, id, removal, withFiles: withFiles); dismiss() } catch { failure = error.localizedDescription }
        }
    }

    private func switcher(_ languages: [Language]) -> some View {
        ScrollView(.horizontal) {
            HStack(spacing: 4) {
                ForEach(languages) { one in
                    let isChosen = one.id == language ?? languages[0].id
                    Button { hideKeyboard(); language = one.id } label: {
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
    var isEmpty: Bool { (text ?? "").isEmpty && number == nil && (files ?? []).isEmpty && (rows ?? []).isEmpty && (chosen ?? []).isEmpty && (nodes ?? []).allSatisfy(\.isEmpty) }
    /// The last part of the path of a translation.
    var language: String { id.split(separator: ".").last.map(String.init) ?? id }
}

/// A field as the form shows it: a translated field shows one language, under the name of the field.
private struct Shown: Identifiable {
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

    private struct Box: Identifiable { let title: String?; var fields: [Shown]; var id: String { fields[0].id } }

    private var boxes: [Box] {
        nodes.reduce(into: []) { boxes, node in
            let field = Shown(node, language)
            if field.node.isSimple, let last = boxes.last, last.fields[0].node.isSimple, last.title == node.group {
                boxes[boxes.count - 1].fields.append(field)
            } else { boxes.append(Box(title: field.node.isSimple ? node.group : field.label, fields: [field])) }
        }
    }

    var body: some View {
        ForEach(boxes) { box in
            let first = box.fields[0]
            if first.node.rows != nil { Rows(workspace: workspace, editor: editor, node: first.node, label: first.label, help: first.help, language: $language) } else if let title = box.title {
                Card {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: title).text(.strong).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                        if !first.node.isSimple {
                            if let help = first.help { Help(verbatim: help) }
                            if let issue = first.node.issue { Issue(text: issue) }
                        }
                    }
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    Line()
                    fields(first.node.nodes.map { $0.map { Shown($0, language) } } ?? box.fields).padding(16)
                }
            } else { fields(box.fields) }
        }
    }

    private func fields(_ fields: [Shown]) -> some View {
        VStack(alignment: .leading, spacing: 20) {
            ForEach(fields) { field in
                if field.node.isSimple { FieldView(workspace: workspace, editor: editor, node: field.node, label: field.label, help: field.help) } else {
                    // A list or a group inside a group gets a screen of its own.
                    Field(label: field.label, help: field.help, issue: field.node.issue) {
                        NavigationLink { FormScreen(workspace: workspace, editor: editor, place: field.id, language: $language) } label: {
                            HStack { Text(verbatim: summary(field)).text(.body).lineLimit(2).multilineTextAlignment(.leading); Spacer(minLength: 0); Chevron() }.inputFrame()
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
    @State private var arranges = false
    @State private var removes: Int?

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
                if !rows.isEmpty, !node.locked { Button(arranges ? "Done" : "Arrange") { hideKeyboard(); withAnimation(.easeOut(duration: 0.15)) { arranges.toggle() } }.buttonStyle(MicaButton(kind: .ghost)) }
            }
            .padding(.leading, 16).padding(.trailing, 6).padding(.vertical, 6).frame(minHeight: 48)
            ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                Line()
                if arranges { arrange(row, index) } else { open(row) }
            }
            if node.canAdd == true, !node.locked {
                Line()
                add
            }
        }
        .confirmationDialog("Remove this?", isPresented: Binding(get: { removes != nil }, set: { if !$0 { removes = nil } }), titleVisibility: .visible, presenting: removes) { index in
            Button("Remove", role: .destructive) { editor.removeRow(node, index) }
        } message: { index in if rows.indices.contains(index) { Text(verbatim: rows[index].title) } }
    }

    private func open(_ row: Row) -> some View {
        HStack(spacing: 8) {
            NavigationLink { FormScreen(workspace: workspace, editor: editor, place: row.id, language: $language) } label: {
                HStack(spacing: 8) { name(row); Spacer(minLength: 0); if row.number == nil { Chevron() } }.frame(minHeight: 44).contentShape(.rect)
            }
            if let number = row.number {
                NumberInput(editor: editor, node: number).frame(width: 112)
                NavigationLink { FormScreen(workspace: workspace, editor: editor, place: row.id, language: $language) } label: { Chevron().frame(width: 24, height: 44).contentShape(.rect) }.accessibilityHidden(true)
            }
        }
        .buttonStyle(.plain)
        .disabled(row.unknown == true)
        .padding(.leading, 16).padding(.trailing, row.number == nil ? 16 : 8).padding(.vertical, 8)
    }

    private func name(_ row: Row) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            RowLabel(workspace: workspace, title: row.title, summary: row.summary, thumbnail: row.thumbnail)
            if let issue = row.issue { Issue(text: issue) }
        }
    }

    private func arrange(_ row: Row, _ index: Int) -> some View {
        HStack(spacing: 0) {
            name(row)
            Spacer(minLength: 8)
            RowTool(icon: "arrow-up", name: "Move up", isOff: index == 0) { withAnimation(.easeOut(duration: 0.15)) { editor.moveRow(node, from: index, to: index - 1) } }
            RowTool(icon: "arrow-down", name: "Move down", isOff: index == rows.count - 1) { withAnimation(.easeOut(duration: 0.15)) { editor.moveRow(node, from: index, to: index + 2) } }
            RowTool(icon: "trash", name: "Remove", isOff: node.canRemove == false) { removes = index }
        }
        .padding(.leading, 16).padding(.trailing, 4).padding(.vertical, 8)
    }

    @ViewBuilder private var add: some View {
        let label = (node.addLabel.map { Titled("plus", verbatim: $0) } ?? Titled("plus", "Add")).text(.strong).foregroundStyle(Color.ink)
        if let blocks = node.blocks {
            Menu { ForEach(blocks, id: \.value) { block in Button(block.label) { editor.addRow(node, block: block.value) } } } label: {
                label.frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).padding(.horizontal, 16).padding(.vertical, 4).contentShape(.rect)
            }
        } else { Button { editor.addRow(node) } label: { label }.buttonStyle(RowButton()) }
    }
}
