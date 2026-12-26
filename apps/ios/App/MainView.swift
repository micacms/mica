import MicaContent
import Network
import SwiftUI

struct MainView: View {
    let workspace: Workspace
    @Environment(\.scenePhase) private var phase
    @State private var shell = Shell()

    var body: some View {
        TabView(selection: $shell.tab) {
            NavigationStack { WebsiteView(workspace: workspace) }
                .tabItem { Image("files"); Text("Content") }.tag(Shell.Tab.content)
            NavigationStack { LibraryView(workspace: workspace) }
                .tabItem { Image("image"); Text("Images") }.tag(Shell.Tab.images)
            NavigationStack { PublishView(workspace: workspace) }
                .tabItem { Image("send"); Text("Publish") }.tag(Shell.Tab.publish)
                .badge(workspace.drafts.count)
        }
        .environment(shell)
        .sensoryFeedback(trigger: workspace.outcome) { _, now in switch now { case .published: .success; case nil: nil; default: .warning } }
        .onChange(of: phase, initial: true) { _, now in
            if now == .active { Task { await refresh() } } else { workspace.saveAll() }
        }
        .task { for await path in NWPathMonitor() where path.status == .satisfied { await workspace.networkReturned() } }
    }

    private func refresh() async {
        await workspace.readDrafts()
        if workspace.waiting > 0 { await workspace.networkReturned() } else { _ = await workspace.update() }
    }
}

/// The parts of the website, as the model names them.
struct WebsiteView: View {
    let workspace: Workspace
    @State private var showsSettings = false
    @Environment(Shell.self) private var shell: Shell?

    private var name: String { workspace.label ?? String(localized: "Your website") }

    var body: some View {
        let summary = workspace.summary
        Page(title: name, isLarge: true) {
            Group {
                if summary.kind == .draft || summary.kind == .error, let shell { Button { shell.tab = .publish } label: { pill(summary) } }
                else { NavigationLink { StatusView(workspace: workspace) } label: { pill(summary) } }
            }
            .buttonStyle(.plain)
        } content: {
            section("Content", "files", workspace.parts.filter(\.collection))
            section("Settings", "sliders-horizontal", workspace.parts.filter { !$0.collection })
        }
        .toolbar {
            if #available(iOS 26, *) { ToolbarItem(placement: .topBarLeading) { logo }.sharedBackgroundVisibility(.hidden) } else { ToolbarItem(placement: .topBarLeading) { logo } }
            ToolbarItem(placement: .topBarTrailing) { Button { showsSettings = true } label: { Image("settings") }.accessibilityLabel("This phone") }
        }
        .navigationDestination(for: Part.self) { part in
            if part.collection { EntriesView(workspace: workspace, part: part) } else { EditorView(workspace: workspace, part: part, id: nil) }
        }
        .refreshable { _ = await workspace.update() }
        .sheet(isPresented: $showsSettings) { SettingsView(workspace: workspace) }
    }

    private var logo: some View { Image(decorative: "mica").resizable().frame(width: 32, height: 32) }

    private func pill(_ summary: (kind: StatusPill.Kind, text: LocalizedStringKey)) -> some View {
        HStack(spacing: 6) { StatusPill(kind: summary.kind, text: summary.text); Chevron() }.frame(minHeight: 44).contentShape(.rect)
    }

    @ViewBuilder private func section(_ title: LocalizedStringKey, _ icon: String, _ parts: [Part]) -> some View {
        if !parts.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text(title).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader)
                Card {
                    ForEach(parts) { part in
                        if part != parts.first { Line() }
                        NavigationLink(value: part) { row(part, icon) }.buttonStyle(RowButton())
                    }
                }
            }
        }
    }

    private func row(_ part: Part, _ icon: String) -> some View {
        let count = workspace.drafts.count { $0.part == part }
        return HStack(spacing: 12) {
            Icon(icon, 20).foregroundStyle(Color.inkMuted)
            VStack(alignment: .leading, spacing: 1) {
                Text(verbatim: part.label).text(.strong).foregroundStyle(Color.ink)
                if let help = part.help { Help(verbatim: help) }
            }
            Spacer(minLength: 0)
            if count > 0 { if part.collection { Count(number: count).accessibilityLabel("\(count) not published") } else { StatusPill(kind: .draft, text: "Changed") } }
            Chevron()
        }
        .multilineTextAlignment(.leading)
    }
}

