import MicaContent
import SwiftUI

/// A website, with the four places that people go to.
struct MainView: View {
    let workspace: Workspace
    @Bindable var shell: Shell
    /// An entry that a photo from the share menu started.
    @State private var started: Started?
    @State private var problem: String?
    @Environment(AppModel.self) private var app

    private struct Started: Identifiable {
        let editor: Editor
        var id: ObjectIdentifier { ObjectIdentifier(editor) }
    }

    var body: some View {
        TabView(selection: $shell.tab) {
            Tab("Content", systemImage: "doc.on.doc", value: .content) {
                NavigationStack(path: $shell.content) { WebsiteView(workspace: workspace).routes(workspace) }
            }
            Tab("Media", systemImage: "photo.on.rectangle", value: .media) {
                NavigationStack(path: $shell.media) { LibraryView(workspace: workspace).routes(workspace) }
            }
            Tab("Changes", systemImage: "paperplane", value: .changes) {
                NavigationStack(path: $shell.changes) { PublishView(workspace: workspace).routes(workspace) }
            }.badge(workspace.drafts.count)
            Tab(value: .search, role: .search) {
                NavigationStack(path: $shell.search) { SearchView(workspace: workspace).routes(workspace) }
            }
        }
        .tabBarMinimizeBehavior(.onScrollDown)
        .environment(shell)
        .onChange(of: app.asksForPublish, initial: true) { _, asks in
            if asks {
                (shell.tab, shell.changes) = (.changes, [])
                app.asksForPublish = false
            }
        }
        .onChange(of: app.arrival != nil, initial: true) { _, has in
            if has {
                show(app.arrival)
                app.arrival = nil
            }
        }
        .sheet(item: $started) { NewEntryView(workspace: workspace, part: $0.editor.part, start: .unfinished($0.editor)) }
        .alert("The photo did not come into Mica.", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
            Button("OK") {}
        } message: {
            Text(verbatim: problem ?? "")
        }
        // The phone stays on: iOS would end the connection soon after the screen.
        .onChange(of: workspace.isPublishing) { _, now in UIApplication.shared.isIdleTimerDisabled = now }
        .sensoryFeedback(trigger: workspace.live) { old, now in
            if old == .building, case .shown = now { .success } else { nil }
        }
        .sensoryFeedback(trigger: workspace.outcome) { _, now in
            switch now {
            case .published: .success
            case nil: nil
            default: .warning
            }
        }
    }

    private func show(_ arrival: AppModel.Arrival?) {
        switch arrival {
        case .entry(let editor):
            shell.tab = .content
            started = Started(editor: editor)
        case .entries(let part): shell.show(.part(part.name))
        case .library: (shell.tab, shell.media) = (.media, [])
        case .problem(let text): problem = text
        case nil: break
        }
    }
}

extension Part {
    /// The name of its icon in the asset catalog.
    var drawing: String { icon.map { "model-\($0)" } ?? (collection ? "files" : "sliders-horizontal") }
}

/// The parts of the website, as the model names them.
struct WebsiteView: View {
    let workspace: Workspace
    @Environment(Shell.self) private var shell: Shell?
    @Environment(AppModel.self) private var app
    @State private var preview: PreviewStart?

