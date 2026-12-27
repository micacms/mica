import MicaContent
import SwiftUI

/// What is not on the website yet, in the words of the model, and the one button that sends it.
struct PublishView: View {
    let workspace: Workspace
    @Environment(AppModel.self) private var app: AppModel?
    /// Whose version wins, for each document in conflict.
    @State private var answers: [Clash.ID: Winner] = [:]
    @State private var canAsk = false
    @State private var showsSettings = false
    @State private var discards: Draft?
    /// My version that somebody wants to delete for good.
    @State private var forgets: Kept.ID?
    @Environment(Shell.self) private var shell: Shell?

    private var outcome: Outcome? { workspace.outcome }
    /// Only the network is missing, and no answer of a person.
    private var waits: Bool {
        guard workspace.waiting > 0 else { return false }
        switch outcome {
        case .conflict, .refused, .broken, .failed: return false
        default: return true
        }
    }
    private var clashes: [Clash] { if case .conflict(let all) = outcome { all } else { [] } }

    /// What stops Publish until somebody corrects it.
    private struct Obstacle: Identifiable {
        let id: String, title: String
        let part: Part?, entry: String?
        var isList = false
        var place: String?
    }
    private var obstacles: [Obstacle] {
        let open = workspace.incorrect.map { Obstacle(id: "\($0.part.name)/\($0.id ?? "")", title: $0.form.title, part: $0.part, entry: $0.id) }
        return open
            + workspace.drafts.filter { draft in !draft.problems.isEmpty && !open.contains { $0.id == draft.id } }
            .map {
                Obstacle(
                    id: $0.id, title: $0.review.title, part: $0.review.isRemoved ? nil : $0.part, entry: $0.entry, isList: $0.kind == .order,
                    place: $0.problems.first?.place)
            }
    }

    var body: some View {
        page
            .refreshable { await workspace.readDrafts() }
            // The page shows how far a long publish is, in the place of the button.
            .safeAreaInset(edge: .bottom, spacing: 0) { if canPublish, !(workspace.isPublishing && workspace.work?.isLong == true) { bottom } }
            // An answer belongs to the two versions that the person saw.
            .onChange(of: clashes) { old, new in answers = answers.filter { id, _ in new.first { $0.id == id } == old.first { $0.id == id } } }
            .task(id: waits || workspace.live == .building) { canAsk = waits || workspace.live == .building ? await Messages.canAsk() : false }
            .onAppear { workspace.watch() }
            .sheet(isPresented: $showsSettings) { SettingsView(workspace: workspace) }
    }

    private var page: some View {
        // What is not saved yet is no draft.
        let wrong = obstacles.filter { one in !workspace.drafts.contains { $0.id == one.id } }
        return Page(title: String(localized: "Publish"), isLarge: true) {
            Help("Saved changes that are not on the website yet")
        } content: {
            // The last answer is old while the app tries again.
            if workspace.isPublishing, workspace.work?.isLong == true {
            } else if waits {
                waiting
            } else if let outcome, outcome != .published {
                result(outcome)
            } else {
                sent
            }
            ForEach(clashes) { clash in ClashView(clash: clash, answer: $answers[clash.id]) }
            ForEach(wrong) { unsaved($0) }
            ForEach(workspace.drafts) { card($0) }
            if workspace.drafts.isEmpty, wrong.isEmpty, workspace.waiting == 0, outcome == nil, !isOnItsWay {
                Nothing(title: "Everything is published", message: "Change something under Content. It appears here before it goes on the website.")
            }
            if !workspace.kept.isEmpty { kept }
        }
    }

