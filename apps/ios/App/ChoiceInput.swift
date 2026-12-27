import MicaContent
import SwiftUI

/// The chosen values in the frame of an input. A tap opens the list.
struct ChipsFrame: View {
    let texts: [String]
    let empty: LocalizedStringKey
    var isWrong = false
    var body: some View {
        HStack(spacing: 8) {
            if texts.isEmpty { Text(empty).text(.body).foregroundStyle(Color.inkSubtle) } else { Flow { ForEach(texts, id: \.self) { Chip(text: $0) } } }
            Spacer(minLength: 0)
            Chevron()
        }
        .inputFrame(isWrong: isWrong)
    }
}

/// One choice as a menu, and several as a list with ticks. A relation shows the titles of its entries.
struct ChoiceInput: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    @State private var link: NewLink?
    @Environment(\.isNewEntry) private var isNewEntry

    var body: some View {
        let options = editor.choices(node)
        let part = workspace.collection(of: node)
        let chosen = node.chosen ?? []
        let name = { (one: String) in options.first { $0.value == one }?.label ?? one }
        if node.multiple == true {
            NavigationLink {
                ChoicesScreen(workspace: workspace, editor: editor, node: node, label: label)
            } label: {
                ChipsFrame(texts: chosen.map(name), empty: node.required ? "Choose" : "None", isWrong: node.issue != nil)
            }.buttonStyle(.plain)
        } else if options.count > 20 {
            // Too many for a menu: a list with a search.
            NavigationLink {
                ChoicesScreen(workspace: workspace, editor: editor, node: node, label: label)
            } label: {
                value(chosen.first.map(name), "chevron-right")
            }.buttonStyle(.plain)
        } else {
            Menu {
                Picker(selection: Binding(get: { chosen.first }, set: { editor.set(node, $0) })) {
                    if !node.required { Text("None").tag(String?.none) }
                    ForEach(options, id: \.value) { Text(verbatim: $0.label).tag(Optional($0.value)) }
                    // A value that the model does not offer stays until somebody changes it.
                    if let one = chosen.first, !options.contains(where: { $0.value == one }) { Text(verbatim: one).tag(Optional(one)) }
                } label: {
                    Text(verbatim: label)
                }
                .pickerStyle(.inline)
                if let part, part.locked == nil, !isNewEntry {
                    Button {
                        link = NewLink(title: "")
                    } label: {
                        Label {
                            Text(verbatim: part.newLabel())
                        } icon: {
                            Image(systemName: "plus")
                        }
                    }
                }
            } label: {
                value(chosen.first.map(name), "chevron-down")
            }
            .buttonStyle(.plain)
            .makesEntry($link, of: part, in: workspace) { editor.set(node, $0) }
        }
    }

    private func value(_ text: String?, _ icon: String) -> some View {
        HStack(spacing: 8) {
            if let text { Text(verbatim: text).text(.body) } else { Text(node.required ? "Choose" : "None").text(.body).foregroundStyle(Color.inkSubtle) }
            Spacer(minLength: 0)
            Icon(icon).foregroundStyle(Color.inkSubtle)
        }
        .multilineTextAlignment(.leading)
        .inputFrame(isWrong: node.issue != nil)
    }
}

struct ChoicesScreen: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    @Environment(\.dismiss) private var dismiss
    var body: some View { Page(title: label) { ChoicesList(workspace: workspace, editor: editor, node: node) { dismiss() } } }
}

