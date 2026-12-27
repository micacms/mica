import MicaContent
import PhotosUI
import SwiftUI

/// A photo that starts a new entry.
struct NewPhoto {
    let id = UUID()
    /// The camera took it a moment ago.
    let isNew: Bool
    let load: () async throws -> Data
}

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
        case .entries(let part):
            shell.tab = .content
            shell.part = part
        case .library: shell.tab = .images
        case .problem(let text): problem = text
        case nil: break
        }
    }
}

/// The parts of the website, as the model names them.
struct WebsiteView: View {
    let workspace: Workspace
    @State private var showsSettings = false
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
            section("Content", "files", workspace.parts.filter(\.collection))
            section("Settings", "sliders-horizontal", workspace.parts.filter { !$0.collection })
            if let link = app.link() { PageLink(url: link, title: "Open the website") }
        }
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
        .navigationDestination(for: Part.self) { part in
            if part.collection { EntriesView(workspace: workspace, part: part) } else { EditorView(workspace: workspace, part: part, id: nil) }
        }
        .navigationDestination(item: Binding(get: { shell?.part }, set: { shell?.part = $0 })) { EntriesView(workspace: workspace, part: $0) }
        .refreshable { _ = await workspace.update() }
        .sheet(isPresented: $showsSettings) { SettingsView(workspace: workspace) }
    }

    private func pill(_ summary: (kind: StatusPill.Kind, text: LocalizedStringKey)) -> some View {
        HStack(spacing: 6) {
            StatusPill(kind: summary.kind, text: summary.text)
            Chevron()
        }.frame(minHeight: 44).contentShape(.rect)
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
            if count > 0 {
                if part.collection { Count(number: count).accessibilityLabel("\(count) not published") } else { StatusPill(kind: .draft, text: "Changed") }
            }
            Chevron()
        }
        .multilineTextAlignment(.leading)
    }
}

/// The entries of a collection.
struct EntriesView: View {
    let workspace: Workspace
    let part: Part
    @State private var search = EntrySearch()
    @State private var adds: NewEntryView.Start?
    @State private var showsMap = false
    @State private var picks = false
    @State private var picked: PhotosPickerItem?
    @State private var shoots = false
    @State private var discards: Editor?
    /// On the map: what a tap chose, and where somebody moved to.
    @State private var chosen: [Entry] = []
    @State private var area: Nearby?
    @State private var original: Entry?
    @Environment(Shell.self) private var shell: Shell?
    @State private var failure: String?
    /// Why Mica cannot read the list.
    @State private var problem: String?
    @State private var leaves: Entry?
    /// What goes with each entry that somebody wants to delete. A second one can ask before the first one is gone.
    @State private var removals: [String: Removal] = [:]

