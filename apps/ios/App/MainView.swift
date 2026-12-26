import MicaContent
import Network
import SwiftUI

struct MainView: View {
    let workspace: Workspace
    @Environment(\.scenePhase) private var phase

    var body: some View {
        TabView {
            NavigationStack { WebsiteView(workspace: workspace) }
                .tabItem { Image("files"); Text("Content") }
            NavigationStack { LibraryView(workspace: workspace) }
                .tabItem { Image("image"); Text("Images") }
            NavigationStack { PublishView(workspace: workspace) }
                .tabItem { Image("send"); Text("Publish") }
                .badge(workspace.drafts.count)
        }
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

    private var name: String { workspace.label ?? String(localized: "Your website") }

    var body: some View {
        Page(title: name) {
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 12) {
                    Image(decorative: "mica").resizable().frame(width: 32, height: 32)
                    Text(verbatim: name).text(.title).foregroundStyle(Color.ink).lineLimit(2).accessibilityAddTraits(.isHeader)
                    Spacer(minLength: 0)
                    Button { showsSettings = true } label: { Icon("settings", 20) }.buttonStyle(MicaButton(kind: .ghost)).accessibilityLabel("This phone")
                }
                NavigationLink { StatusView(workspace: workspace) } label: {
                    HStack(spacing: 6) { StatusPill(kind: workspace.summary.kind, text: workspace.summary.text); Chevron() }.frame(minHeight: 44).contentShape(.rect)
                }
                .buttonStyle(.plain).accessibilityHint("Status")
            }
            .padding(.leading, 16).padding(.trailing, 6).padding(.top, 8)
        } content: {
            section("Content", "files", workspace.parts.filter(\.collection))
            section("Settings", "sliders-horizontal", workspace.parts.filter { !$0.collection })
        }
        .toolbar(.hidden, for: .navigationBar)
        .navigationDestination(for: Part.self) { part in
            if part.collection { EntriesView(workspace: workspace, part: part) } else { EditorView(workspace: workspace, part: part, id: nil) }
        }
        .refreshable { _ = await workspace.update() }
        .sheet(isPresented: $showsSettings) { SettingsView(workspace: workspace) }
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
    @State private var arranges = false
    @State private var failure: String?
    @State private var swiped: String?
    @State private var leaves: Entry?
    @State private var removal: Removal?

    var body: some View {
        // The list reads the files again when they change.
        let _ = workspace.version
        let list = try? workspace.entries(of: part)
        let all = list?.entries ?? []
        let shown = all.filter { search.isEmpty || "\($0.title) \($0.summary)".localizedStandardContains(search) }
        Page(title: part.label) {
            PageHeader(title: part.label) {
                if let help = part.help { Help(verbatim: help) }
            } side: {
                if part.locked == nil {
                    NavigationLink { EditorView(workspace: workspace, part: part, id: "") } label: { Titled("plus", "Add") }
                        .buttonStyle(MicaButton(kind: .primary)).accessibilityLabel("Add \(part.single ?? part.label)")
                }
            }
        } content: {
            if let broken = list?.unreadable, !broken.isEmpty { Notice(kind: .error, text: Text("Mica cannot read: \(broken.joined(separator: ", "))")) }
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            if all.count > 7 || !search.isEmpty, !arranges { SearchInput(text: $search) }
            if part.sortable, all.count > 1, search.isEmpty {
                Button(arranges ? "Done" : "Arrange") { hideKeyboard(); withAnimation(.easeOut(duration: 0.15)) { arranges.toggle() } }
                    .buttonStyle(MicaButton()).frame(maxWidth: .infinity, alignment: .trailing)
            }
            if shown.isEmpty { if search.isEmpty { Nothing(title: "Nothing here yet") } else { Nothing(title: "Nothing found") } } else {
                Card {
                    if arranges {
                        DragRows(items: all, name: \.title) { move(all.map(\.id), $0, $1) } content: { entry, _ in
                            RowLabel(workspace: workspace, title: entry.title, summary: entry.summary, thumbnail: entry.thumbnail)
                                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading).padding(.leading, 16).padding(.vertical, 8)
                        }
                    } else {
                        ForEach(shown) { entry in
                            if entry != shown.first { Line() }
                            SwipeRow(id: entry.id, open: $swiped, isOff: part.locked != nil, asks: { asks(entry) }, delete: {
                                if let removal { await remove(entry, removal, withFiles: false) }
                            }) { open(entry) }
                        }
                    }
                }
            }
        }
        .refreshable { _ = await workspace.update() }
        .disabled(workspace.isBusy)
        .asksRemoval(Binding(get: { leaves == nil ? nil : removal }, set: { if $0 == nil { leaves = nil } }), of: leaves?.title ?? "") { removal, withFiles in
            if let leaves { Task { await remove(leaves, removal, withFiles: withFiles) } }
        }
    }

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
        do { try await workspace.remove(part, entry.id, removal, withFiles: withFiles) } catch { failure = error.localizedDescription }
    }

    private func open(_ entry: Entry) -> some View {
        NavigationLink { EditorView(workspace: workspace, part: part, id: entry.id) } label: {
            HStack(spacing: 12) {
                RowLabel(workspace: workspace, title: entry.title, summary: entry.summary, thumbnail: entry.thumbnail)
                Spacer(minLength: 0)
                if let draft = workspace.drafts.first(where: { $0.part == part && $0.entry == entry.id }) { StatusPill(kind: .draft, text: draft.review.isNew ? "New" : "Changed") }
                Chevron()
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
                Picture(file: workspace.file(thumbnail), side: 120).frame(width: 44, height: 44).clipShape(.rect(cornerRadius: 6))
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

/// A picture of the media library, read small.
struct Picture: View {
    let file: URL
    let side: Int
    var fills = true
    @State private var image: CGImage?

    var body: some View {
        ZStack {
            Color.ground
            if let image { Image(decorative: image, scale: 1).resizable().aspectRatio(contentMode: fills ? .fill : .fit) } else { Icon("image", 20).foregroundStyle(Color.inkSubtle) }
        }
        .task(id: file) {
            let file = file, side = side
            image = await Task.detached { Photo.thumbnail(of: file, longestSide: side) }.value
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
        @Bindable var app = app
        Page(title: "") {
            PageHeader(title: String(localized: "This phone")) {} side: { Button("Done") { dismiss() }.buttonStyle(MicaButton()) }
        } content: {
            Field(label: String(localized: "Your name"), help: String(localized: "The history of the website shows who changed something.")) {
                TextInput(text: $app.author, label: String(localized: "Your name"))
            }
            Field(label: String(localized: "Project on GitLab")) { CodeBox(text: app.project) }
            KeyView(line: app.publicLine)
            VStack(alignment: .leading, spacing: 6) {
                Button("Take the website off this phone") { asks = true }.buttonStyle(MicaButton(kind: .danger, isWide: true))
                if !workspace.drafts.isEmpty || workspace.waiting > 0 { Help("This also removes what is not published yet.") }
            }
        }
        .tint(Color.malachite)
        .confirmationDialog("Take the website off this phone?", isPresented: $asks, titleVisibility: .visible) {
            Button("Take it off", role: .destructive) { dismiss(); app.disconnect() }
        } message: { Text("The website itself stays as it is.") }
    }
}