/// The options of a field as a list. For a relation, it shows the entries as their own list does, with the same search and filters.
struct ChoicesList: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    /// Takes the value in place of the field, for a row that is not there yet.
    var take: ((String) -> Void)?
    /// After a tap in a field with one value: the tap is the answer.
    let chose: () -> Void
    @State private var chosen: [String] = []
    @State private var search = EntrySearch()
    /// What people probably choose, above a long list; nil while the app looks for it.
    @State private var first: Suggestion?
    private struct Suggestion {
        var title: Text?
        var entries: [Entry] = []
        var center: Place?
    }
    @Environment(Shell.self) private var shell: Shell?
    @Environment(\.isQuestion) private var isQuestion
    @Environment(\.isNewEntry) private var isNewEntry
    @State private var link: NewLink?

    private var part: Part? { workspace.collection(of: node) }

    var body: some View {
        let choices = editor.choices(node)
        let all = part.flatMap { workspace.lists[$0.name]?.entries } ?? choices.map { Entry(id: $0.value, title: $0.label) }
        let shown = search.shown(all, ranks: true)
        // A question can stay without an answer, so it needs no row for that.
        let hasNone = take == nil && node.multiple != true && !node.required && !search.isOn && !(chosen.isEmpty && isQuestion)
        let canMake = part?.locked == nil && part != nil && !isNewEntry
        VStack(alignment: .leading, spacing: 20) {
            if let part { EntrySearchBar(workspace: workspace, part: part, search: $search) } else if all.count > 7 { SearchInput(text: $search.text) }
            // The chosen ones of a long list, in their order: nobody has to look for them.
            if node.multiple == true, all.count > 7, !chosen.isEmpty, !search.isOn {
                let titles = Dictionary(all.map { ($0.id, $0) }) { first, _ in first }
                section(Text("Chosen")) {
                    DragRows(
                        items: chosen.map { titles[$0] ?? Entry(id: $0, title: $0) }, name: \.title, canMove: chosen.count > 1, canDelete: { _ in true },
                        delete: { entry, _ in choose(entry.id) }
                    ) { from, to in
                        let old = chosen
                        let title = titles[chosen[from]]?.title ?? chosen[from]
                        chosen.insert(chosen.remove(at: from), at: to)
                        editor.set(node, chosen)
                        let new = chosen
                        shell?.offer(String(localized: "“\(title)” moved"), while: { chosen == new }) {
                            chosen = old
                            editor.set(node, old)
                        }
                    } content: { entry, _ in
                        label(entry).padding(.horizontal, 16).padding(.vertical, 10).frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                    }
                }
            }
            let top = search.isOn || !isLong(all.count) ? [] : (first?.entries ?? []).filter { node.multiple != true || !chosen.contains($0.id) }
            if !top.isEmpty {
                section(first?.title) {
                    ForEach(top) { entry in
                        if entry != top.first { Line() }
                        TickRow(isChosen: chosen.contains(entry.id)) {
                            choose(entry.id)
                        } label: {
                            label(entry)
                        }
                    }
                }
            }
            // The long list waits a moment, so that no row moves under a finger.
            if isLong(all.count), first == nil {
                EmptyView()
            } else if shown.isEmpty {
                Nothing(title: search.isOn ? "Nothing found" : "Nothing here yet")
            } else {
                section(top.isEmpty ? nil : Text("All")) {
                    LazyVStack(spacing: 0) {
                        if hasNone {
                            TickRow(isChosen: chosen.isEmpty) {
                                choose(nil)
                            } label: {
                                Text("None").text(.body).foregroundStyle(Color.ink)
                            }
                            Line()
                        }
                        ForEach(shown) { entry in
                            if entry != shown.first { Line() }
                            TickRow(isChosen: chosen.contains(entry.id)) {
                                choose(entry.id)
                            } label: {
                                label(entry)
                            }
                        }
                    }
                }
            }
            // Under the hits: people see first that the entry is not there yet.
            let words = search.text.trimmingCharacters(in: .whitespaces)
            if let part, canMake, !words.isEmpty {
                Card {
                    Button {
                        make(words)
                    } label: {
                        HStack(spacing: 12) {
                            Icon("plus", 20).foregroundStyle(Color.malachite)
                            Text(verbatim: part.newLabel(words)).text(.body).foregroundStyle(Color.ink)
                            Spacer(minLength: 0)
                        }.multilineTextAlignment(.leading)
                    }.buttonStyle(RowButton())
                }
            }
        }
        .toolbar {
            if let part, canMake {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        make(search.text.trimmingCharacters(in: .whitespaces))
                    } label: {
                        Image("plus")
                    }.accessibilityLabel(Text(verbatim: part.newLabel()))
                }
            }
        }
        .task(id: workspace.version) { if let part { _ = try? await workspace.entries(of: part) } }
        .onAppear { chosen = node.chosen ?? [] }
        .makesEntry($link, of: part, in: workspace) { id in
            search = EntrySearch()
            choose(id)
        }
        .task { show(await suggestion()) }
        .task {
            // It comes at once or not at all.
            try? await Task.sleep(for: .milliseconds(part?.place == nil ? 400 : 800))
            show(Suggestion())
        }
    }

    private func make(_ title: String) {
        hideKeyboard()
        link = NewLink(title: title)
    }

    private func show(_ new: Suggestion) {
        guard first == nil, !Task.isCancelled else { return }
        first = new
        search.center = new.center
    }

    /// The entries around the last one that somebody chose here, around this entry, or around the person; else the values that other entries have most.
    private func suggestion() async -> Suggestion {
        var center: (place: Place, name: String?)?
        if let part, let all = try? await workspace.entries(of: part).entries, all.contains(where: { $0.place != nil }) {
            var title = Text("Nearby")
            center = editor.center(for: node)
            if let name = center?.name { title = Text("Near “\(name)”") }
            if center == nil, let here = await Whereabouts.shared.recent() { (center, title) = ((here, nil), Text("Near you")) }
            if let center = center?.place {
                // The entry at the place itself is known already.
                let near = Nearby(center: center, metres: EntrySearch.around, isHere: false).sorted(all).filter { $0.place != center }.prefix(8)
                if !near.isEmpty { return Suggestion(title: title, entries: Array(near), center: center) }
            }
        }
        let often = await editor.often(node)
        let entries = part.flatMap { workspace.lists[$0.name]?.entries } ?? editor.choices(node).map { Entry(id: $0.value, title: $0.label) }
        return Suggestion(title: Text("Often used"), entries: Array(often.compactMap { id in entries.first { $0.id == id } }.prefix(5)), center: center?.place)
    }

    /// Longer than a screen: only then it helps to have some values twice.
    private func isLong(_ count: Int) -> Bool { count > 10 }

    private func label(_ entry: Entry) -> some View {
        HStack(spacing: 12) {
            RowLabel(workspace: workspace, title: entry.title, summary: entry.summary, thumbnail: entry.thumbnail)
            if let way = search.way(to: entry) {
                Spacer(minLength: 0)
                Text(verbatim: way).text(.help).monospacedDigit().foregroundStyle(Color.inkSubtle).fixedSize()
            }
        }
    }

    private func section(_ title: Text?, @ViewBuilder _ rows: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let title { title.text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader) }
            Card(content: rows)
        }
    }

    private func choose(_ value: String?) {
        if let take, let value { return take(value) }
        guard node.multiple == true, let value else {
            chosen = value.map { [$0] } ?? []
            editor.set(node, value)
            return chose()
        }
        if chosen.contains(value) { chosen.removeAll { $0 == value } } else { chosen.append(value) }
        editor.set(node, chosen)
    }
}

