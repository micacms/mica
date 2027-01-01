import MicaContent
import SwiftUI

/// One choice of a few, in a menu. A relation shows the titles of its entries, and can make a new one.
struct ChoiceInput: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    @State private var link: NewLink?
    @Environment(\.isNewEntry) private var isNewEntry

    var body: some View {
        let options = editor.choices(node)
        let chosen = node.chosen?.first
        let picker = Picker(selection: Binding(get: { chosen }, set: { editor.set(node, $0) })) {
            if !node.required || chosen == nil { Text(node.required ? "Choose" : "None").tag(String?.none) }
            ForEach(options, id: \.value) { Text(verbatim: $0.label).tag(Optional($0.value)) }
            // A value that the model does not offer stays until somebody changes it.
            if let chosen, !options.contains(where: { $0.value == chosen }) { Text(verbatim: chosen).tag(Optional(chosen)) }
        } label: {
            Text(verbatim: label)
        }
        if let part = workspace.collection(of: node), part.locked == nil, !isNewEntry {
            LabeledContent {
                Menu {
                    picker.pickerStyle(.inline).labelsHidden()
                    Button(part.newLabel(), systemImage: "plus") { link = NewLink(title: "") }
                } label: {
                    HStack(spacing: 4) {
                        if let chosen { Text(verbatim: options.first { $0.value == chosen }?.label ?? chosen) } else { Text(node.required ? "Choose" : "None") }
                        Image(systemName: "chevron.up.chevron.down").imageScale(.small)
                    }.multilineTextAlignment(.trailing)
                }
                .accessibilityLabel(Text(verbatim: label)).accessibilityValue(Text(verbatim: options.first { $0.value == chosen }?.label ?? chosen ?? ""))
            } label: {
                Text(verbatim: label)
            }
            .makesEntry($link, of: part, in: workspace) { editor.set(node, $0) }
        } else {
            picker.pickerStyle(.menu)
        }
    }
}

/// The options of a field as a list. For a relation, it shows the entries as their own list does, with the same search and filters.
struct ChoicesPage<Head: View>: View {
    let title: String
    let workspace: Workspace
    let editor: Editor
    let node: Node
    /// The page asks for the value: no answer needs no row.
    var isQuestion = false
    /// Takes the value in place of the field, for a row that is not there yet.
    var take: ((String) -> Void)?
    /// After a tap in a field with one value: the tap is the answer. Without this, the page closes.
    var chose: (() -> Void)?
    @ViewBuilder let head: Head
    @State private var chosen: [String] = []
    @State private var search = EntrySearch()
    /// What people probably choose, above a long list; nil while the app looks for it.
    @State private var first: Suggestion?
    private struct Suggestion {
        var title: Text?
        var entries: [Entry] = []
        var center: Place?
    }
    @Environment(\.dismiss) private var dismiss
    @Environment(Shell.self) private var shell: Shell?
    @Environment(\.isNewEntry) private var isNewEntry
    @State private var link: NewLink?

    private var part: Part? { workspace.collection(of: node) }
    private var canMake: Bool { part?.locked == nil && part != nil && !isNewEntry }

