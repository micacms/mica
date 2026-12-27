import MicaContent
import SwiftUI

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
