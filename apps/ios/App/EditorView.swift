import MicaContent
import SwiftUI

/// A document as a form. The model gives every field.
struct EditorView: View {
    let workspace: Workspace
    let part: Part
    let id: String?
    /// The row or the block to open, when it is still there; nil for the whole form.
    var place: String?
    @State private var editor: Editor?
    @State private var problem: String?
    @State private var language: String?

    var body: some View {
        Group {
            if let editor {
                FormScreen(workspace: workspace, editor: editor, place: place.flatMap { editor.form.screen($0) == nil ? nil : $0 }, language: $language)
            } else {
                CannotOpen(title: part.label, problem: problem)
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

/// The place of a form until it is there, or why it does not come.
struct CannotOpen: View {
    let title: String
    let problem: String?
    var body: some View {
        ListPage(title: title) { if let problem { Notice(kind: .error, text: Text("Mica cannot open this"), detail: problem).bare() } }
            .overlay { if problem == nil { Waiting() } }
    }
}

extension EnvironmentValues {
    /// The screen is a part of the sheet for a new entry.
    @Entry var isNewEntry = false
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