/// The entries of a collection.
struct EntriesView: View {
    let workspace: Workspace
    let part: Part
    @State private var search = ""
    @State private var adds = false
    @Environment(Shell.self) private var shell: Shell?
    @State private var failure: String?
    @State private var leaves: Entry?
    @State private var removal: Removal?

    var body: some View {
        // The list reads the files again when they change.
        let _ = workspace.version
        let list = try? workspace.entries(of: part)
        let all = list?.entries ?? []
        let shown = all.filter { search.isEmpty || "\($0.title) \($0.summary)".localizedStandardContains(search) }
        Page(title: part.label, isLarge: true) {
            if let help = part.help { Help(verbatim: help) }
        } content: {
            if let broken = list?.unreadable, !broken.isEmpty { Notice(kind: .error, text: Text("Mica cannot read: \(broken.joined(separator: ", "))")) }
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            if all.count > 7 || !search.isEmpty { SearchInput(text: $search) }
            if shown.isEmpty { if search.isEmpty { Nothing(title: "Nothing here yet") } else { Nothing(title: "Nothing found") } } else {
                Card {
                    // A part of the list has no order of its own.
                    DragRows(items: shown, name: \.title, canMove: canMove(shown), canDelete: { _ in part.locked == nil }, asks: asks, delete: { entry, _ in
                        if let removal { await remove(entry, removal, withFiles: false) }
                    }) { move(shown.map(\.id), $0, $1) } content: { entry, _ in
                        open(entry, hasHandle: canMove(shown))
                            .asksRemoval(Binding(get: { leaves?.id == entry.id ? removal : nil }, set: { if $0 == nil { leaves = nil } }), of: entry.title) { removal, withFiles in
                                Task { await remove(entry, removal, withFiles: withFiles) }
                            }
                    }
                }
            }
        }
        .refreshable { _ = await workspace.update() }
        .disabled(workspace.isBusy)
        .toolbar {
            if part.locked == nil {
                ToolbarItem(placement: .topBarTrailing) { Button { adds = true } label: { Image("plus") }.accessibilityLabel("Add \(part.single ?? part.label)") }
            }
        }
        .sheet(isPresented: $adds) { NewEntryView(workspace: workspace, part: part) }
    }

    private func canMove(_ shown: [Entry]) -> Bool { part.sortable && search.isEmpty && shown.count > 1 }

    /// Nothing to ask when nothing links to the entry and it has no files of its own: a draft can come back.
    private func asks(_ entry: Entry) -> Bool {
        do {
            let found = try workspace.removal(of: part, entry.id)
            removal = found
            if found.referrers.isEmpty, found.files.isEmpty { return false }
            leaves = entry
        } catch { failure = error.localizedDescription }
        return true
    }

    private func remove(_ entry: Entry, _ removal: Removal, withFiles: Bool) async {
        do {
            let removed = try await workspace.remove(part, entry.id, removal, withFiles: withFiles)
            shell?.offer(String(localized: "“\(entry.title)” deleted")) { Task { try? await workspace.putBack(removed) } }
        } catch { failure = error.localizedDescription }
    }

    private func open(_ entry: Entry, hasHandle: Bool) -> some View {
        NavigationLink { EditorView(workspace: workspace, part: part, id: entry.id) } label: {
            HStack(spacing: 12) {
                RowLabel(workspace: workspace, title: entry.title, summary: entry.summary, thumbnail: entry.thumbnail)
                Spacer(minLength: 0)
                if let draft = workspace.drafts.first(where: { $0.part == part && $0.entry == entry.id }) { StatusPill(kind: .draft, text: draft.review.isNew ? "New" : "Changed") }
                if !hasHandle { Chevron() }
            }
        }
        .buttonStyle(RowButton())
    }

    private func move(_ ids: [String], _ from: Int, _ to: Int) {
        var ids = ids
        ids.insert(ids.remove(at: from), at: to)
        do { try workspace.arrange(part, ids) } catch { failure = error.localizedDescription }
    }
}

