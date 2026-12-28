import MicaContent
import SwiftUI

/// What somebody looks for in a list of entries: words, a value for each filter, and a place.
struct EntrySearch: Equatable {
    var text = ""
    var filters: [String: String] = [:]
    /// The entries that the filters leave; nil without a filter.
    var ids: Set<String>?
    var near: Nearby?
    /// Where the entries are probably that somebody looks for: of several hits, the nearest comes first.
    var center: Place?
    var isOn: Bool { !text.isEmpty || !filters.isEmpty || near != nil }

    /// How far "near" goes for a suggestion, in metres.
    static let around = 50_000.0

    /// The near ones come first, and then those with a title that starts with the words, when `ranks` says so.
    func shown(_ entries: [Entry], ranks: Bool = false) -> [Entry] {
        guard isOn else { return entries }
        let chosen = ids.map { ids in entries.filter { ids.contains($0.id) } } ?? entries
        let words = text.trimmingCharacters(in: .whitespaces)
        let left = near?.sorted(chosen) ?? chosen
        guard !words.isEmpty else { return left }
        let found = left.filter { "\($0.title) \($0.summary) \($0.id)".localizedStandardContains(words) }
        guard ranks, near == nil else { return found }
        let sorted = center.map { Nearby(center: $0, metres: nil, isHere: false).sorted(found) } ?? found
        let isFirst = { (one: Entry) in one.title.range(of: words, options: [.anchored, .caseInsensitive, .diacriticInsensitive]) != nil }
        let isNear = { (one: Entry) in center.flatMap { center in one.place.map { center.distance(to: $0) <= Self.around } } ?? (center == nil) }
        let near = sorted.filter(isNear)
        let far = sorted.filter { !isNear($0) }
        return [near, far].flatMap { $0.filter(isFirst) + $0.filter { !isFirst($0) } }
    }

    /// How far an entry is away, such as "2.3 km".
    func way(to entry: Entry) -> String? { (near?.center ?? center).flatMap { center in entry.place.map { Self.words(center.distance(to: $0)) } } }

    static func words(_ metres: Double) -> String {
        Measurement(value: metres, unit: UnitLength.meters).formatted(.measurement(width: .abbreviated, usage: .road).locale(Speech.shared.locale))
    }
}

extension View {
    /// The search field, and the menu with the filters of a collection. The model says what people can filter by.
    func finds(in part: Part, of workspace: Workspace, _ search: Binding<EntrySearch>) -> some View {
        modifier(EntryFinder(workspace: workspace, part: part, search: search))
    }
}

private struct EntryFinder: ViewModifier {
    let workspace: Workspace
    let part: Part
    @Binding var search: EntrySearch
    @State private var opened: EntryList.Filter?
    @State private var failure: String?
    @State private var looks = false
    private var whereabouts: Whereabouts { .shared }
    private struct Need: Equatable { let filters: [String: String], version: Int }