    var body: some View {
        let choices = editor.choices(node)
        let all = part.flatMap { workspace.lists[$0.name]?.entries } ?? choices.map { Entry(id: $0.value, title: $0.label) }
        let shown = search.shown(all, ranks: true)
        let top = search.isOn || !isLong(all.count) ? [] : (first?.entries ?? []).filter { node.multiple != true || !chosen.contains($0.id) }
        ListPage(title: title, isLarge: isQuestion) {
            head
            // The chosen ones of a long list, in their order: nobody has to look for them.
            if node.multiple == true, all.count > 7, !chosen.isEmpty, !search.isOn { selection(all, "Chosen") }
            if !top.isEmpty {
                Section {
                    ForEach(top) { tick($0) }
                } header: {
                    first?.title
                }
            }
            // The long list waits a moment, so that no row moves under a finger.
            if !isLong(all.count) || first != nil {
                let hasNone = take == nil && node.multiple != true && !node.required && !search.isOn && !(chosen.isEmpty && isQuestion)
                if hasNone {
                    TickRow(isChosen: chosen.isEmpty) {
                        choose(nil)
                    } label: {
                        Text("None")
                    }
                }
                if shown.isEmpty { Text(search.isOn ? "Nothing found" : "Nothing here yet").foregroundStyle(Color.inkSubtle) }
                Chapters(shown, isWhole: !search.isOn) {
                    tick($0)
                } header: {
                    if !top.isEmpty { Text("All") }
                }
            }
            // Below a short list, so that no row moves under a finger.
            if node.multiple == true, all.count <= 7, chosen.count > 1, !search.isOn { selection(all, "Order") }
            // Under the hits: people see first that the entry is not there yet.
            let words = search.text.trimmingCharacters(in: .whitespaces)
            if let part, canMake, !words.isEmpty { Section { Button(part.newLabel(words), systemImage: "plus") { make(words) } } }
        }
        .modifier(Finder(workspace: workspace, part: part, count: all.count, search: $search))
        .toolbar {
            if let part, canMake {
                ToolbarSpacer(.fixed, placement: .topBarTrailing)
                ToolbarItem(placement: .topBarTrailing) {
                    Button(part.newLabel(), systemImage: "plus") { make(search.text.trimmingCharacters(in: .whitespaces)) }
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

    /// The search of the collection, or a plain one for the options of the model.
    private struct Finder: ViewModifier {
        let workspace: Workspace
        let part: Part?
        let count: Int
        @Binding var search: EntrySearch
        func body(content: Content) -> some View {
            if let part {
                content.finds(in: part, of: workspace, $search)
            } else if count > 7 {
                content.searchable(text: $search.text, placement: .navigationBarDrawer(displayMode: .always)).autocorrectionDisabled()
            } else {
                content
            }
        }
    }

    private func selection(_ all: [Entry], _ title: LocalizedStringKey) -> some View {
        let titles = Dictionary(all.map { ($0.id, $0) }) { first, _ in first }
        let rows = chosen.map { titles[$0] ?? Entry(id: $0, title: $0) }
        return Section(title) {
            ForEach(Array(rows.enumerated()), id: \.element.id) { index, entry in
                HStack(spacing: 8) {
                    label(entry)
                    Spacer(minLength: 0)
                    if rows.count > 1 {
                        ReorderHandle(
                            name: entry.title, up: index == 0 ? nil : { move(index, index - 1, entry.title) },
                            down: index == rows.count - 1 ? nil : { move(index, index + 1, entry.title) })
                    }
                }
                .swipeActions { Button("Remove", systemImage: "minus.circle") { withAnimation { choose(entry.id) } }.tint(.danger) }
            }
            .onMove { from, to in if let step = [Entry].step(from, to) { move(step.from, step.to, rows[step.from].title) } }
        }
    }

    private func move(_ from: Int, _ to: Int, _ title: String) {
        let old = chosen
        var new = old
        new.insert(new.remove(at: from), at: to)
        chosen = new
        editor.set(node, new)
        shell?.offer(String(localized: "“\(title)” moved")) {
            withAnimation { chosen = old }
            editor.set(node, old)
        }
    }

    private func tick(_ entry: Entry) -> some View {
        TickRow(isChosen: chosen.contains(entry.id)) {
            withAnimation { choose(entry.id) }
        } label: {
            label(entry)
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
                Text(verbatim: way).font(.subheadline).monospacedDigit().foregroundStyle(Color.inkSubtle).fixedSize()
            }
        }
    }

    private func choose(_ value: String?) {
        if let take, let value { return take(value) }
        // The way back of a move has all the values in it.
        shell?.withdraw()
        guard node.multiple == true, let value else {
            chosen = value.map { [$0] } ?? []
            editor.set(node, value)
            if let chose { chose() } else { dismiss() }
            return
        }
        if chosen.contains(value) { chosen.removeAll { $0 == value } } else { chosen.append(value) }
        editor.set(node, chosen)
    }
}

/// Free words, with those that the model suggests.
struct TagsPage<Head: View>: View {
    let title: String
    let editor: Editor
    let node: Node
    var isQuestion = false
    @ViewBuilder let head: Head
    @State private var tags: [String] = []
    @State private var new = ""
    @FocusState private var isActive: Bool

    var body: some View {
        let more = (node.options ?? []).filter { !tags.contains($0.value) }
        ListPage(title: title, isLarge: isQuestion) {
            head
            Section {
                ForEach(tags, id: \.self) { tag in
                    Text(verbatim: tag)
                        .swipeActions { Button("Remove", systemImage: "minus.circle") { write(tags.filter { $0 != tag }) }.tint(.danger) }
                        .accessibilityAction(named: "Remove") { write(tags.filter { $0 != tag }) }
                }
                TextField("New tag", text: $new).focused($isActive).submitLabel(.done)
                    .onSubmit {
                        add(new)
                        new = ""
                        isActive = true
                    }
            }
            if !more.isEmpty { Section("Suggestions") { ForEach(more, id: \.value) { tag in Button(tag.label, systemImage: "plus") { add(tag.value) } } } }
        }
        .disabled(node.locked)
        .onAppear { tags = node.chosen ?? [] }
        .onDisappear { add(new) }
    }

    private func write(_ all: [String]) {
        withAnimation { tags = all }
        editor.set(node, all)
    }

    private func add(_ text: String) {
        let tag = text.trimmingCharacters(in: .whitespaces)
        if !tag.isEmpty, !tags.contains(tag) { write(tags + [tag]) }
    }
}
