import MicaContent
import SwiftUI

/// What is not on the website yet, in the words of the model, and the one button that sends it.
struct PublishView: View {
    let workspace: Workspace
    @Environment(AppModel.self) private var app: AppModel?
    @State private var asksWinner = false
    @State private var discards: Draft?
    @Environment(Shell.self) private var shell: Shell?

    private var outcome: Outcome? { workspace.outcome }
    /// Only the network is missing, and no answer of a person.
    private var waits: Bool {
        guard workspace.waiting > 0 else { return false }
        switch outcome { case .conflict, .refused, .broken, .failed: return false; default: return true }
    }
    private var hasProblems: Bool { workspace.drafts.contains { !$0.problems.isEmpty } }

    var body: some View {
        Page(title: String(localized: "Publish"), isLarge: true) { Help("Saved changes that are not on the website yet") } content: {
            if waits { waiting } else if let outcome { result(outcome) }
            ForEach(workspace.drafts) { card($0) }
            if workspace.drafts.isEmpty, workspace.waiting == 0, outcome == nil {
                Nothing(title: "Everything is published", message: "Change something under Content. It appears here before it goes on the website.")
            }
        }
        .refreshable { await workspace.readDrafts() }
        .safeAreaInset(edge: .bottom, spacing: 0) { button }
    }