    var body: some View {
        let list = workspace.lists[part.name]
        let all = list?.entries ?? []
        let shown = search.shown(all)
        Group { if showsMap { map(shown) } else { page(list, all, shown) } }
            .disabled(workspace.isBusy)
            // The list reads the files again when they change.
            .task(id: workspace.version) {
                do {
                    try await workspace.entries(of: part)
                    problem = nil
                } catch { problem = error.localizedDescription }
            }
            .toolbar {
                if showsMap || all.contains(where: { $0.place != nil }) {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button {
                            hideKeyboard()
                            chosen = []
                            area = nil
                            showsMap.toggle()
                        } label: {
                            Image(showsMap ? "list" : "map")
                        }.accessibilityLabel(showsMap ? "Show as a list" : "Show on a map")
                    }
                }
                if part.locked == nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        let name = part.single ?? part.label
                        // A photo saves work only when it knows more than how something looks.
                        let takesPhoto = part.photo != nil && (part.place != nil || part.date != nil)
                        if part.place == nil, !takesPhoto {
                            Button {
                                adds = .empty
                            } label: {
                                Image("plus")
                            }.accessibilityLabel("Add \(name)")
                        } else {
                            Menu {
                                if takesPhoto {
                                    if UIImagePickerController.isSourceTypeAvailable(.camera) {
                                        Button {
                                            shoots = true
                                        } label: {
                                            Label("New with the camera", systemImage: "camera")
                                        }
                                    }
                                    Button {
                                        picks = true
                                    } label: {
                                        Label("New from a photo", systemImage: "photo")
                                    }
                                }
                                if part.place != nil {
                                    Button {
                                        adds = .here
                                    } label: {
                                        Label("New at my location", systemImage: "location")
                                    }
                                }
                                Button {
                                    adds = .empty
                                } label: {
                                    Label("Start empty", systemImage: "plus")
                                }
                            } label: {
                                Image("plus")
                            }
                            .accessibilityLabel("Add \(name)")
                        }
                    }
                }
            }
            .sheet(item: $adds) { NewEntryView(workspace: workspace, part: part, start: $0) }
            // As it is in the library: another format could lose the place and the date.
            .photosPicker(isPresented: $picks, selection: $picked, matching: .images, preferredItemEncoding: .current)
            .onChange(of: picked) { _, photo in
                guard let photo else { return }
                picked = nil
                open(
                    NewPhoto(isNew: false) {
                        guard let data = try await photo.loadTransferable(type: Data.self) else {
                            throw EngineError(message: String(localized: "Mica cannot read this photo."))
                        }
                        return data
                    })
            }
            .fullScreenCover(isPresented: $shoots) {
                Camera { image in if let data = image.jpegData(compressionQuality: 0.95) { open(NewPhoto(isNew: true) { data }) } }.ignoresSafeArea()
            }
            .sheet(item: $original) { NewEntryView(workspace: workspace, part: part, start: .copy($0.id)) }
    }

    /// Shows the form as soon as the photo picker or the camera is away: iOS shows one of them at a time.
    private func open(_ photo: NewPhoto) {
        Task {
            let window = (UIApplication.shared.connectedScenes.first { $0.activationState == .foregroundActive } as? UIWindowScene)?.keyWindow
            for _ in 0..<40 where window?.rootViewController?.presentedViewController != nil { try? await Task.sleep(for: .milliseconds(50)) }
            adds = .photo(photo)
        }
    }

    private func map(_ shown: [Entry]) -> some View {
        VStack(spacing: 0) {
            EntrySearchBar(workspace: workspace, part: part, search: $search).padding(.horizontal, 16).padding(.vertical, 8)
            EntryMap(entries: shown, near: search.near, chosen: $chosen, area: $area)
                .overlay(alignment: .top) {
                    if let new = area {
                        Button {
                            search.near = new
                            area = nil
                        } label: {
                            Titled("search", "Search here")
                        }.buttonStyle(MicaButton()).padding(.top, 12)
                    } else if shown.allSatisfy({ $0.place == nil }) {
                        Notice(kind: .warning, text: Text("Nothing found")).padding(16)
                    }
                }
                .overlay(alignment: .bottom) {
                    if !chosen.isEmpty {
                        Card {
                            ScrollView {
                                LazyVStack(spacing: 0) {
                                    ForEach(chosen) { entry in
                                        if entry != chosen.first { Line() }
                                        open(entry, hasHandle: false)
                                    }
                                }
                            }
                            .scrollBounceBehavior(.basedOnSize).frame(maxHeight: 220).fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(16)
                    }
                }
        }
        .background(Color.ground)
        .navigationTitle(part.label).navigationBarTitleDisplayMode(.inline)
    }

    private func page(_ list: EntryList?, _ all: [Entry], _ shown: [Entry]) -> some View {
        Page(title: part.label, isLarge: true) {
            if let help = part.help { Help(verbatim: help) }
        } content: {
            if let broken = list?.unreadable, !broken.isEmpty { Notice(kind: .error, text: Text("Mica cannot read: \(broken.joined(separator: ", "))")) }
            if let text = problem ?? failure { Notice(kind: .error, text: Text(verbatim: text)) }
            unfinished
            EntrySearchBar(workspace: workspace, part: part, search: $search)
            if list == nil {
                if problem == nil { Waiting() }
            } else if shown.isEmpty {
                if !search.isOn { Nothing(title: "Nothing here yet") } else { Nothing(title: "Nothing found") }
            } else {
                Card {
                    // A part of the list has no order of its own.
                    DragRows(
                        items: shown, name: \.title, canMove: canMove(shown), canDelete: { _ in part.locked == nil }, asks: asks,
                        delete: { entry, _ in
                            if let removal = removals[entry.id] { await remove(entry, removal, withFiles: false) }
                        }, copy: part.locked == nil ? { entry, _ in original = entry } : nil
                    ) {
                        move(shown.map(\.id), $0, $1)
                    } content: { entry, _ in
                        open(entry, hasHandle: canMove(shown))
                            .asksRemoval(
                                Binding(get: { leaves?.id == entry.id ? removals[entry.id] : nil }, set: { if $0 == nil { leaves = nil } }), of: entry.title
                            ) { removal, withFiles in
                                Task { await remove(entry, removal, withFiles: withFiles) }
                            }
                    }
                }
            }
        }
        .refreshable { _ = await workspace.update() }
    }

    /// New entries without a title, which are not in the list yet.
    @ViewBuilder private var unfinished: some View {
        let all = workspace.unfinished.filter { $0.part == part }.map(Unfinished.init)
        if !all.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text("Not finished yet").text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader)
                Card {
                    DragRows(
                        items: all, name: { _ in String(localized: "Without a title") }, canMove: false, canDelete: { _ in true },
                        asks: {
                            discards = $0.editor
                            return true
                        }
                    ) { _, _ in
                    } content: { one, _ in
                        Button {
                            adds = .unfinished(one.editor)
                        } label: {
                            HStack(spacing: 12) {
                                RowLabel(workspace: workspace, title: String(localized: "Without a title"), summary: one.day, thumbnail: one.editor.picture)
                                Spacer(minLength: 0)
                                Chevron()
                            }
                        }
                        .buttonStyle(RowButton())
                        .confirmationDialog(
                            "Discard the new entry?", isPresented: Binding(get: { discards === one.editor }, set: { if !$0 { discards = nil } }),
                            titleVisibility: .visible
                        ) {
                            Button("Discard", role: .destructive) { Task { _ = await workspace.abandon(one.editor) } }
                        }
                    }
                }
            }
        }
    }

    private struct Unfinished: Identifiable {
        let editor: Editor
        var id: ObjectIdentifier { ObjectIdentifier(editor) }
        /// The date in the entry, in words.
        @MainActor var day: String {
            editor.part.date.flatMap(editor.node).flatMap(DateInput.words) ?? ""
        }
    }

    private func canMove(_ shown: [Entry]) -> Bool { part.sortable && !search.isOn && shown.count > 1 }

    /// Nothing to ask when nothing links to the entry and it has no files of its own: a draft can come back.
    private func asks(_ entry: Entry) async -> Bool {
        do {
            let found = try await workspace.removal(of: part, entry.id)
            removals[entry.id] = found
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
        NavigationLink {
            EditorView(workspace: workspace, part: part, id: entry.id)
        } label: {
            HStack(spacing: 12) {
                RowLabel(workspace: workspace, title: entry.title, summary: entry.summary, thumbnail: entry.thumbnail)
                Spacer(minLength: 0)
                if let way = search.way(to: entry) { Text(verbatim: way).text(.help).monospacedDigit().foregroundStyle(Color.inkSubtle).fixedSize() }
                if let draft = workspace.drafts.first(where: { $0.part == part && $0.entry == entry.id }) {
                    StatusPill(kind: .draft, text: draft.review.isNew ? "New" : "Changed")
                }
                if !hasHandle { Chevron() }
            }
        }
        .buttonStyle(RowButton())
    }

    private func move(_ ids: [String], _ from: Int, _ to: Int) {
        var ids = ids
        let id = ids.remove(at: from)
        let title = workspace.lists[part.name]?.entries.first { $0.id == id }?.title ?? id
        ids.insert(id, at: to)
        do {
            let back = try workspace.arrange(part, ids)
            let new = ids
            shell?.offer(String(localized: "“\(title)” moved"), while: { workspace.lists[part.name]?.entries.map(\.id) == new }, back)
        } catch { failure = error.localizedDescription }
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
        let file = workspace.file(path)
        let date = (try? FileManager.default.attributesOfItem(atPath: file.path))?[.modificationDate] as? Date
        let height = UIScreen.main.bounds.height
        ZStack {
            Color.ground
            if let image = image ?? Thumbnails.find(file, date, side) {
                Image(decorative: image, scale: 1).resizable().aspectRatio(contentMode: fills ? .fill : .fit)
            } else if isLoading {
                ProgressView()
            } else {
                Icon("image", 20).foregroundStyle(Color.inkSubtle)
            }
        }
        .onGeometryChange(for: Bool.self) { place in
            let frame = place.frame(in: .global)
            return frame.maxY > -200 && frame.minY < height + 200
        } action: {
            isNear = $0
        }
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
            if let known = Thumbnails.find(file, date, side) {
                image = known
                return
            }
            let side = side
            let small = await Task.detached { Photo.thumbnail(of: file, longestSide: side) }.value
            // Another image can be in this place by now.
            if !Task.isCancelled {
                image = small
                Thumbnails.keep(small, file, date, side)
            }
        }
    }
}

/// The small pictures of this run of the app, so that a row that comes back has its picture at once.
@MainActor private enum Thumbnails {
    private final class Box {
        let image: CGImage
        init(_ image: CGImage) { self.image = image }
    }
    private static let all = {
        let all = NSCache<NSString, Box>()
        all.totalCostLimit = 60_000_000
        return all
    }()

    private static func key(_ file: URL, _ date: Date?, _ side: Int) -> NSString {
        "\(side) \(date?.timeIntervalSinceReferenceDate ?? 0) \(file.path)" as NSString
    }
    static func find(_ file: URL, _ date: Date?, _ side: Int) -> CGImage? { date == nil ? nil : all.object(forKey: key(file, date, side))?.image }
    static func keep(_ image: CGImage?, _ file: URL, _ date: Date?, _ side: Int) {
        guard let image, date != nil else { return }
        all.setObject(Box(image), forKey: key(file, date, side), cost: image.bytesPerRow * image.height)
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
