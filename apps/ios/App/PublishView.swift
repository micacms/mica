import MicaContent
import SwiftUI

/// What is not on the website yet, and the one button that sends it.
struct PublishView: View {
    let workspace: Workspace
    @Environment(AppModel.self) private var app: AppModel?
    /// Whose version wins, for each document in conflict.
    @State private var answers: [Clash.ID: Winner] = [:]
    @State private var canAsk = false
    @State private var showsSettings = false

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
        let id: String, title: String, text: String
        let part: Part?, entry: String?
        var place: String?
        /// Nil for a form that is not saved yet.
        var draft: Draft?
    }
    private var obstacles: [Obstacle] {
        let open = workspace.incorrect.map {
            Obstacle(
                id: "\($0.part.name)/\($0.id ?? "")", title: $0.form.title,
                text: $0.form.nodes.lazy.compactMap(\.firstIssue).first ?? String(localized: "Not finished yet"), part: $0.part,
                entry: $0.id)
        }
        return open
            + workspace.drafts.filter { draft in !draft.problems.isEmpty && !open.contains { $0.id == draft.id } }.map {
                Obstacle(
                    id: $0.id, title: $0.review.title, text: $0.problems.map(\.text).joined(separator: "\n"), part: $0.review.isRemoved ? nil : $0.part,
                    entry: $0.entry, place: $0.problems.first?.place, draft: $0)
            }
    }

    var body: some View {
        // The page shows how far a long publish is, in the place of the button.
        let isLong = workspace.isPublishing && workspace.work?.isLong == true
        page(isLong)
            .refreshable { await workspace.readDrafts() }
            .safeAreaBar(edge: .bottom) { if canPublish, !isLong { bottom } }
            // An answer belongs to the two versions that the person saw.
            .onChange(of: clashes) { old, new in answers = answers.filter { id, _ in new.first { $0.id == id } == old.first { $0.id == id } } }
            .task(id: waits || workspace.live == .building) { canAsk = waits || workspace.live == .building ? await Messages.canAsk() : false }
            .onAppear { workspace.watch() }
            .sheet(isPresented: $showsSettings) { SettingsView(workspace: workspace) }
    }

    private func page(_ isLong: Bool) -> some View {
        let wrong = obstacles
        let drafts = workspace.drafts.filter { one in !wrong.contains { $0.id == one.id } }
        let isEmpty = drafts.isEmpty && wrong.isEmpty && workspace.waiting == 0
        return ListPage(title: String(localized: "Changes"), isLarge: true) {
            Group {
                // The last answer is old while the app tries again.
                if isLong {
                } else if waits {
                    waiting
                } else if let outcome, outcome != .published {
                    result(outcome)
                } else {
                    sent
                }
            }.bare()
            if !clashes.isEmpty {
                Section("Choose a version") {
                    ForEach(clashes) { clash in
                        NavigationLink {
                            ClashPage(clash: clash, answer: $answers[clash.id])
                        } label: {
                            row(clash.title, label(clash.label, clash.title, nil)) {
                                switch answers[clash.id] {
                                case .mine: Text("Mine").foregroundStyle(Color.inkSubtle)
                                case .theirs: Text("Theirs").foregroundStyle(Color.inkSubtle)
                                case nil: Image(systemName: "exclamationmark.circle.fill").foregroundStyle(Color.danger).accessibilityLabel("No version yet")
                                }
                            }
                        }
                    }
                }
            }
            if !wrong.isEmpty { Section("Correct this first") { ForEach(wrong) { obstacle($0) } } }
            if !drafts.isEmpty {
                Section {
                    ForEach(drafts) { draft in
                        NavigationLink {
                            DraftPage(workspace: workspace, draft: draft)
                        } label: {
                            row(draft.review.title, label(draft.label, draft.review.title, draft.state)) {}
                        }
                        .discards(draft, in: workspace)
                    }
                }
            }
            if !workspace.kept.isEmpty {
                Section {
                    NavigationLink {
                        KeptPage(workspace: workspace)
                    } label: {
                        LabeledContent("Your versions from conflicts") { Text(verbatim: "\(workspace.kept.count)") }
                    }
                }
            }
        }
        .overlay {
            if isEmpty, outcome == nil, !isOnItsWay, workspace.kept.isEmpty {
                ContentUnavailableView(
                    "Everything is published", systemImage: "checkmark.circle",
                    description: Text("Change something under Content. It appears here before it goes on the website."))
            }
        }
    }

    private func label(_ label: String, _ title: String, _ state: String?) -> String {
        [label == title ? nil : label, state].compactMap { $0 }.joined(separator: " · ")
    }

    private func row(_ title: String, _ words: String, @ViewBuilder _ end: () -> some View) -> some View {
        HStack(spacing: 8) {
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: title).lineLimit(2).truncationMode(.middle)
                if !words.isEmpty { Text(verbatim: words).font(.subheadline).foregroundStyle(Color.inkSubtle) }
            }
            Spacer(minLength: 0)
            end()
        }
    }

    /// What is wrong, and the way to the row that it is in.
    @ViewBuilder private func obstacle(_ one: Obstacle) -> some View {
        let text = VStack(alignment: .leading, spacing: 2) {
            Text(verbatim: one.title)
            Text(verbatim: one.text).font(.subheadline).foregroundStyle(Color.danger)
        }
        Group {
            if let part = one.part {
                NavigationLink {
                    if one.draft?.kind == .order {
                        EntriesView(workspace: workspace, part: part)
                    } else {
                        EditorView(workspace: workspace, part: part, id: one.entry, place: one.place)
                    }
                } label: {
                    text
                }
            } else {
                // Something in the library, or an entry that is gone, has no form.
                text
            }
        }.discards(one.draft, in: workspace)
    }

    // MARK: The button

    private var canPublish: Bool { !workspace.drafts.isEmpty || workspace.waiting > 0 }
    private var needsAnswer: Bool { clashes.contains { answers[$0.id] == nil } }

    private var bottom: some View {
        let count = workspace.drafts.count
        return VStack(spacing: 8) {
            if !obstacles.isEmpty {
                Text("\(obstacles.count) entries need a correction first").font(.subheadline).foregroundStyle(Color.inkSubtle)
            } else if needsAnswer {
                Text("Choose a version for each entry first").font(.subheadline).foregroundStyle(Color.inkSubtle)
            }
            Button {
                publish()
            } label: {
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
            .mainButton()
            .disabled(workspace.isBusy && !workspace.isPublishing || !obstacles.isEmpty || needsAnswer).allowsHitTesting(!workspace.isPublishing)
        }
        .padding(.horizontal, 20).padding(.bottom, 8)
        // It stays over the page, so it must leave room for it.
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    }

    /// The way out when the website does not take a change.
    @ViewBuilder private var takesBack: some View {
        if workspace.waiting > 0 {
            Button("Make it a draft again") { Task { await workspace.takeBack() } }.buttonStyle(.bordered).disabled(workspace.isLocked)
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
            }.buttonStyle(.bordered)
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
                text: Text(
                    "Published, but the website does not show it yet. Its update can have failed. Publish it again. If that does not help, ask the person who looks after the website."
                )
            ) { if workspace.canPublishAgain { PublishAgainButton(workspace: workspace).buttonStyle(.bordered) } }
        case .shown where outcome == .published:
            Notice(kind: .success, text: Text("Your change is on the website now.")) {
                if let link = app?.link() { Link("Open the website", destination: link).buttonStyle(.bordered) }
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
                if workspace.page == nil { Button("Add the address of the website") { showsSettings = true }.buttonStyle(.bordered) }
            }
        case .waits: EmptyView()
        case .refused(_, .signedOut): SignedOutNotice(workspace: workspace)
        case .refused(let detail, .readOnly):
            Notice(
                kind: .error,
                text: Text(
                    "This phone cannot change the project. Your change is safe here. Ask the person who looks after the website for write access."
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
                ForEach(documents, id: \.self) { Text(verbatim: $0).font(.subheadline).foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true) }
                takesBack
            }
        case .failed(let detail): Notice(kind: .error, text: Text("The change is not published. It is safe on this phone."), detail: detail) { takesBack }
        }
    }
}

/// Lets the host build the website again, without a change of the content.
struct PublishAgainButton: View {
    let workspace: Workspace

    var body: some View {
        Button {
            Task { await workspace.publishAgain() }
        } label: {
            if workspace.isPublishing { Working("Publishing…", tint: .ink) } else { Text("Publish again") }
        }
        .disabled(workspace.isLocked && !workspace.isPublishing).allowsHitTesting(!workspace.isPublishing)
    }
}