    private func card(_ draft: Draft) -> some View {
        Card {
            HStack(spacing: 4) {
                if let part = draft.part, !draft.review.isRemoved {
                    NavigationLink {
                        if draft.kind == .order { EntriesView(workspace: workspace, part: part) } else { EditorView(workspace: workspace, part: part, id: draft.entry) }
                    } label: { name(draft) }
                    .buttonStyle(.plain)
                } else { name(draft) }
                Button("Discard") { discards = draft }.buttonStyle(MicaButton(kind: .ghost)).disabled(workspace.isBusy)
                    // iOS shows the question at the view that has it.
                    .confirmationDialog("Discard this change?", isPresented: Binding(get: { discards?.id == draft.id }, set: { if !$0 { discards = nil } }), titleVisibility: .visible) {
                        Button("Discard", role: .destructive) { shell?.withdraw(); Task { await workspace.discard(draft) } }
                    } message: { Text("\(draft.review.title) goes back to what is on the website.") }
            }
            .padding(.leading, 16).padding(.trailing, 6).padding(.vertical, 6)
            if hasDetails(draft) {
                Line()
                VStack(alignment: .leading, spacing: 16) {
                    if draft.kind == .image, draft.review.isNew { FileTile(workspace: workspace, path: "/" + draft.id, isImage: workspace.files.first { $0.path == "/" + draft.id }?.isImage ?? true).frame(width: 96, height: 96).clipShape(.rect(cornerRadius: 6)) }
                    if draft.review.isRemoved { Text("It leaves the website when you publish.").text(.help).foregroundStyle(Color.inkMuted) }
                    ForEach(draft.problems, id: \.self) { problem in
                        HStack(alignment: .top, spacing: 8) { Icon("circle-alert"); Text(verbatim: problem).text(.help) }.foregroundStyle(Color.danger)
                    }
                    ForEach(draft.review.changes, id: \.self) { change in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(verbatim: change.label).text(.label).foregroundStyle(Color.ink)
                            HStack(alignment: .top, spacing: 8) {
                                if !draft.review.isNew { side("Before", change.before, .dangerSoft, .danger) }
                                side("After", change.after, .malachiteSoft, .malachite)
                            }
                            .fixedSize(horizontal: false, vertical: true)
                        }
                    }
                }
                .padding(16)
            }
        }
    }

    private func hasDetails(_ draft: Draft) -> Bool { draft.review.isRemoved || !draft.problems.isEmpty || !draft.review.changes.isEmpty || draft.kind == .image && draft.review.isNew }

    private func name(_ draft: Draft) -> some View {
        HStack(spacing: 8) {
            VStack(alignment: .leading, spacing: 1) {
                Text(verbatim: draft.review.title).text(.strong).foregroundStyle(Color.ink).lineLimit(draft.kind == .image ? 1 : nil).truncationMode(.middle)
                if draft.review.title != draft.label { Text(verbatim: draft.label).text(.help).foregroundStyle(Color.inkSubtle) }
            }
            .multilineTextAlignment(.leading)
            if draft.review.isNew { StatusPill(kind: .draft, text: "New") } else if draft.review.isRemoved { StatusPill(kind: .error, text: "Deleted") }
            Spacer(minLength: 0)
        }
        .frame(minHeight: 44).contentShape(.rect)
    }

    private func side(_ title: LocalizedStringKey, _ value: String, _ ground: Color, _ edge: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).text(.help).foregroundStyle(Color.inkMuted)
            if value.isEmpty { Text("empty").text(.body).foregroundStyle(Color.inkMuted) } else { Text(verbatim: value).text(.body).foregroundStyle(Color.ink).lineLimit(8) }
        }
        .padding(8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(ground.opacity(0.6), in: .rect(cornerRadius: 6))
        .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(edge.opacity(0.15)) }
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder private var button: some View {
        let count = workspace.drafts.count
        if count > 0 || workspace.waiting > 0 {
                Button { publish(nil) } label: {
                    HStack(spacing: 8) {
                        if workspace.isPublishing { ProgressView().tint(Color.onMalachite); Text("Publishing…") } else if count > 0 { Text("Publish \(count) changes") } else { Text("Try again") }
                    }
                }
                .buttonStyle(MicaButton(kind: .primary, isWide: true))
                .disabled(workspace.isBusy || hasProblems)
                .confirmationDialog("Somebody changed this on the website too", isPresented: $asksWinner, titleVisibility: .visible) {
                    Button("Keep mine") { publish(.mine) }
                    Button("Use theirs", role: .destructive) { publish(.theirs) }
                    Button("Decide later", role: .cancel) {}
                } message: { if case .conflict(let names) = outcome { Text(verbatim: names.joined(separator: "\n")) } }
                .padding(.horizontal, 16).padding(.vertical, 12)
        }
    }

    private func publish(_ winner: Winner?) {
        Task {
            await workspace.publish(winner: winner)
            if case .conflict = outcome { asksWinner = true }
        }
    }

    private var waiting: some View {
        var detail: String?
        if case .waits(let text) = outcome { detail = text }
        return Notice(kind: .warning, text: Text("No connection. Your change is safe on this phone. It goes to the website by itself when the network is back."), detail: detail)
    }

    @ViewBuilder private func result(_ outcome: Outcome) -> some View {
        switch outcome {
        case .published where app?.website?.address == nil: Notice(kind: .success, text: Text("Published in the demo. On a real website, everybody would now see it after a few minutes."))
        case .published: Notice(kind: .success, text: Text("Published. The website shows it after its next build, often within a few minutes."))
        case .waits: EmptyView()
        case .refused(let detail, .readOnly): Notice(kind: .error, text: Text("The key of this phone cannot write. Your change is safe on this phone. Ask the person who looks after the website to give the key write access."), detail: detail)
        case .refused(let detail, .rule): Notice(kind: .error, text: Text("A rule of the project does not let this app publish. Your change is safe on this phone. Ask the person who looks after the website."), detail: detail)
        case .refused(let detail, .other): Notice(kind: .error, text: Text("The website did not accept the change. It is safe on this phone. Ask the person who looks after the website."), detail: detail)
        case .conflict(let names):
            Notice(kind: .error, text: Text("Somebody changed this on the website too."), detail: names.joined(separator: "\n")) {
                Button("Choose a version") { asksWinner = true }.buttonStyle(MicaButton())
            }
        case .broken(let documents):
            Notice(kind: .error, text: Text("Somebody else published something, and this does not fit with it. Correct it under Content, then publish again. Your change is safe on this phone.")) {
                ForEach(documents, id: \.self) { Text(verbatim: $0).text(.help).foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true) }
            }
        case .failed(let detail): Notice(kind: .error, text: Text("The change is not published. It is safe on this phone."), detail: detail)
        }
    }
}