    func body(content: Content) -> some View {
        let list = workspace.lists[part.name]
        let count = list?.entries.count ?? 0
        let hasPlaces = part.place != nil && list?.entries.contains { $0.place != nil } == true
        let filters = list?.filters(with: Set(search.filters.keys)) ?? []
        let isOn = !search.filters.isEmpty || search.near != nil
        content
            // A long list shows its search at once. In a short one, it comes with a pull.
            .searchable(text: $search.text, placement: .navigationBarDrawer(displayMode: count > 7 ? .always : .automatic)).autocorrectionDisabled()
            .safeAreaBar(edge: .top) { if isOn { chosen(filters) } }
            .toolbar {
                if !filters.isEmpty || hasPlaces {
                    ToolbarItem(placement: .topBarTrailing) {
                        Menu("Filter", systemImage: "line.3.horizontal.decrease") {
                            if hasPlaces { nearby }
                            ForEach(filters) { menu($0) }
                            if isOn { Button("Show all", systemImage: "xmark", action: clear) }
                        }
                        .tint(isOn ? Color.malachite : nil).symbolVariant(isOn ? .circle.fill : .none)
                    }
                }
            }
            .task(id: Need(filters: search.filters, version: workspace.version)) { await match() }
            .sheet(item: $opened) { FilterSheet(filter: $0, value: value($0)) }
            .alert(
                whereabouts.problem == .denied ? "Mica is not allowed to know where you are." : "This iPhone does not find its location.",
                isPresented: Binding(get: { looks && whereabouts.problem != nil }, set: { if !$0 { looks = false } })
            ) {
                if whereabouts.problem == .denied {
                    Button("Open Settings") { if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) } }
                    Button("Cancel", role: .cancel) {}
                } else {
                    Button("OK") {}
                }
            } message: {
                if whereabouts.problem != .denied { Text("Try again where you can see the sky.") }
            }
    }

    /// What the list shows now, and the way back to all entries.
    private func chosen(_ filters: [EntryList.Filter]) -> some View {
        HStack(spacing: 8) {
            Text(verbatim: ([near] + filters.compactMap(label)).compactMap { $0 }.joined(separator: ", ")).font(.subheadline).lineLimit(2)
            Spacer(minLength: 0)
            if let failure { Image(systemName: "exclamationmark.triangle").foregroundStyle(Color.danger).accessibilityLabel(Text(verbatim: failure)) }
            Button("Show all", action: clear).font(.subheadline.weight(.semibold))
        }
        .padding(.horizontal, 20).padding(.vertical, 8)
    }

    private func clear() {
        (search.filters, search.ids, search.near) = ([:], nil, nil)
        looks = false
    }

    private func match() async {
        guard !search.filters.isEmpty else {
            (search.ids, failure) = (nil, nil)
            return
        }
        do {
            let ids = try await workspace.matching(part, search.filters)
            if !Task.isCancelled { (search.ids, failure) = (ids, nil) }
        } catch { if !Task.isCancelled { (search.ids, failure) = ([], error.localizedDescription) } }
    }

    private func value(_ filter: EntryList.Filter) -> Binding<String?> {
        Binding(get: { search.filters[filter.key] }, set: { search.filters[filter.key] = $0 })
    }
    private func label(_ filter: EntryList.Filter) -> String? {
        search.filters[filter.key].map { value in filter.choices.first { $0.value == value }?.label ?? value }
    }

    @ViewBuilder private func menu(_ filter: EntryList.Filter) -> some View {
        if filter.choices.count > 15 {
            Button {
                opened = filter
            } label: {
                Text(verbatim: filter.label)
                if let label = label(filter) { Text(verbatim: label) }
            }
        } else {
            Picker(selection: value(filter)) {
                Text("All").tag(String?.none)
                ForEach(filter.choices, id: \.value) { Text(verbatim: $0.label).tag(Optional($0.value)) }
            } label: {
                Text(verbatim: filter.label)
            }.pickerStyle(.menu)
        }
    }

    // MARK: Around the person

    private var near: String? {
        search.near.map { near in
            !near.isHere
                ? String(localized: "Around the map")
                : near.metres.map { String(localized: "Up to \(EntrySearch.words($0))") } ?? String(localized: "Nearest first")
        }
    }

    private var nearby: some View {
        Picker("Nearby", systemImage: "location", selection: Binding(get: { search.near.map { $0.isHere ? $0.metres ?? 0 : -2 } ?? -1 }, set: { look($0) })) {
            Text("Everywhere").tag(-1.0)
            Text("Nearest first").tag(0.0)
            ForEach([1000.0, 5000, 10_000, 25_000, 50_000], id: \.self) { Text("Up to \(EntrySearch.words($0))").tag($0) }
        }.pickerStyle(.menu)
    }

    private func look(_ metres: Double) {
        guard metres >= 0 else {
            search.near = nil
            looks = false
            return
        }
        looks = true
        Task {
            guard let here = await whereabouts.find(exact: false) else { return }
            search.near = Nearby(center: Place(here.coordinate), metres: metres == 0 ? nil : metres, isHere: true)
        }
    }
}

/// The search field and the filters in a page of its own.
struct EntrySearchBar: View {
    let workspace: Workspace
    let part: Part
    @Binding var search: EntrySearch
    @State private var opened: EntryList.Filter?
    @State private var failure: String?
    @State private var looks = false
    private var whereabouts: Whereabouts { .shared }

    var body: some View {
        let list = workspace.lists[part.name]
        let hasPlaces = part.place != nil && list?.entries.contains { $0.place != nil } == true
        if (list?.entries.count ?? 0) > 7 || hasPlaces || search.isOn {
            VStack(alignment: .leading, spacing: 4) {
                SearchInput(text: $search.text)
                let filters = list?.filters(with: Set(search.filters.keys)) ?? []
                if !filters.isEmpty || hasPlaces {
                    ScrollView(.horizontal) {
                        HStack(spacing: 8) {
                            if hasPlaces { nearby }
                            ForEach(filters) { chip($0) }
                        }
                    }.scrollIndicators(.hidden).scrollClipDisabled()
                }
                if looks, let problem = whereabouts.problem { LocationProblem(problem: problem) }
                if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            }
            .task(id: Need(filters: search.filters, version: workspace.version)) {
                guard !search.filters.isEmpty else {
                    search.ids = nil
                    failure = nil
                    return
                }
                do {
                    let ids = try await workspace.matching(part, search.filters)
                    if !Task.isCancelled {
                        search.ids = ids
                        failure = nil
                    }
                } catch {
                    if !Task.isCancelled {
                        search.ids = []
                        failure = error.localizedDescription
                    }
                }
            }
            .sheet(item: $opened) { FilterSheet(filter: $0, value: value($0)) }
        }
    }