struct RowLabel: View {
    let workspace: Workspace
    let title: String, summary: String
    let thumbnail: String?

    var body: some View {
        HStack(spacing: 12) {
            if let thumbnail {
                Picture(workspace: workspace, path: thumbnail, side: 120).frame(width: 44, height: 44).clipShape(.rect(cornerRadius: 6))
                    .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Color.line) }
            }
            VStack(alignment: .leading, spacing: 1) {
                Text(verbatim: title).text(.body).foregroundStyle(Color.ink)
                if !summary.isEmpty { Text(verbatim: summary).text(.help).foregroundStyle(Color.inkSubtle).lineLimit(2) }
            }
        }
        .multilineTextAlignment(.leading)
    }
}

/// A picture of the media library, read small. One in Git LFS comes to this phone when a screen shows it.
struct Picture: View {
    let workspace: Workspace
    let path: String
    let side: Int
    var fills = true
    @State private var image: CGImage?
    @State private var isLoading = false

    /// On the screen, or almost: a long list does not get all its images at once.
    @State private var isNear = false

    private struct Need: Equatable { let file: URL, date: Date?, tries: Int, isNear: Bool }

    var body: some View {
        // Somebody else can put another image in the same place.
        let _ = workspace.version
        let file = workspace.file(path), date = (try? FileManager.default.attributesOfItem(atPath: file.path))?[.modificationDate] as? Date
        let height = UIScreen.main.bounds.height
        ZStack {
            Color.ground
            if let image { Image(decorative: image, scale: 1).resizable().aspectRatio(contentMode: fills ? .fill : .fit) }
            else if isLoading { ProgressView() }
            else { Icon("image", 20).foregroundStyle(Color.inkSubtle) }
        }
        .onGeometryChange(for: Bool.self) { place in
            let frame = place.frame(in: .global)
            return frame.maxY > -200 && frame.minY < height + 200
        } action: { isNear = $0 }
        .task(id: Need(file: file, date: date, tries: date == nil ? workspace.tries : 0, isNear: date != nil || isNear)) {
            isLoading = false
            if date == nil {
                image = nil
                guard isNear else { return }
                isLoading = true
                // Not for a row that only passes by.
                try? await Task.sleep(for: .milliseconds(150))
                guard !Task.isCancelled else { return }
                await workspace.load(path)
                guard !Task.isCancelled else { return }
                isLoading = false
            }
            let side = side, small = await Task.detached { Photo.thumbnail(of: file, longestSide: side) }.value
            // Another image can be in this place by now.
            if !Task.isCancelled { image = small }
        }
    }
}

/// The connection of this phone.
struct SettingsView: View {
    let workspace: Workspace
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss
    @State private var asks = false

    var body: some View {
        Sheet { page.toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } } }
    }

    private var page: some View {
        @Bindable var app = app
        return Page(title: String(localized: "This phone")) {
            Card {
                NavigationLink { StatusView(workspace: workspace) } label: {
                    HStack(spacing: 8) { Text("Status").text(.body).foregroundStyle(Color.ink); Spacer(minLength: 0); StatusPill(kind: workspace.summary.kind, text: workspace.summary.text); Chevron() }
                }
                .buttonStyle(RowButton())
            }
            Field(label: String(localized: "Your name"), help: String(localized: "The history of the website shows who changed something.")) {
                TextInput(text: $app.author, label: String(localized: "Your name"), isLine: true)
            }
            Field(label: String(localized: "Project on GitLab")) { CodeBox(text: app.project) }
            KeyView(line: app.publicLine)
            VStack(alignment: .leading, spacing: 6) {
                Button("Take the website off this phone") { asks = true }.buttonStyle(MicaButton(kind: .danger, isWide: true))
                    .confirmationDialog("Take the website off this phone?", isPresented: $asks, titleVisibility: .visible) {
                        Button("Take it off", role: .destructive) { dismiss(); Task { await app.disconnect() } }
                    } message: { Text("The website itself stays as it is.") }
                if !workspace.drafts.isEmpty || workspace.waiting > 0 { Help("This also removes what is not published yet.") }
            }
        }
    }
}
