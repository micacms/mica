import MicaContent
import SwiftUI

/// What somebody looks for in a list of entries: words, and a value for each filter.
struct EntrySearch: Equatable {
    var text = ""
    var filters: [String: String] = [:]
    /// The entries that the filters leave; nil without a filter.
    var ids: Set<String>?
    var isOn: Bool { !text.isEmpty || !filters.isEmpty }

    /// Those with a title that starts with the words come first, when `ranks` says so.
    func shown(_ entries: [Entry], ranks: Bool = false) -> [Entry] {
        guard isOn else { return entries }
        let left = ids.map { ids in entries.filter { ids.contains($0.id) } } ?? entries, words = text.trimmingCharacters(in: .whitespaces)
        guard !words.isEmpty else { return left }
        let found = left.filter { "\($0.title) \($0.summary) \($0.id)".localizedStandardContains(words) }
        guard ranks else { return found }
        let isFirst = { (one: Entry) in one.title.range(of: words, options: [.anchored, .caseInsensitive, .diacriticInsensitive]) != nil }
        return found.filter(isFirst) + found.filter { !isFirst($0) }
    }
}

/// The search field and the filters of a collection. The model says what people can filter by.
struct EntrySearchBar: View {
    let workspace: Workspace
    let part: Part
    @Binding var search: EntrySearch
    @State private var opened: EntryList.Filter?
    @State private var failure: String?

    var body: some View {
        let list = workspace.lists[part.name]
        if (list?.entries.count ?? 0) > 7 || search.isOn {
            VStack(alignment: .leading, spacing: 4) {
                SearchInput(text: $search.text)
                if let filters = list?.filters(with: Set(search.filters.keys)), !filters.isEmpty {
                    ScrollView(.horizontal) { HStack(spacing: 8) { ForEach(filters) { chip($0) } } }.scrollIndicators(.hidden).scrollClipDisabled()
                }
                if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            }
            .task(id: Need(filters: search.filters, version: workspace.version)) {
                guard !search.filters.isEmpty else { search.ids = nil; failure = nil; return }
                do {
                    let ids = try await workspace.matching(part, search.filters)
                    if !Task.isCancelled { search.ids = ids; failure = nil }
                } catch { if !Task.isCancelled { search.ids = []; failure = error.localizedDescription } }
            }
            .sheet(item: $opened) { FilterSheet(filter: $0, value: value($0)) }
        }
    }

    private struct Need: Equatable { let filters: [String: String], version: Int }
    private func value(_ filter: EntryList.Filter) -> Binding<String?> { Binding(get: { search.filters[filter.key] }, set: { search.filters[filter.key] = $0 }) }

    @ViewBuilder private func chip(_ filter: EntryList.Filter) -> some View {
        let chosen = search.filters[filter.key].map { value in filter.choices.first { $0.value == value }?.label ?? value }
        let name = HStack(spacing: 6) { Text(verbatim: chosen ?? filter.label); Icon("chevron-down", 14) }
            .text(.label).foregroundStyle(chosen == nil ? Color.ink : .onMalachite).padding(.horizontal, 12).frame(minHeight: 32)
            .background(chosen == nil ? Color.surface : .malachite, in: .capsule).overlay { if chosen == nil { Capsule().strokeBorder(Color.line) } }
            .frame(minHeight: 44).contentShape(.rect)
        Group {
            if filter.choices.count > 15 { Button { hideKeyboard(); opened = filter } label: { name } } else {
                Menu {
                    Picker(selection: value(filter)) {
                        Text("All").tag(String?.none)
                        ForEach(filter.choices, id: \.value) { Text(verbatim: $0.label).tag(Optional($0.value)) }
                    } label: { Text(verbatim: filter.label) }
                    .pickerStyle(.inline)
                } label: { name }
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(verbatim: filter.label)).accessibilityValue(chosen.map { Text(verbatim: $0) } ?? Text("All"))
    }
}

/// The values of a filter that has too many for a menu.
private struct FilterSheet: View {
    let filter: EntryList.Filter
    @Binding var value: String?
    @State private var search = ""
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let shown = filter.choices.filter { search.isEmpty || $0.label.localizedStandardContains(search) }
        Sheet {
            Page(title: filter.label) {
                SearchInput(text: $search)
                if shown.isEmpty { Nothing(title: "Nothing found") } else {
                    Card {
                        LazyVStack(spacing: 0) {
                            if search.isEmpty { TickRow(isChosen: value == nil) { choose(nil) } label: { Text("All").text(.body).foregroundStyle(Color.ink) }; Line() }
                            ForEach(shown, id: \.value) { one in
                                if one != shown.first { Line() }
                                TickRow(isChosen: value == one.value) { choose(one.value) } label: { Text(verbatim: one.label).text(.body).foregroundStyle(Color.ink) }
                            }
                        }
                    }
                }
            }
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
    }

    private func choose(_ new: String?) { value = new; dismiss() }
}

/// A row that somebody can choose.
struct TickRow<Label: View>: View {
    let isChosen: Bool
    let choose: () -> Void
    @ViewBuilder let label: Label

    var body: some View {
        Button(action: choose) {
            HStack(spacing: 12) { label; Spacer(minLength: 0); if isChosen { Icon("check", 20).foregroundStyle(Color.malachite) } }.multilineTextAlignment(.leading)
        }
        .buttonStyle(RowButton()).accessibilityAddTraits(isChosen ? .isSelected : [])
    }
}