    /// What lost in a conflict, until somebody wants it back.
    private var kept: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Your versions from conflicts").text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader)
            Card {
                DragRows(
                    items: workspace.kept, name: \.name.title, canMove: false, canDelete: { _ in true },
                    asks: {
                        forgets = $0.id
                        return true
                    }
                ) { _, _ in
                } content: { one, _ in
                    row(one)
                }
            }
            Help("They stay on this phone for \(Kept.days) days.")
        }
    }

    private func row(_ one: Kept) -> some View {
        let isBlocked = workspace.isBlocked(one)
        let when = one.date.formatted(.relative(presentation: .named).locale(Speech.shared.locale))
        return Beside(spacing: 8) {
            VStack(alignment: .leading, spacing: 1) {
                Text(verbatim: one.name.title).text(.strong).foregroundStyle(Color.ink)
                Text(verbatim: (one.name.label == one.name.title ? "" : "\(one.name.label) · ") + when)
                    .text(.help).foregroundStyle(Color.inkSubtle)
                if isBlocked { Help("Publish or discard the open change first.") }
            }
        } second: {
            Button("Bring back") { Task { await workspace.bringBack(one) } }.buttonStyle(MicaButton()).disabled(isBlocked || workspace.isLocked)
        }
        .padding(.horizontal, 16).padding(.vertical, 10)
        .confirmationDialog(
            "Delete your version of “\(one.name.title)”?", isPresented: Binding(get: { forgets == one.id }, set: { if !$0 { forgets = nil } }),
            titleVisibility: .visible
        ) {
            Button("Delete", role: .destructive) { Task { await workspace.forget(one) } }
        }
    }

    /// The way out when the website does not take a change.
    @ViewBuilder private var takesBack: some View {
        if workspace.waiting > 0 {
            Button("Make it a draft again") { Task { await workspace.takeBack() } }.buttonStyle(MicaButton()).disabled(workspace.isLocked)
        }
    }

    private func unsaved(_ one: Obstacle) -> some View {
        Card {
            open(one) {
                HStack(spacing: 8) {
                    Beside(spacing: 8) {
                        Text(verbatim: one.title).text(.strong).foregroundStyle(Color.ink)
                    } second: {
                        StatusPill(kind: .error, text: "Not saved yet")
                    }
                    Chevron()
                }
            }
            .buttonStyle(RowButton())
        }
    }

    private var bottom: some View {
        VStack(spacing: 0) {
            reason
            button
        }.background { if reasonShows { Color.ground.ignoresSafeArea() } }
            // It stays over the page, so it must leave room for it.
            .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    }

    private func card(_ draft: Draft) -> some View {
        Card {
            Beside(spacing: 4) {
                if let part = draft.part, !draft.review.isRemoved {
                    NavigationLink {
                        if draft.kind == .order {
                            EntriesView(workspace: workspace, part: part)
                        } else {
                            EditorView(workspace: workspace, part: part, id: draft.entry)
                        }
                    } label: {
                        name(draft)
                    }
                    .buttonStyle(.plain)
                } else {
                    name(draft)
                }
            } second: {
                Button("Discard") { discards = draft }.buttonStyle(MicaButton(kind: .ghost)).disabled(workspace.isBusy)
                    // iOS shows the question at the view that has it.
                    .confirmationDialog(
                        "Discard this change?", isPresented: Binding(get: { discards?.id == draft.id }, set: { if !$0 { discards = nil } }),
                        titleVisibility: .visible
                    ) {
                        Button("Discard", role: .destructive) {
                            shell?.withdraw()
                            Task { await workspace.discard(draft) }
                        }
                    } message: {
                        Text("\(draft.review.title) goes back to what is on the website.")
                    }
            }
            .padding(.leading, 16).padding(.trailing, 6).padding(.vertical, 6)
            if hasDetails(draft) {
                Line()
                VStack(alignment: .leading, spacing: 16) {
                    if draft.kind == .image, draft.review.isNew {
                        FileTile(workspace: workspace, path: "/" + draft.id, isImage: workspace.files.first { $0.path == "/" + draft.id }?.isImage ?? true)
                            .frame(width: 96, height: 96).clipShape(.rect(cornerRadius: 6))
                    }
                    if draft.review.isRemoved { Text("It leaves the website when you publish.").text(.help).foregroundStyle(Color.inkMuted) }
                    ForEach(draft.problems, id: \.self) { flaw($0, in: draft) }
                    ForEach(draft.review.changes, id: \.self) { BeforeAfter(change: $0, showsBefore: !draft.review.isNew) }
                }
                .padding(16)
            }
        }
    }

    /// What is wrong, and the way to the row that it is in. The name of the entry opens its form.
    @ViewBuilder private func flaw(_ flaw: Draft.Flaw, in draft: Draft) -> some View {
        let text = HStack(alignment: .top, spacing: 8) {
            Icon("circle-alert")
            Text(verbatim: flaw.text).text(.help).multilineTextAlignment(.leading)
            Spacer(minLength: 0)
            if flaw.place != nil { Icon("chevron-right") }
        }.foregroundStyle(Color.danger)
        if let part = draft.part, let place = flaw.place, !draft.review.isRemoved {
            NavigationLink {
                EditorView(workspace: workspace, part: part, id: draft.entry, place: place)
            } label: {
                text.frame(minHeight: 44).contentShape(.rect)
            }.buttonStyle(.plain)
        } else {
            text
        }
    }

    private func hasDetails(_ draft: Draft) -> Bool {
        draft.review.isRemoved || !draft.problems.isEmpty || !draft.review.changes.isEmpty || draft.kind == .image && draft.review.isNew
    }

    private func name(_ draft: Draft) -> some View {
        Beside(spacing: 8) {
            VStack(alignment: .leading, spacing: 1) {
                Text(verbatim: draft.review.title).text(.strong).foregroundStyle(Color.ink).lineLimit(draft.kind == .image ? 1 : nil).truncationMode(.middle)
                if draft.review.title != draft.label { Text(verbatim: draft.label).text(.help).foregroundStyle(Color.inkSubtle) }
            }
            .multilineTextAlignment(.leading)
        } second: {
            if draft.review.isNew { StatusPill(kind: .draft, text: "New") } else if draft.review.isRemoved { StatusPill(kind: .error, text: "Deleted") }
        }
        .frame(minHeight: 44).contentShape(.rect)
    }

    private var button: some View {
        let count = workspace.drafts.count
        return Button {
            publish()
        } label: {
            HStack(spacing: 8) {
                if workspace.isPublishing {
                    Working("Publishing…")
                } else if !clashes.isEmpty {
                    Text("Publish")
                } else if count > 0 {
                    Text("Publish \(count) changes")
                } else {
                    Text("Try again")
                }
            }
        }
        .buttonStyle(MicaButton(kind: .primary, isWide: true))
        .disabled(workspace.isBusy && !workspace.isPublishing || reasonShows).allowsHitTesting(!workspace.isPublishing)
        .padding(.horizontal, 16).padding(.vertical, 12)
    }

    private var canPublish: Bool { !workspace.drafts.isEmpty || workspace.waiting > 0 }
    private var needsAnswer: Bool { clashes.contains { answers[$0.id] == nil } }
    private var reasonShows: Bool { !obstacles.isEmpty || needsAnswer }

    /// Why the button does not work now, and the way to what is wrong.
    @ViewBuilder private var reason: some View {
        if let first = obstacles.first {
            open(first) {
                HStack(spacing: 8) {
                    Icon("circle-alert").foregroundStyle(Color.danger)
                    Text("\(obstacles.count) entries need a correction first").text(.label).foregroundStyle(Color.ink)
                    if first.part != nil { Chevron() }
                }
                .frame(maxWidth: .infinity, minHeight: 44).contentShape(.rect)
            }
            .buttonStyle(.plain).padding(.horizontal, 16)
        } else if needsAnswer {
            Text("Choose a version for each entry first").text(.label).foregroundStyle(Color.ink).frame(maxWidth: .infinity, minHeight: 44).padding(
                .horizontal, 16)
        }
    }

    /// Something in the library, or an entry that is gone, has no form.
    @ViewBuilder private func open(_ one: Obstacle, @ViewBuilder label: () -> some View) -> some View {
        if let part = one.part {
            NavigationLink {
                if one.isList {
                    EntriesView(workspace: workspace, part: part)
                } else {
                    EditorView(workspace: workspace, part: part, id: one.entry, place: one.place)
                }
            } label: {
                label()
            }
        } else {
            label()
        }
    }

    private func publish() { Task { await workspace.publish(answers) } }

    private var waiting: some View {
        var detail: String?
        if case .waits(let text) = outcome { detail = text }
        let host = app?.hasNetwork == true ? app?.website?.address?.host.name : nil
        return Notice(
            kind: .warning,
            text: host.map {
                Text(
                    "\($0) does not answer in this network. Your change is safe on this phone, and the app tries again by itself. Some Wi-Fi networks block the way: then switch Wi-Fi off for a moment."
                )
            } ?? Text("No connection. Your change is safe on this phone. It goes to the website by itself when the network is back."),
            detail: detail
        ) { asks }
    }

    @ViewBuilder private var asks: some View {
        if canAsk {
            Button("Tell me when it is there") {
                Task {
                    await Messages.ask()
                    canAsk = false
                }
            }.buttonStyle(MicaButton())
        }
    }

    private var isOnItsWay: Bool { workspace.live == .building || workspace.live == .late }

    /// What is on the Git host, and whether the website shows it. A build that runs is news also after a new start of the app.
    @ViewBuilder private var sent: some View {
        switch workspace.live {
        case .building:
            Notice(kind: .success, text: Text("Published. The website is being updated now. That often takes a few minutes."), isBusy: true) { asks }
        case .late:
            Notice(
                kind: .warning,
                text: Text("Published, but the website does not show it yet. Its update can have failed. Ask the person who looks after the website."))
        case .shown where outcome == .published:
            Notice(kind: .success, text: Text("Your change is on the website now.")) {
                if let link = app?.link() { Link("Open the website", destination: link).buttonStyle(MicaButton()) }
            }
        default: if let outcome { result(outcome) }
        }
    }

    @ViewBuilder private func result(_ outcome: Outcome) -> some View {
        switch outcome {
        case .published where app?.website?.address == nil:
            Notice(kind: .success, text: Text("Published in the demo. On a real website, everybody would now see it after a few minutes."))
        case .published:
            Notice(kind: .success, text: Text("Published. The website shows it after its next build, often within a few minutes.")) {
                // Without it, the app cannot look at the website.
                if workspace.page == nil { Button("Add the address of the website") { showsSettings = true }.buttonStyle(MicaButton()) }
            }
        case .waits: EmptyView()
        case .refused(let detail, .readOnly):
            Notice(
                kind: .error,
                text: Text(
                    "The key of this phone cannot write. Your change is safe on this phone. Ask the person who looks after the website to give the key write access."
                ), detail: detail
            ) { takesBack }
        case .refused(let detail, .rule):
            Notice(
                kind: .error,
                text: Text(
                    "A rule of the project does not let this app publish. Your change is safe on this phone. Ask the person who looks after the website."),
                detail: detail
            ) { takesBack }
        case .refused(let detail, .other):
            Notice(
                kind: .error, text: Text("The website did not accept the change. It is safe on this phone. Ask the person who looks after the website."),
                detail: detail
            ) { takesBack }
        case .conflict:
            Notice(
                kind: .warning,
                text: Text(
                    "Somebody else changed the same thing. Choose for each entry which version goes on the website. If you use theirs, yours stays on this phone for \(Kept.days) days."
                ))
        case .broken(let documents):
            Notice(
                kind: .error,
                text: Text(
                    "Somebody else published something, and this does not fit with it. Correct it under Content, then publish again. Your change is safe on this phone."
                )
            ) {
                ForEach(documents, id: \.self) { Text(verbatim: $0).text(.help).foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true) }
                takesBack
            }
        case .failed(let detail): Notice(kind: .error, text: Text("The change is not published. It is safe on this phone."), detail: detail) { takesBack }
        }
    }
}
