import MicaContent
import SwiftUI

/// What opens from a row of a form on a page of its own. A long list does not keep its rows, so the page holds this.
@MainActor @Observable
final class Opener {
    enum Screen: Hashable {
        /// A new row of a list. `place` is its path, once it is there.
        case row(list: String, place: String?)
        case file(field: String, label: String, index: Int)
        case files(field: String, label: String)
    }
    var screen: Screen?
    /// The path of a new row that nobody wrote into yet, as far as this page knows.
    @ObservationIgnored var added: String?
}

extension View {
    /// The pages that the fields on this page open.
    func opens(_ workspace: Workspace, _ editor: Editor, _ language: Binding<String?>) -> some View {
        modifier(Opens(workspace: workspace, editor: editor, language: language))
    }
}

private struct Opens: ViewModifier {
    let workspace: Workspace
    let editor: Editor
    @Binding var language: String?
    @State private var opener = Opener()

    func body(content: Content) -> some View { content.environment(opener).navigationDestination(item: $opener.screen) { view($0) } }

    @ViewBuilder private func view(_ screen: Opener.Screen) -> some View {
        switch screen {
        case .row(let list, let place): row(list, place).onDisappear { leave() }
        case .file(let field, let label, let index): FileScreen(workspace: workspace, editor: editor, id: field, label: label, index: index)
        case .files(let field, let label): AlbumScreen(workspace: workspace, editor: editor, id: field, label: label)
        }
    }

    /// A row that gets its name from a choice begins with that choice, and is not there before.
    @ViewBuilder private func row(_ list: String, _ place: String?) -> some View {
        if let place {
            FormScreen(workspace: workspace, editor: editor, place: place, language: $language)
        } else if let node = editor.node(list), let choice = node.firstChoice {
            ChoicesPage(
                title: node.addLabel ?? choice.label, workspace: workspace, editor: editor, node: choice,
                take: { value in
                    let place = editor.addRow(node, start: value)
                    // The other fields can wait when none of them must have a value.
                    let isDone = editor.form.screen(place)?.nodes.contains { $0.required && $0.isEmpty && !$0.locked } != true
                    opener.screen = isDone ? nil : .row(list: list, place: place)
                },
                head: {})
        }
    }

    /// Nobody wrote anything into the new row: it goes, and does not stop Publish.
    private func leave() {
        guard opener.screen == nil, let added = opener.added else { return }
        editor.dropUntouched(added)
        opener.added = nil
    }
}

/// The rows of a list, or the blocks of a page.
struct Rows: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let title: String?
    let help: String?
    @Binding var language: String?
    @Environment(Opener.self) private var opener: Opener?
    @Environment(Shell.self) private var shell: Shell?
    @ScaledMetric(relativeTo: .body) private var numberWidth = 100.0

    private var rows: [Row] { node.rows ?? [] }
    private var canMove: Bool { !node.locked && rows.count > 1 }
    private var canRemove: Bool { !node.locked && node.canRemove != false }
    private var canAdd: Bool { node.canAdd == true && !node.locked }

    var body: some View {
        Section {
            ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in line(row, index) }
                .onMove(perform: canMove ? { from, to in if let step = [Row].step(from, to) { move(step.from, step.to) } } : nil)
            if canAdd { add }
        } header: {
            if let title { Text(verbatim: title) }
        } footer: {
            let isMissing = node.required && rows.isEmpty
            if help != nil || node.issue != nil || isMissing {
                VStack(alignment: .leading, spacing: 4) {
                    if let issue = node.issue { Issue(text: issue) } else if isMissing { Text("Required") }
                    if let help { Text(verbatim: help) }
                }
            }
        }
    }

    @ViewBuilder private func line(_ row: Row, _ index: Int) -> some View {
        Group {
            if row.unknown == true {
                label(row, index).foregroundStyle(Color.inkSubtle)
            } else {
                NavigationLink {
                    FormScreen(workspace: workspace, editor: editor, place: row.path, language: $language)
                } label: {
                    label(row, index)
                }
                .navigationLinkIndicatorVisibility(canMove ? .hidden : .automatic)
            }
        }
        // A button with the role of a deletion takes the row away before the undo knows it.
        .swipeActions { if canRemove { Button("Delete", systemImage: "trash") { remove(row, index) }.tint(.danger) } }
        .contextMenu {
            if canAdd { Button("Duplicate", systemImage: "plus.square.on.square") { withAnimation { editor.copyRow(node, index) } } }
            if canRemove { Button("Delete", systemImage: "trash", role: .destructive) { remove(row, index) } }
        }
    }

    private func label(_ row: Row, _ index: Int) -> some View {
        HStack(spacing: 8) {
            Beside(spacing: 8) {
                VStack(alignment: .leading, spacing: 2) {
                    RowLabel(workspace: workspace, title: row.title, summary: row.summary, thumbnail: row.thumbnail)
                    if let issue = row.issue { Issue(text: issue) }
                }
            } second: {
                if let number = row.number { NumberInput(editor: editor, node: number, isSmall: true).frame(width: min(numberWidth, 160)) }
            }
            if canMove {
                ReorderHandle(
                    name: row.title, up: index == 0 ? nil : { move(index, index - 1) }, down: index == rows.count - 1 ? nil : { move(index, index + 1) })
            }
        }
    }

    @ViewBuilder private var add: some View {
        let title = node.addLabel ?? String(localized: "Add")
        if let blocks = node.blocks {
            Menu {
                ForEach(blocks, id: \.value) { block in Button(block.label) { add(block: block.value) } }
            } label: {
                Label(title, systemImage: "plus").frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
            }
        } else {
            Button(title, systemImage: "plus") { add() }
        }
    }

    private func add(block: String? = nil) {
        hideKeyboard()
        if block == nil, node.firstChoice != nil {
            opener?.screen = .row(list: node.id, place: nil)
            return
        }
        let place = editor.addRow(node, block: block)
        guard editor.form.screen(place)?.nodes.isEmpty == false else { return }
        opener?.added = place
        opener?.screen = .row(list: node.id, place: place)
    }

    private func remove(_ row: Row, _ index: Int) {
        let back = withAnimation { editor.removeRow(node, index) }
        // Another change of the rows can give the place to another row.
        let shape = editor.shape
        shell?.offer(String(localized: "“\(row.title)” deleted"), while: { [weak editor] in editor?.shape == shape }, { withAnimation { back() } })
    }

    /// `to` is the place after the move.
    private func move(_ from: Int, _ to: Int) {
        let title = rows[from].title
        let back = editor.moveRow(node, from: from, to: to > from ? to + 1 : to)
        let shape = editor.shape
        shell?.offer(String(localized: "“\(title)” moved"), while: { [weak editor] in editor?.shape == shape }, { withAnimation { back() } })
    }
}
