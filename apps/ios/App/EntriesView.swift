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
    @Environment(Shell.self) private var shell: Shell?
    @State private var failure: String?
    /// Why Mica cannot read the list.
    @State private var problem: String?
    /// The entry that somebody wants to delete, and what goes with it.
    @State private var leaves: (entry: Entry, removal: Removal)?

    var body: some View {
        let list = workspace.lists[part.name]
        let all = list?.entries ?? []
        let shown = search.shown(all)
        Group { if showsMap { map(shown) } else { page(list, all, shown) } }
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
                        Button(showsMap ? "Show as a list" : "Show on a map", systemImage: showsMap ? "list.bullet" : "map") {
                            hideKeyboard()
                            chosen = []
                            area = nil
                            showsMap.toggle()
                        }
                    }
                }
                if part.locked == nil {
                    ToolbarSpacer(.fixed, placement: .topBarTrailing)
                    ToolbarItem(placement: .topBarTrailing) { add.disabled(workspace.isBusy) }
                }
            }
            .finds(in: part, of: workspace, $search)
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
    }

    @ViewBuilder private var add: some View {
        // A photo saves work only when it knows more than how something looks.
        let takesPhoto = part.photo != nil && (part.place != nil || part.date != nil)
        if part.place == nil, !takesPhoto {
            Button("Add \(part.single ?? part.label)", systemImage: "plus") { adds = .empty }
        } else {
            Menu("Add \(part.single ?? part.label)", systemImage: "plus") {
                if takesPhoto {
                    if UIImagePickerController.isSourceTypeAvailable(.camera) { Button("New with the camera", systemImage: "camera") { shoots = true } }
                    Button("New from a photo", systemImage: "photo") { picks = true }
                }
                if part.place != nil { Button("New at my location", systemImage: "location") { adds = .here } }
                Button("Start empty", systemImage: "plus") { adds = .empty }
            }
        }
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
        EntryMap(entries: shown, near: search.near, chosen: $chosen, area: $area)
            .ignoresSafeArea(edges: .bottom)
            .overlay(alignment: .top) {
                if let new = area {
                    Button("Search here", systemImage: "magnifyingglass") {
                        search.near = new
                        area = nil
                    }.buttonStyle(.glass).padding(.top, 12)
                } else if shown.allSatisfy({ $0.place == nil }) {
                    Text("Nothing found").font(.subheadline).padding(.horizontal, 16).padding(.vertical, 10).glassEffect().padding(.top, 12)
                }
            }
            .overlay(alignment: .bottom) {
                if !chosen.isEmpty {
                    let states = states
                    ScrollView {
                        LazyVStack(alignment: .leading, spacing: 0) {
                            ForEach(chosen) { entry in
                                if entry != chosen.first { Divider().padding(.leading, 16) }
                                NavigationLink(value: Route.entry(part.name, entry.id)) {
                                    label(entry, states).frame(minHeight: 44).padding(.horizontal, 16).padding(.vertical, 8).contentShape(.rect)
                                }.buttonStyle(.plain)
                            }
                        }.padding(.vertical, 4)
                    }
                    .scrollBounceBehavior(.basedOnSize).frame(maxHeight: 220).fixedSize(horizontal: false, vertical: true)
                    .glassEffect(.regular, in: .rect(cornerRadius: 26)).padding(16)
                }
            }
            .messages()
            .navigationTitle(part.label).navigationBarTitleDisplayMode(.inline)
    }

    private func page(_ list: EntryList?, _ all: [Entry], _ shown: [Entry]) -> some View {
        let states = states
        // A part of the list has no order of its own.
        let canMove = part.sortable && part.locked == nil && !search.isOn && shown.count > 1 && !workspace.isBusy
        return ListPage(title: part.label, isLarge: true) {
            if let broken = list?.unreadable, !broken.isEmpty {
                Notice(kind: .error, text: Text("Mica cannot read: \(broken.joined(separator: ", "))")).bare()
            }
            if let text = problem ?? failure { Notice(kind: .error, text: Text(verbatim: text)).bare() }
            unfinished
            if canMove {
                Section {
                    ForEach(shown) { entry in row(entry, states, shown) }
                        .onMove { from, to in if let step = [Entry].step(from, to) { move(shown.map(\.id), step.from, step.to) } }
                } footer: {
                    help
                }
            } else {
                Chapters(shown, isWhole: !search.isOn) {
                    row($0, states, nil)
                } footer: {
                    help
                }
            }
        }
        .overlay {
            if list == nil {
                if problem == nil { Waiting() }
            } else if shown.isEmpty {
                if !search.text.isEmpty {
                    ContentUnavailableView.search(text: search.text)
                } else if search.isOn {
                    ContentUnavailableView("Nothing found", systemImage: "line.3.horizontal.decrease")
                } else if !workspace.unfinished.contains(where: { $0.part == part }) {
                    ContentUnavailableView {
                        Label("Nothing here yet", systemImage: "tray")
                    } actions: {
                        if part.locked == nil { Button("Add \(part.single ?? part.label)") { adds = .empty } }
                    }
                }
            }
        }
        .refreshable { _ = await workspace.update() }
    }

    @ViewBuilder private var help: some View { if let help = part.help, !search.isOn { Text(verbatim: help) } }

    /// The entries that are not published yet: true for a new one.
    private var states: [String: Bool] {
        Dictionary(workspace.drafts.lazy.filter { $0.part == part }.compactMap { draft in draft.entry.map { ($0, draft.review.isNew) } }) { $1 }
    }

    /// New entries without a title, which are not in the list yet.
    @ViewBuilder private var unfinished: some View {
        let all = workspace.unfinished.filter { $0.part == part }.map(Unfinished.init)
        if !all.isEmpty {
            Section("Not finished yet") {
                ForEach(all) { one in
                    Button {
                        adds = .unfinished(one.editor)
                    } label: {
                        RowLabel(workspace: workspace, title: String(localized: "Without a title"), summary: one.day, thumbnail: one.editor.picture)
                    }
                    .swipeActions { Button("Delete", systemImage: "trash") { discards = one.editor }.tint(.danger) }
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

    private struct Unfinished: Identifiable {
        let editor: Editor
        var id: ObjectIdentifier { ObjectIdentifier(editor) }
        /// The date in the entry, in words.
        @MainActor var day: String {
            editor.part.date.flatMap(editor.node).flatMap(DateInput.words) ?? ""
        }
    }

    /// `movable`: the whole list, when people can arrange it.
    private func row(_ entry: Entry, _ states: [String: Bool], _ movable: [Entry]?) -> some View {
        NavigationLink(value: Route.entry(part.name, entry.id)) {
            HStack(spacing: 8) {
                label(entry, states)
                if let movable {
                    ReorderHandle(
                        name: entry.title, up: entry.id == movable.first?.id ? nil : { step(entry, -1, movable) },
                        down: entry.id == movable.last?.id ? nil : { step(entry, 1, movable) })
                }
            }
        }
        .navigationLinkIndicatorVisibility(movable == nil ? .automatic : .hidden)
        .swipeActions { if part.locked == nil { delete(entry).tint(.danger) } }
        .contextMenu {
            if part.locked == nil {
                Button("Duplicate", systemImage: "plus.square.on.square") { adds = .copy(entry.id) }.disabled(workspace.isBusy)
                delete(entry, role: .destructive)
            }
        }
        .asksRemoval(Binding(get: { leaves?.entry.id == entry.id ? leaves?.removal : nil }, set: { if $0 == nil { leaves = nil } }), of: entry.title) {
            removal, withFiles in Task { await remove(entry, removal, withFiles: withFiles) }
        }
    }

    private func label(_ entry: Entry, _ states: [String: Bool]) -> some View {
        Beside {
            RowLabel(workspace: workspace, title: entry.title, summary: entry.summary, thumbnail: entry.thumbnail)
        } second: {
            if let way = search.way(to: entry) { Text(verbatim: way).font(.subheadline).monospacedDigit().foregroundStyle(Color.inkSubtle).fixedSize() }
            if let isNew = states[entry.id] { DraftMark(text: isNew ? Text("New") : Text("Changed")) }
        }
    }

    /// The list animates a button with the role of a deletion before it knows whether the row goes.
    private func delete(_ entry: Entry, role: ButtonRole? = nil) -> some View {
        Button("Delete", systemImage: "trash", role: role) {
            Task {
                do {
                    let found = try await workspace.removal(of: part, entry.id)
                    // Nothing to ask when nothing links to the entry and it has no files of its own: a draft can come back.
                    if found.referrers.isEmpty, found.files.isEmpty { await remove(entry, found, withFiles: false) } else { leaves = (entry, found) }
                } catch { failure = error.localizedDescription }
            }
        }.disabled(workspace.isBusy)
    }

    private func remove(_ entry: Entry, _ removal: Removal, withFiles: Bool) async {
        do {
            let removed = try await workspace.remove(part, entry.id, removal, withFiles: withFiles)
            shell?.offer(String(localized: "“\(entry.title)” deleted")) { Task { try? await workspace.putBack(removed) } }
        } catch { failure = error.localizedDescription }
    }

    private func step(_ entry: Entry, _ way: Int, _ all: [Entry]) {
        if let from = all.firstIndex(where: { $0.id == entry.id }) { move(all.map(\.id), from, from + way) }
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
    let title: AttributedString, summary: AttributedString
    let thumbnail: String?
    @Environment(\.dynamicTypeSize) private var size
    @ScaledMetric(relativeTo: .body) private var side = 44.0

    init(workspace: Workspace, title: AttributedString, summary: AttributedString, thumbnail: String?) {
        (self.workspace, self.title, self.summary, self.thumbnail) = (workspace, title, summary, thumbnail)
    }
    init(workspace: Workspace, title: String, summary: String, thumbnail: String?) {
        self.init(workspace: workspace, title: AttributedString(title), summary: AttributedString(summary), thumbnail: thumbnail)
    }

    var body: some View {
        HStack(spacing: 12) {
            if let thumbnail {
                Picture(workspace: workspace, path: thumbnail, side: 120).frame(width: min(side, 72), height: min(side, 72)).clipShape(.rect(cornerRadius: 8))
            }
            VStack(alignment: .leading, spacing: 2) {
                Text(title).foregroundStyle(Color.ink)
                if !summary.characters.isEmpty {
                    Text(summary).font(.subheadline).foregroundStyle(Color.inkSubtle).lineLimit(size.isAccessibilitySize ? 4 : 2)
                }
            }
        }
        .multilineTextAlignment(.leading)
    }
}