    private struct Need: Equatable { let filters: [String: String], version: Int }
    private func value(_ filter: EntryList.Filter) -> Binding<String?> {
        Binding(get: { search.filters[filter.key] }, set: { search.filters[filter.key] = $0 })
    }

    /// The entries around the person.
    private var nearby: some View {
        let near = search.near
        let name =
            if let near {
                !near.isHere
                    ? String(localized: "Around the map")
                    : near.metres.map { String(localized: "Up to \(EntrySearch.words($0))") } ?? String(localized: "Nearest first")
            } else { String(localized: "Nearby") }
        return Menu {
            Picker(selection: Binding(get: { near.map { $0.isHere ? $0.metres ?? 0 : -2 } ?? -1 }, set: { look($0) })) {
                Text("Everywhere").tag(-1.0)
                Text("Nearest first").tag(0.0)
                ForEach([1000.0, 5000, 10_000, 25_000, 50_000], id: \.self) { Text("Up to \(EntrySearch.words($0))").tag($0) }
            } label: {
                Text("Nearby")
            }
            .pickerStyle(.inline)
        } label: {
            ChipLabel(text: name, isOn: near != nil, icon: "locate-fixed", works: looks && whereabouts.isLooking)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Nearby").accessibilityValue(near == nil ? Text("Everywhere") : Text(verbatim: name))
    }

    private func look(_ metres: Double) {
        guard metres >= 0 else {
            search.near = nil
            looks = false
            return
        }
        looks = true
        Task {
            guard let here = await whereabouts.find(exact: false) else { return }
            search.near = Nearby(center: Place(here.coordinate), metres: metres == 0 ? nil : metres, isHere: true)
        }
    }

    @ViewBuilder private func chip(_ filter: EntryList.Filter) -> some View {
        let chosen = search.filters[filter.key].map { value in filter.choices.first { $0.value == value }?.label ?? value }
        let name = ChipLabel(text: chosen ?? filter.label, isOn: chosen != nil)
        Group {
            if filter.choices.count > 15 {
                Button {
                    hideKeyboard()
                    opened = filter
                } label: {
                    name
                }
            } else {
                Menu {
                    Picker(selection: value(filter)) {
                        Text("All").tag(String?.none)
                        ForEach(filter.choices, id: \.value) { Text(verbatim: $0.label).tag(Optional($0.value)) }
                    } label: {
                        Text(verbatim: filter.label)
                    }
                    .pickerStyle(.inline)
                } label: {
                    name
                }
            }
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(verbatim: filter.label)).accessibilityValue(chosen.map { Text(verbatim: $0) } ?? Text("All"))
    }
}

private struct ChipLabel: View {
    let text: String, isOn: Bool
    var icon: String?
    var works = false

    var body: some View {
        HStack(spacing: 6) {
            if works { ProgressView().controlSize(.mini) } else if let icon { Icon(icon, 14) }
            Text(verbatim: text)
            Icon("chevron-down", 14)
        }
        .text(.label).foregroundStyle(isOn ? Color.onMalachite : .ink).padding(.horizontal, 12).frame(minHeight: 32)
        .background(isOn ? Color.malachite : .surface, in: .capsule).overlay { if !isOn { Capsule().strokeBorder(Color.line) } }
        .frame(minHeight: 44).contentShape(.rect)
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
        NavigationStack {
            ListPage(title: filter.label) {
                if search.isEmpty {
                    TickRow(isChosen: value == nil) {
                        choose(nil)
                    } label: {
                        Text("All")
                    }
                }
                ForEach(shown, id: \.value) { one in
                    TickRow(isChosen: value == one.value) {
                        choose(one.value)
                    } label: {
                        Text(verbatim: one.label)
                    }
                }
            }
            .overlay { if shown.isEmpty { ContentUnavailableView.search(text: search) } }
            .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always)).autocorrectionDisabled()
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel", role: .cancel) { dismiss() } } }
        }.tint(Color.malachite)
    }

    private func choose(_ new: String?) {
        value = new
        dismiss()
    }
}

/// A row that somebody can choose.
struct TickRow<Label: View>: View {
    let isChosen: Bool
    let choose: () -> Void
    @ViewBuilder let label: Label
    @Environment(\.isInRow) private var isInRow

    var body: some View {
        Group { if isInRow { button } else { button.buttonStyle(RowButton()) } }.accessibilityAddTraits(isChosen ? .isSelected : [])
    }

    private var button: some View {
        Button(action: choose) {
            HStack(spacing: 12) {
                label.foregroundStyle(Color.ink)
                Spacer(minLength: 0)
                if isChosen { Image(systemName: "checkmark").fontWeight(.semibold).foregroundStyle(Color.malachite) }
            }.multilineTextAlignment(.leading)
        }
    }
}
