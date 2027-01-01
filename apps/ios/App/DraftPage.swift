import MicaContent
import SwiftUI

extension Draft {
    var state: String {
        review.isNew ? String(localized: "New") : review.isRemoved ? String(localized: "Deleted") : String(localized: "Changed")
    }
}

/// One change, before and after, with the way to the entry.
struct DraftPage: View {
    let workspace: Workspace
    let draft: Draft
    @State private var asks = false
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        // It can change while the page is open: somebody goes to the entry and comes back.
        let now = workspace.drafts.first { $0.id == draft.id } ?? draft
        ListPage(title: now.review.title) {
            if now.kind == .image, now.review.isNew {
                let path = "/" + now.id
                Section {
                    if workspace.files.first(where: { $0.path == path })?.isImage != false {
                        Color.clear.frame(height: 260).overlay { Picture(workspace: workspace, path: path, side: 900, fills: false) }.bare()
                    } else {
                        FileCard(workspace: workspace, path: path)
                    }
                }
            }
            if now.review.isRemoved { Text("It leaves the website when you publish.").foregroundStyle(Color.inkSubtle) }
            ForEach(now.review.changes, id: \.self) { change in
                Section {
                    if !now.review.isNew, !change.isAdded { Version(title: change.isRemoved ? "Removed" : "Before", text: change.before, isOld: true) }
                    if !change.isRemoved { Version(title: now.review.isNew ? nil : change.isAdded ? "New" : "After", text: change.after) }
                } header: {
                    Text(verbatim: change.label)
                }
            }
            if let part = now.part, !now.review.isRemoved {
                Section {
                    NavigationLink {
                        if now.kind == .order {
                            EntriesView(workspace: workspace, part: part)
                        } else {
                            EditorView(workspace: workspace, part: part, id: now.entry)
                        }
                    } label: {
                        Label("Open under Content", systemImage: "square.and.pencil")
                    }
                }
            }
            Section {
                Button(role: .destructive) {
                    asks = true
                } label: {
                    Text("Discard the change").foregroundStyle(Color.danger).frame(maxWidth: .infinity)
                }
                .disabled(workspace.isBusy).asksDiscard($asks, of: now, in: workspace)
            }
        }
        .navigationSubtitle(Text(verbatim: now.review.title == now.label ? now.state : "\(now.label) · \(now.state)"))
        // Somebody discarded or published it.
        .onChange(of: workspace.drafts.contains { $0.id == draft.id }) { _, isThere in if !isThere { dismiss() } }
    }
}

/// One of two versions of a value.
struct Version: View {
    var title: LocalizedStringKey?
    let text: String
    /// It steps back behind the other one.
    var isOld = false

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            if let title { Text(title).font(.footnote).foregroundStyle(Color.inkSubtle) }
            if text.isEmpty { Text("empty").foregroundStyle(Color.inkSubtle) } else { Text(verbatim: text).foregroundStyle(isOld ? Color.inkSubtle : .ink) }
        }.accessibilityElement(children: .combine)
    }
}

extension View {
    /// A swipe discards the change of the row, after a question.
    @ViewBuilder func discards(_ draft: Draft?, in workspace: Workspace) -> some View {
        if let draft { modifier(Discards(draft: draft, workspace: workspace)) } else { self }
    }

    func asksDiscard(_ asks: Binding<Bool>, of draft: Draft, in workspace: Workspace) -> some View {
        modifier(AsksDiscard(asks: asks, draft: draft, workspace: workspace))
    }
}

private struct Discards: ViewModifier {
    let draft: Draft
    let workspace: Workspace
    @State private var asks = false

    func body(content: Content) -> some View {
        content
            .swipeActions { Button("Discard", systemImage: "arrow.uturn.backward") { asks = true }.tint(.danger).disabled(workspace.isBusy) }
            .contextMenu { Button("Discard the change", systemImage: "arrow.uturn.backward", role: .destructive) { asks = true }.disabled(workspace.isBusy) }
            // iOS shows the question at the view that has it.
            .asksDiscard($asks, of: draft, in: workspace)
    }
}

private struct AsksDiscard: ViewModifier {
    @Binding var asks: Bool
    let draft: Draft
    let workspace: Workspace
    @Environment(Shell.self) private var shell: Shell?

    func body(content: Content) -> some View {
        content.confirmationDialog("Discard this change?", isPresented: $asks, titleVisibility: .visible) {
            Button("Discard", role: .destructive) {
                shell?.withdraw()
                Task { await workspace.discard(draft) }
            }
        } message: {
            draft.review.isNew ? Text("It is new, so nothing of it stays.") : Text("\(draft.review.title) goes back to what is on the website.")
        }
    }
}

/// What lost in a conflict, until somebody wants it back.
struct KeptPage: View {
    let workspace: Workspace
    /// My version that somebody wants to delete for good.
    @State private var forgets: Kept.ID?

    var body: some View {
        ListPage(title: String(localized: "Your versions from conflicts")) {
            Section {
                ForEach(workspace.kept) { row($0) }
            } footer: {
                Text("They stay on this phone for \(Kept.days) days.")
            }
        }
        .overlay { if workspace.kept.isEmpty { ContentUnavailableView("Nothing here", systemImage: "tray") } }
    }

    private func row(_ one: Kept) -> some View {
        let isBlocked = workspace.isBlocked(one)
        let when = one.date.formatted(.relative(presentation: .named).locale(Speech.shared.locale))
        return Beside(spacing: 8) {
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: one.name.title)
                Text(verbatim: (one.name.label == one.name.title ? "" : "\(one.name.label) · ") + when).font(.subheadline).foregroundStyle(Color.inkSubtle)
                if isBlocked { Help("Publish or discard the open change first.") }
            }
        } second: {
            Button("Bring back") { Task { await workspace.bringBack(one) } }.buttonStyle(.bordered).disabled(isBlocked || workspace.isLocked)
        }
        .swipeActions { Button("Delete", systemImage: "trash") { forgets = one.id }.tint(.danger) }
        .confirmationDialog(
            "Delete your version of “\(one.name.title)”?", isPresented: Binding(get: { forgets == one.id }, set: { if !$0 { forgets = nil } }),
            titleVisibility: .visible
        ) {
            Button("Delete", role: .destructive) { Task { await workspace.forget(one) } }
        }
    }
}