struct TagsScreen: View {
    let editor: Editor
    let node: Node
    let label: String
    var body: some View { Page(title: label) { TagsList(editor: editor, node: node) } }
}

struct TagsList: View {
    let editor: Editor
    let node: Node
    @State private var tags: [String] = []
    @State private var new = ""
    @FocusState private var isActive: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            TextField(text: $new, prompt: Text("New tag").foregroundStyle(Color.inkSubtle)) { Text("New tag") }
                .text(.body).focused($isActive).submitLabel(.done).inputFrame(isActive: isActive).onSubmit {
                    add(new)
                    new = ""
                }
            if !tags.isEmpty {
                Card {
                    ForEach(tags, id: \.self) { tag in
                        if tag != tags.first { Line() }
                        HStack {
                            Text(verbatim: tag).text(.body).foregroundStyle(Color.ink)
                            Spacer(minLength: 0)
                            Button {
                                tags.removeAll { $0 == tag }
                                editor.set(node, tags)
                            } label: {
                                Icon("x", 20).foregroundStyle(Color.inkMuted).frame(width: 44, height: 44).contentShape(.rect)
                            }.accessibilityLabel("Remove")
                        }
                        .padding(.leading, 16).padding(.trailing, 4).padding(.vertical, 4)
                    }
                }
            }
            let more = (node.options ?? []).filter { !tags.contains($0.value) }
            if !more.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Suggestions").text(.label).foregroundStyle(Color.inkSubtle)
                    Flow(gap: 8) {
                        ForEach(more, id: \.value) { tag in
                            Button {
                                add(tag.value)
                            } label: {
                                Titled("plus", verbatim: tag.label)
                            }.buttonStyle(MicaButton())
                        }
                    }
                }
            }
        }
        .disabled(node.locked)
        .onAppear { tags = node.chosen ?? [] }
        .onDisappear { add(new) }
    }

    private func add(_ text: String) {
        let tag = text.trimmingCharacters(in: .whitespaces)
        guard !tag.isEmpty, !tags.contains(tag) else { return }
        tags.append(tag)
        editor.set(node, tags)
    }
}
