import MicaContent
import SwiftUI

/// A new entry in a sheet: a few questions, or the whole form. Done makes it a draft, and Cancel takes it away. Until then the app keeps what is in it.
struct NewEntryView: View {
    let workspace: Workspace
    let part: Part
    var start = Start.empty
    /// Gets the ID when the entry is done.
    var made: (String) -> Void = { _ in }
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

    /// What the new entry has at the start: nothing, a title, the place where the person is, a photo, or the values of another entry.
    enum Start: Identifiable {
        case empty, here
        case named(String)
        case photo(NewPhoto)
        case copy(String)
        case unfinished(Editor)
        var id: String {
            switch self {
            case .empty: "empty"
            case .here: "here"
            case .named(let title): "named \(title)"
            case .photo(let photo): "photo \(photo.id)"
            case .copy(let id): "copy \(id)"
            case .unfinished(let editor): "\(ObjectIdentifier(editor))"
            }
        }
    }

    var body: some View {
        NavigationStack {
            Group {
                if let editor {
                    if let first, !showsForm {
                        assistant(editor).view(first)
                    } else {
                        FormScreen(workspace: workspace, editor: editor, place: nil, language: $language)
                    }
                } else {
                    CannotOpen(title: part.label, problem: problem)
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
        }.tint(Color.malachite)
            // The form starts without the way through the questions.
            .id(showsForm)
            .environment(\.isNewEntry, true).environment(\.looksForPlace, looks).environment(\.photoHasNoPlace, photoHasNoPlace)
            // A swipe closes only what is still empty.
            .interactiveDismissDisabled(!isEmpty)
            .alert(editor?.hasProblem == true ? "Correct the marked field first." : "Give the entry a title first.", isPresented: $needsTitle) {
                Button("OK") {}
                if editor?.hasProblem != true { Button("Finish it later") { postpone() } }
            }
            // Something else closed the sheet. A view of its own: the one above is a new one for the whole form.
            .background { Color.clear.onDisappear { if let editor, editor.isBeingWritten { postpone(editor) } } }
            .task {
                guard editor == nil else { return }
                await workspace.prepare()
                do {
                    switch start {
                    case .copy(let id): editor = try workspace.copy(of: id, in: part)
                    case .unfinished(let open): editor = open
                    case .empty, .here, .named, .photo: editor = try workspace.editor(part, "")
                    }
                    editor?.isBeingWritten = true
                    // A copy has its values already.
                    if case .copy = start {
                    } else if let editor {
                        // The title stays the first question, so that people can correct what they typed in a hurry.
                        if case .named(let title) = start, !title.isEmpty, let field = editor.start(named: title) {
                            first = .question(asked: [field])
                        } else {
                            first = assistant(editor).next(after: [])
                        }
                    }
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
            editor?.isBeingWritten = false
            editor?.save()
            if isEmpty || editor?.id != nil && editor?.hasProblem == false {
                if let id = editor?.id { made(id) }
                dismiss()
            } else if waits, editor?.hasProblem == false {
                postpone()
            } else {
                editor?.isBeingWritten = true
                needsTitle = true
            }
        }
    }

    private func discard() {
        if let editor { Task { if await workspace.abandon(editor) { dismiss() } } }
    }

    private func postpone() {
        hideKeyboard()
        if let editor { postpone(editor) }
        dismiss()
    }

    private func postpone(_ editor: Editor) {
        editor.isBeingWritten = false
        workspace.postpone(editor)
    }
}

/// The title of an entry that a field needs, as somebody typed it in the search; empty without one.
struct NewLink: Identifiable {
    let title: String
    var id: String { title }
}

extension View {
    /// Makes an entry of a collection in a sheet over the form, for a field that links to it. `made` gets the ID when the sheet is gone.
    func makesEntry(_ link: Binding<NewLink?>, of part: Part?, in workspace: Workspace, made: @escaping (String) -> Void) -> some View {
        modifier(MakesEntry(link: link, part: part, workspace: workspace, made: made))
    }
}

private struct MakesEntry: ViewModifier {
    @Binding var link: NewLink?
    let part: Part?, workspace: Workspace
    let made: (String) -> Void
    @State private var id: String?

    func body(content: Content) -> some View {
        content.sheet(item: $link) {
            if let id { made(id) }
            id = nil
        } content: { link in
            if let part { NewEntryView(workspace: workspace, part: part, start: .named(link.title)) { id = $0 } }
        }
    }
}

extension Workspace {
    /// The collection that a field links to; nil for the options of the model and for data of the website.
    func collection(of node: Node) -> Part? { node.collection.flatMap { name in parts.first { $0.name == name && $0.collection } } }
}

extension Part {
    /// What a button for a new entry says.
    func newLabel(_ title: String = "") -> String {
        let name = single ?? label
        return title.isEmpty ? String(localized: "New: \(name)") : String(localized: "New: \(name) “\(title)”")
    }
}