    var body: some View {
        let favourites = app.favourites
        let others = workspace.parts.filter { !favourites.contains($0) }
        ListPage(title: workspace.label ?? String(localized: "Your website"), isLarge: true) {
            if let age = workspace.age { Notice(kind: .warning, text: Text(verbatim: age.words)).bare() }
            if workspace.isSignedOut {
                SignedOutNotice(workspace: workspace).bare()
            } else if workspace.summary.kind == .error, let shell {
                Button {
                    shell.tab = .changes
                } label: {
                    Label("Needs your attention", systemImage: "exclamationmark.triangle.fill").foregroundStyle(Color.danger)
                }
            }
            if !favourites.isEmpty { list(of: favourites) }
            if let groups = workspace.groups {
                ForEach(Array(groups.enumerated()), id: \.offset) { _, group in
                    section(group.label.map { Text(verbatim: $0) } ?? Text("Other"), group.items.compactMap { name in others.first { $0.name == name } })
                }
            } else {
                section(Text("Content"), others.filter(\.collection))
                section(Text("Pages and details"), others.filter { !$0.collection })
            }
            Section {
                Button("Preview the website", systemImage: "eye") { preview = PreviewStart() }
                if let link = app.link() { Link(destination: link) { Label("Open the website", systemImage: "safari") }.accessibilityHint("Opens the browser") }
            } footer: {
                if app.website?.address == nil { Text("This is a demo. Change what you like: it all stays on this phone.") }
            }
        }
        .navigationSubtitle(Text(workspace.summary.text))
        .fullScreenCover(item: $preview) { PreviewScreen(workspace: workspace, start: $0) }
        .toolbar { ToolbarItem(placement: .topBarLeading) { WebsitesMenu() }.sharedBackgroundVisibility(.hidden) }
        .refreshable { _ = await workspace.update() }
    }

    private func list(of favourites: [Part]) -> some View {
        Section("Favourites") {
            ForEach(Array(favourites.enumerated()), id: \.element) { index, part in
                NavigationLink(value: Route.part(part.name)) {
                    HStack(spacing: 8) {
                        row(part)
                        if favourites.count > 1 {
                            ReorderHandle(
                                name: part.label, up: index > 0 ? { move(index, index - 1) } : nil,
                                down: index < favourites.count - 1 ? { move(index, index + 1) } : nil)
                        }
                    }
                }
                .navigationLinkIndicatorVisibility(favourites.count > 1 ? .hidden : .automatic)
                .swipeActions { remove(part, "Remove") }
                .contextMenu { remove(part, "Remove from favourites") }
            }
            .onMove { from, to in if let step = [Part].step(from, to) { move(step.from, step.to) } }
        }
    }

    private func remove(_ part: Part, _ title: LocalizedStringKey) -> some View {
        Button(title, systemImage: "star.slash") { withAnimation { app.setFavourites(app.favourites.filter { $0 != part }) } }.tint(.inkSubtle)
    }

    private func move(_ from: Int, _ to: Int) {
        var new = app.favourites
        new.insert(new.remove(at: from), at: to)
        app.setFavourites(new)
    }

    @ViewBuilder private func section(_ name: Text, _ parts: [Part]) -> some View {
        if !parts.isEmpty {
            Section {
                ForEach(parts) { part in
                    NavigationLink(value: Route.part(part.name)) { row(part) }
                        .swipeActions(edge: .leading) { add(part, "Favourite").tint(.malachite) }
                        .contextMenu { add(part, "Add to favourites") }
                }
            } header: {
                name
            }
        }
    }

    private func add(_ part: Part, _ title: LocalizedStringKey) -> some View {
        Button(title, systemImage: "star") { withAnimation { app.setFavourites(app.favourites + [part]) } }
    }

    private func row(_ part: Part) -> some View {
        let count = workspace.drafts.count { $0.part == part }
        return HStack(spacing: 8) {
            Label {
                Text(verbatim: part.label)
            } icon: {
                Icon(part.drawing, 22).foregroundStyle(Color.malachite)
            }
            Spacer(minLength: 0)
            if count > 0 {
                if part.collection {
                    DraftMark(text: Text(verbatim: "\(count)")).accessibilityLabel("\(count) not published")
                } else {
                    DraftMark(text: Text("Changed"))
                }
            }
        }
    }
}

/// A link to a page of the website, in the browser.
struct PageLink: View {
    let url: URL
    var title: LocalizedStringKey = "Open on the website"
    var body: some View { Link(destination: url) { Label(title, systemImage: "safari") }.accessibilityHint("Opens the browser") }
}
