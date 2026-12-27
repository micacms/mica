import MicaContent
import SwiftUI

struct MainView: View {
    let workspace: Workspace
    @State private var shell = Shell()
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
            NavigationStack { WebsiteView(workspace: workspace) }
                .tabItem {
                    Image("files")
                    Text("Content")
                }.tag(Shell.Tab.content)
            ForEach(app.tabs) { part in
                NavigationStack { PartView(workspace: workspace, part: part) }
                    .tabItem {
                        Image(part.drawing)
                        Text(verbatim: part.shortLabel).accessibilityLabel(Text(verbatim: part.label))
                    }.tag(Shell.Tab.part(part.name))
            }
            NavigationStack { LibraryView(workspace: workspace) }
                .tabItem {
                    Image("image")
                    Text("Media")
                }.tag(Shell.Tab.images)
            NavigationStack { PublishView(workspace: workspace) }
                .tabItem {
                    Image("send")
                    Text("Publish")
                }.tag(Shell.Tab.publish)
                .badge(workspace.drafts.count)
        }
        .environment(shell)
        .onChange(of: app.tabs) { _, tabs in if case .part(let name) = shell.tab, !tabs.contains(where: { $0.name == name }) { shell.tab = .content } }
        .onChange(of: app.asksForPublish, initial: true) { _, asks in
            if asks {
                shell.tab = .publish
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
}

extension MainView {
    fileprivate func show(_ arrival: AppModel.Arrival?) {
        switch arrival {
        case .entry(let editor):
            shell.tab = .content
            started = Started(editor: editor)
        case .entries(let part) where app.tabs.contains(part): shell.tab = .part(part.name)
        case .entries(let part):
            shell.tab = .content
            shell.part = part
        case .library: shell.tab = .images
        case .problem(let text): problem = text
        case nil: break
        }
    }
}

extension Part {
    /// The name of its icon in the asset catalog.
    var drawing: String { icon.map { "model-\($0)" } ?? (collection ? "files" : "sliders-horizontal") }
    /// For the tab bar: "Talks" of "Talks and workshops".
    var shortLabel: String { label.count > 12 ? String(label.prefix { !$0.isWhitespace }) : label }
}

/// A collection as a list, or a singleton as a form.
private struct PartView: View {
    let workspace: Workspace
    let part: Part
    var body: some View {
        if part.collection { EntriesView(workspace: workspace, part: part) } else { EditorView(workspace: workspace, part: part, id: nil) }
    }
}

/// The parts of the website, as the model names them.
struct WebsiteView: View {
    let workspace: Workspace
    @State private var showsSettings = false
    @State private var words = ""
    /// What the search has for the last words; nil without a search.
    @State private var found: (words: String, result: Found)?
    @State private var failure: String?
    @Environment(Shell.self) private var shell: Shell?
    @Environment(AppModel.self) private var app

    private var name: String { workspace.label ?? String(localized: "Your website") }

    var body: some View {
        let summary = workspace.summary
        Page(title: name, isLarge: true) {
            Group {
                if summary.kind == .draft || summary.kind == .error, let shell {
                    Button {
                        shell.tab = .publish
                    } label: {
                        pill(summary)
                    }
                } else {
                    NavigationLink {
                        StatusView(workspace: workspace)
                    } label: {
                        pill(summary)
                    }
                }
            }
            .buttonStyle(.plain)
            if app.website?.address == nil { Help("This is a demo. Change what you like: it all stays on this phone.") }
        } content: {
            if let age = workspace.age { Notice(kind: .warning, text: Text(verbatim: age.words)) }
            // It reads the content before the first letter.
            SearchInput(text: $words, prompt: "Search the website") { Task { _ = try? await workspace.search("") } }
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            if isSearching {
                if let found { FoundView(workspace: workspace, found: found.result, words: found.words).id(found.words) } else if failure == nil { Waiting() }
            } else {
                parts
            }
        }
        .task(id: Need(words: words, version: workspace.version)) { await search() }
        .toolbar {
            if #available(iOS 26, *) {
                ToolbarItem(placement: .topBarLeading) { WebsitesButton() }.sharedBackgroundVisibility(.hidden)
            } else {
                ToolbarItem(placement: .topBarLeading) { WebsitesButton() }
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    showsSettings = true
                } label: {
                    Image("settings")
                }.accessibilityLabel("Settings of the website")
            }
        }
        .navigationDestination(for: Part.self) { PartView(workspace: workspace, part: $0) }
        .navigationDestination(for: FoundView.Target.self) {
            switch $0 {
            case .document(let part, let id): EditorView(workspace: workspace, part: part, id: id)
            case .file(let file): ImageView(workspace: workspace, image: file)
            }
        }
        .navigationDestination(item: Binding(get: { shell?.part }, set: { shell?.part = $0 })) { EntriesView(workspace: workspace, part: $0) }
        .refreshable { _ = await workspace.update() }
        .sheet(isPresented: $showsSettings) { SettingsView(workspace: workspace) }
    }

    private var isSearching: Bool { !words.allSatisfy(\.isWhitespace) }
    private struct Need: Equatable { let words: String, version: Int }

    private func search() async {
        failure = nil
        guard isSearching else {
            found = nil
            return
        }
        // Not for each letter of a quick hand
        try? await Task.sleep(for: .milliseconds(found == nil ? 0 : 80))
        guard !Task.isCancelled else { return }
        do {
            let result = try await workspace.search(words)
            if !Task.isCancelled { found = (words, result) }
        } catch { if !Task.isCancelled { (found, failure) = (nil, error.localizedDescription) } }
    }

    /// The parts of the website, as long as nobody searches.
    @ViewBuilder private var parts: some View {
        let favourites = app.favourites
        let others = workspace.parts.filter { !favourites.contains($0) }
        if !favourites.isEmpty { list(of: favourites) }
        section("Content", others.filter(\.collection))
        section("Settings", others.filter { !$0.collection })
        // In a short list, nothing needs to be first.
        if favourites.isEmpty, others.count > 3 { Help("Hold a part to add it to your favourites.") }
        if let link = app.link() { PageLink(url: link, title: "Open the website") }
    }

    private func pill(_ summary: (kind: StatusPill.Kind, text: LocalizedStringKey)) -> some View {
        HStack(spacing: 6) {
            StatusPill(kind: summary.kind, text: summary.text)
            Chevron()
        }.frame(minHeight: 44).contentShape(.rect)
    }

    private func title(_ text: LocalizedStringKey) -> some View {
        Text(text).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader)
    }

    private func list(of favourites: [Part]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            title("Favourites")
            Card {
                DragRows(
                    items: favourites, name: \.label, canDelete: { _ in true }, words: .favourite,
                    delete: { part, _ in app.setFavourites(app.favourites.filter { $0 != part }) }
                ) { from, to in
                    var new = favourites
                    new.insert(new.remove(at: from), at: to)
                    app.setFavourites(new)
                } content: { part, _ in
                    let row = row(part, hasHandle: favourites.count > 1)
                    // One with a tab opens there, so that it is not open at two places.
                    if let shell, app.tabs.contains(part) {
                        Button {
                            shell.tab = .part(part.name)
                        } label: {
                            row
                        }.buttonStyle(RowButton())
                    } else {
                        NavigationLink(value: part) { row }.buttonStyle(RowButton())
                    }
                }
            }
            Help("The first two are also in the menu at the bottom.")
        }
    }

    @ViewBuilder private func section(_ name: LocalizedStringKey, _ parts: [Part]) -> some View {
        if !parts.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                title(name)
                Card {
                    ForEach(parts) { part in
                        if part != parts.first { Line() }
                        NavigationLink(value: part) { row(part) }.buttonStyle(RowButton())
                            .contextMenu {
                                Button {
                                    withAnimation { app.setFavourites(app.favourites + [part]) }
                                } label: {
                                    Label("Add to favourites", systemImage: "star")
                                }
                            }
                    }
                }
            }
        }
    }

    private func row(_ part: Part, hasHandle: Bool = false) -> some View {
        let count = workspace.drafts.count { $0.part == part }
        return HStack(spacing: 12) {
            Icon(part.drawing, 20).foregroundStyle(Color.inkMuted)
            Beside {
                VStack(alignment: .leading, spacing: 1) {
                    Text(verbatim: part.label).text(.strong).foregroundStyle(Color.ink)
                    if let help = part.help { Help(verbatim: help) }
                }
            } second: {
                if count > 0, !part.collection { StatusPill(kind: .draft, text: "Changed") }
            }
            if count > 0, part.collection { Count(number: count).accessibilityLabel("\(count) not published") }
            if !hasHandle { Chevron() }
        }
        .multilineTextAlignment(.leading)
    }
}

/// A link to a page of the website, in the browser.
struct PageLink: View {
    let url: URL
    var title: LocalizedStringKey = "Open on the website"
    var body: some View {
        Link(destination: url) { Titled("external-link", title) }.buttonStyle(MicaButton(kind: .ghost)).accessibilityHint("Opens the browser")
    }
}
