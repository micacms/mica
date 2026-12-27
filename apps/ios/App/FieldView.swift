import MapKit
import MicaContent
import SwiftUI

/// The native control for a kind of field. A kind that is not here is shown, and cannot be changed.
struct FieldView: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    let help: String?
    @Environment(\.isQuestion) private var isQuestion

    var body: some View {
        Group {
            if node.kind == "boolean" {
                VStack(alignment: .leading, spacing: 6) {
                    Toggle(isOn: Binding(get: { node.on ?? false }, set: { editor.set(node, $0) })) { FieldLabel(label: label, required: node.required) }.tint(
                        Color.malachite
                    ).frame(minHeight: 44)
                    if let issue = node.issue { Issue(text: issue) }
                    if let help { Help(verbatim: help) }
                }
            } else if isQuestion {
                VStack(alignment: .leading, spacing: 6) {
                    control
                    if let issue = node.issue { Issue(text: issue) }
                }
            } else {
                Field(label: label, required: node.required, help: help, issue: node.issue) { control }
            }
        }
        // A person can still open a file that they cannot change.
        .disabled(node.locked && node.kind != "media")
    }

    @ViewBuilder private var control: some View {
        switch node.kind {
        case "text": input(isLine: true)
        case "email": input(isLine: true).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "url": input(isLine: true).keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "id": input(.code, isLine: true).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "textarea": input(lines: (node.lines ?? 4)...max(12, node.lines ?? 0))
        case "richText":
            if let (text, blocks) = editor.richText(node) {
                NavigationLink {
                    RichTextScreen(workspace: workspace, editor: editor, node: node, label: label, text: text, blocks: blocks)
                } label: {
                    HStack(alignment: .top, spacing: 8) {
                        if let plain = node.plain, !plain.isEmpty {
                            Text(verbatim: plain).text(.body).lineLimit(8).multilineTextAlignment(.leading)
                        } else {
                            Text("Write a text").text(.body).foregroundStyle(Color.inkSubtle)
                        }
                        Spacer(minLength: 0)
                        Chevron().padding(.top, 3)
                    }
                    .inputFrame(isWrong: node.issue != nil)
                }
                .buttonStyle(.plain)
            } else {
                input(lines: 5...30)
                Help("This text has parts that only its source can show. Change the words, and leave the signs as they are.")
            }
        case "number":
            NumberInput(editor: editor, node: node)
            if node.issue == nil, let limits { Help(limits) }
        case "date":
            DateInput(editor: editor, node: node, label: label)
            if editor.fromPhoto.contains(node.id) { PhotoHint() }
        case "color": ColorInput(editor: editor, node: node, label: label)
        case "select", "relation": ChoiceInput(workspace: workspace, editor: editor, node: node, label: label)
        case "tags":
            NavigationLink {
                TagsScreen(editor: editor, node: node, label: label)
            } label: {
                ChipsFrame(texts: node.chosen ?? [], empty: "New tag", isWrong: node.issue != nil)
            }.buttonStyle(.plain)
        case "location":
            PlaceInput(editor: editor, node: node, label: label)
            if editor.fromPhoto.contains(node.id) { PhotoHint() }
        case "media": PhotosInput(workspace: workspace, editor: editor, node: node, label: label)
        default: Text("This app cannot change this field yet.").text(.body).inputFrame().disabled(true)
        }
    }

    /// Nobody needs to read that a price is not below zero.
    private var limits: LocalizedStringKey? {
        // A year has no sign for the thousands.
        let words = { (number: Double) in
            number.formatted(.number.grouping(abs(number) < 10_000 ? .never : .automatic).precision(.fractionLength(0...10)).locale(Speech.shared.locale))
        }
        switch (node.least, node.most) {
        case (let least?, let most?): return "From \(words(least)) to \(words(most))"
        case (nil, let most?): return "At most \(words(most))"
        case (let least?, nil) where least != 0: return "At least \(words(least))"
        default: return nil
        }
    }

    private func input(_ style: TextStyle = .body, lines: ClosedRange<Int> = 1...6, isLine: Bool = false) -> some View {
        VStack(alignment: .trailing, spacing: 4) {
            TextInput(
                text: Binding(get: { node.text ?? "" }, set: { editor.set(node, $0) }), label: label, prompt: node.placeholder, style: style, lines: lines,
                isWrong: node.issue != nil, isLine: isLine)
            if editor.suggested.contains(node.id) { SuggestionHint() }
            // Only when the limit gets close, as in the Mica editor, and with the same count.
            if let limit = node.limit, let count = node.text?.utf16.count, Double(count) > Double(limit) * 0.7 {
                Text(verbatim: "\(count) / \(limit)").text(.help).monospacedDigit().foregroundStyle(count > limit ? Color.danger : .inkSubtle)
                    .accessibilityLabel("\(count) of \(limit) characters")
            }
        }
    }
}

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

struct NumberInput: View {
    let editor: Editor
    let node: Node
    @State private var text = ""
    @FocusState private var isActive: Bool
    @Environment(\.goesOn) private var goesOn

    var body: some View {
        HStack(spacing: 6) {
            TextField(text: $text, prompt: Text(verbatim: "")) { Text(verbatim: node.label) }
                .text(.body)
                .keyboardType(node.positive == true ? (node.integer == true ? .numberPad : .decimalPad) : .numbersAndPunctuation)
                .focused($isActive)
                .monospacedDigit()
            if let unit = node.unit { Text(verbatim: unit).text(.body).foregroundStyle(Color.inkSubtle) }
        }
        .inputFrame(isActive: isActive, isWrong: node.issue != nil)
        .onTapGesture { isActive = true }
        .task { if goesOn != nil, node.number == nil { await focusSoon { isActive = true } } }
        .onAppear { show() }
        .onChange(of: node.number) { if !isActive { show() } }
        .onChange(of: isActive) { if !isActive, node.number != nil { show() } }
        .onChange(of: text) { _, now in
            guard isActive else { return }
            let clean = now.trimmingCharacters(in: .whitespaces).replacingOccurrences(of: ",", with: ".")
            // A text that is not a number stays, so that the form can say so.
            if clean.isEmpty { editor.set(node, nil) } else { editor.set(node, Double(clean) ?? clean) }
        }
        .id("\(node.id) \(editor.shape)")
    }

    private func show() {
        text = node.number.map { $0.formatted(.number.grouping(.never).precision(.fractionLength(0...10)).locale(Speech.shared.locale)) } ?? ""
    }
}

struct DateInput: View {
    let editor: Editor?
    let node: Node
    let label: String
    /// The calendar is in the page itself, and not behind a button.
    var isOpen = false
    @State private var opens = false

    /// The value in words; nil without one.
    static func words(_ node: Node) -> String? {
        DateInput(editor: nil, node: node, label: "").date?.formatted(
            Date.FormatStyle(date: .long, time: node.withTime == true ? .shortened : .omitted, locale: Speech.shared.locale))
    }

    /// Writes the day that an empty calendar shows.
    func takeStart() { write(start) }

    private var withTime: Bool { node.withTime == true }
    private var date: Date? { node.text.flatMap(read) }
    private func read(_ text: String) -> Date? {
        if withTime { return Moment.date(text) }
        return try? Date(text, strategy: Self.day)
    }
    private var limits: ClosedRange<Date> {
        // A field with a time can have a day as its limit: all of that day is in it.
        func bound(_ text: String) -> Date? { read(text) ?? (try? Date(text, strategy: Self.day)) }
        let first = node.earliest.flatMap(bound) ?? .distantPast
        var last = node.latest.flatMap(bound) ?? .distantFuture
        if withTime, let day = node.latest, read(day) == nil { last = Calendar.current.date(bySettingHour: 23, minute: 59, second: 0, of: last) ?? last }
        return first...max(first, last)
    }
    /// Today, or the nearest day that the field takes.
    private var start: Date { inLimits(.now) }
    private func inLimits(_ date: Date) -> Date { min(max(date, limits.lowerBound), limits.upperBound) }
    /// A calendar day has no time zone: the day here is the day that the website shows.
    private static var day: Date.ISO8601FormatStyle { Date.ISO8601FormatStyle(timeZone: .current).year().month().day() }

    var body: some View { if isOpen { calendar } else { button } }

    private var calendar: some View {
        DatePicker(selection: Binding(get: { date ?? start }, set: write), in: limits, displayedComponents: withTime ? [.date, .hourAndMinute] : .date) {
            Text(verbatim: label)
        }
        .datePickerStyle(.graphical).labelsHidden().tint(Color.malachite).padding(16)
    }

    private var button: some View {
        Button {
            hideKeyboard()
            opens = true
        } label: {
            HStack(spacing: 8) {
                if let words = Self.words(node) {
                    Text(verbatim: words).text(.body)
                } else {
                    Text("Choose a date").text(.body).foregroundStyle(Color.inkSubtle)
                }
                Spacer(minLength: 0)
                Icon("calendar").foregroundStyle(Color.inkSubtle)
            }
            .inputFrame(isActive: opens, isWrong: node.issue != nil)
        }
        .buttonStyle(.plain)
        .sheet(isPresented: $opens) {
            Sheet {
                ScrollView { calendar }
                    .background(Color.surface)
                    .navigationTitle(label).navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        if !node.required, date != nil {
                            ToolbarItem(placement: .cancellationAction) {
                                Button("Clear") {
                                    editor?.set(node, nil)
                                    opens = false
                                }
                            }
                        }
                        // The day that shows is the choice. A look at an empty date, closed with a swipe, writes nothing.
                        ToolbarItem(placement: .confirmationAction) {
                            Button("Done") {
                                if date.map({ inLimits($0) != $0 }) ?? true { write(inLimits(date ?? .now)) }
                                opens = false
                            }
                        }
                    }
            }
            .presentationDetents([.height(withTime ? 520 : 470), .large])
        }
    }

    private func write(_ date: Date) {
        editor?.set(node, withTime ? Moment.text(date) : date.formatted(Self.day))
    }
}

struct ColorInput: View {
    let editor: Editor
    let node: Node
    let label: String

    var body: some View {
        ColorPicker(
            selection: Binding(get: { Color(uiColor: UIColor(hex: number(node.text) ?? 0xFFFFFF)) }, set: { editor.set(node, hex($0)) }), supportsOpacity: false
        ) {
            Text(verbatim: node.text ?? "").text(.code).accessibilityLabel(Text(verbatim: label))
        }
        .inputFrame(isWrong: node.issue != nil)
        if let presets = node.options, !presets.isEmpty {
            Flow(gap: 8) {
                ForEach(presets, id: \.value) { preset in
                    let isChosen = preset.value.lowercased() == node.text?.lowercased()
                    Button {
                        editor.set(node, preset.value)
                    } label: {
                        RoundedRectangle(cornerRadius: 6).fill(Color(uiColor: UIColor(hex: number(preset.value) ?? 0))).strokeBorder(Color.lineStrong).frame(
                            width: 36, height: 36
                        )
                        .padding(4).overlay { if isChosen { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.strata, lineWidth: 2) } }
                    }
                    .buttonStyle(.plain).accessibilityLabel(Text(verbatim: preset.label)).accessibilityAddTraits(isChosen ? .isSelected : [])
                }
            }
        }
    }

    private func number(_ text: String?) -> UInt32? {
        guard let digits = text?.dropFirst(), digits.count >= 3 else { return nil }
        return UInt32(digits.count == 3 ? digits.map { "\($0)\($0)" }.joined() : String(digits.prefix(6)), radix: 16)
    }
    private func hex(_ color: Color) -> String {
        var (red, green, blue): (CGFloat, CGFloat, CGFloat) = (0, 0, 0)
        UIColor(color).getRed(&red, green: &green, blue: &blue, alpha: nil)
        return "#" + [red, green, blue].map { String(format: "%02x", Int((min(max($0, 0), 1) * 255).rounded())) }.joined()
    }
}

/// One choice as a menu, and several as a list with ticks. A relation shows the titles of its entries.
struct ChoiceInput: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String

    var body: some View {
        let options = editor.choices(node)
        let chosen = node.chosen ?? []
        let name = { (one: String) in options.first { $0.value == one }?.label ?? one }
        if node.multiple == true {
            NavigationLink {
                ChoicesScreen(workspace: workspace, editor: editor, node: node, label: label)
            } label: {
                ChipsFrame(texts: chosen.map(name), empty: "None", isWrong: node.issue != nil)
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
                    if !node.required || chosen.isEmpty { Text("None").tag(String?.none) }
                    ForEach(options, id: \.value) { Text(verbatim: $0.label).tag(Optional($0.value)) }
                    // A value that the model does not offer stays until somebody changes it.
                    if let one = chosen.first, !options.contains(where: { $0.value == one }) { Text(verbatim: one).tag(Optional(one)) }
                } label: {
                    Text(verbatim: label)
                }
                .pickerStyle(.inline)
            } label: {
                value(chosen.first.map(name), "chevron-down")
            }
            .buttonStyle(.plain)
        }
    }

    private func value(_ text: String?, _ icon: String) -> some View {
        HStack(spacing: 8) {
            if let text { Text(verbatim: text).text(.body) } else { Text("None").text(.body).foregroundStyle(Color.inkSubtle) }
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
    /// After a tap in a field with one value: the tap is the answer.
    let chose: () -> Void
    @State private var chosen: [String] = []
    @State private var search = EntrySearch()
    /// The values that other entries have most; nil while the app counts.
    @State private var often: [String]?
    @Environment(Shell.self) private var shell: Shell?
    @Environment(\.isQuestion) private var isQuestion

    /// The collection of the entries; nil for the options of the model and for data of the website.
    private var part: Part? { node.collection.flatMap { name in workspace.parts.first { $0.name == name && $0.collection } } }

    var body: some View {
        let choices = editor.choices(node)
        let all = part.flatMap { workspace.lists[$0.name]?.entries } ?? choices.map { Entry(id: $0.value, title: $0.label) }
        let shown = search.shown(all, ranks: true)
        // A question can stay without an answer, so it needs no row for that.
        let hasNone = node.multiple != true && !search.isOn && (chosen.isEmpty ? !isQuestion : !node.required)
        VStack(alignment: .leading, spacing: 20) {
            if let part { EntrySearchBar(workspace: workspace, part: part, search: $search) } else if all.count > 7 { SearchInput(text: $search.text) }
            // The chosen ones of a long list, in their order: nobody has to look for them.
            if node.multiple == true, all.count > 7, !chosen.isEmpty, !search.isOn {
                let titles = Dictionary(all.map { ($0.id, $0) }) { first, _ in first }
                section("Chosen") {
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
            let first =
                search.isOn || !isLong(all.count)
                ? [] : (often ?? []).filter { node.multiple != true || !chosen.contains($0) }.compactMap { id in all.first { $0.id == id } }.prefix(5)
            if !first.isEmpty {
                section("Often used") {
                    ForEach(first) { entry in
                        if entry != first.first { Line() }
                        TickRow(isChosen: chosen.contains(entry.id)) {
                            choose(entry.id)
                        } label: {
                            label(entry)
                        }
                    }
                }
            }
            // The long list waits a moment, so that no row moves under a finger.
            if isLong(all.count), often == nil {
                EmptyView()
            } else if shown.isEmpty {
                Nothing(title: search.isOn ? "Nothing found" : "Nothing here yet")
            } else {
                section(first.isEmpty ? nil : "All") {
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
        }
        .task(id: workspace.version) { if let part { _ = try? await workspace.entries(of: part) } }
        .onAppear { chosen = node.chosen ?? [] }
        .task {
            let found = await editor.often(node)
            if often == nil { often = found }
        }
        .task {
            // It comes at once or not at all.
            try? await Task.sleep(for: .milliseconds(400))
            if often == nil { often = [] }
        }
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

    private func section(_ title: LocalizedStringKey?, @ViewBuilder _ rows: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let title { Text(title).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader) }
            Card(content: rows)
        }
    }

    private func choose(_ value: String?) {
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

/// A place on a still map. A tap opens the map to move it.
struct PlaceInput: View {
    let editor: Editor
    let node: Node
    let label: String
    @State private var opens = false
    @Environment(\.looksForPlace) private var looks
    @Environment(\.photoHasNoPlace) private var photoHasNoPlace

    private var place: CLLocationCoordinate2D? {
        node.latitude.flatMap { latitude in node.longitude.map { CLLocationCoordinate2D(latitude: latitude, longitude: $0) } }
    }

    var body: some View {
        Button {
            hideKeyboard()
            opens = true
        } label: {
            Group {
                if let place {
                    Map(initialPosition: .region(.init(center: place, latitudinalMeters: 600, longitudinalMeters: 600)), interactionModes: []) {
                        Pin(place: place)
                    }
                    .id("\(place.latitude) \(place.longitude)").allowsHitTesting(false)
                } else {
                    Titled("map-pin", "Choose a place").text(.strong).foregroundStyle(Color.ink).frame(maxWidth: .infinity, maxHeight: .infinity).background(
                        Color.surface)
                }
            }
            .frame(height: place == nil ? 56 : 180)
            .clipShape(.rect(cornerRadius: 10))
            .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.lineStrong) }
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(Text(verbatim: label))
        .sheet(isPresented: $opens) { PlaceSheet(editor: editor, node: node, label: label, place: place) }
        if place == nil, !node.locked {
            if photoHasNoPlace { Help("The photo does not say where it was taken.") }
            if looks == true {
                HStack(spacing: 8) {
                    ProgressView().controlSize(.small)
                    Help("Looking for your location…")
                }
            } else {
                HereButton(title: "Use my location") { here in
                    editor.setPlace(node, latitude: here.coordinate.latitude, longitude: here.coordinate.longitude)
                }
            }
            if looks == false, let problem = Whereabouts.shared.problem { LocationProblem(problem: problem) }
        } else if let place, let blur = Whereabouts.shared.blur(of: Place(place)) {
            Help("The location can be wrong by \(EntrySearch.words(blur)). Tap the map to correct it.")
        }
    }
}

extension EnvironmentValues {
    /// The phone looks for the place of a new entry; false when it has finished, and nil when nobody asked.
    @Entry var looksForPlace: Bool?
    /// The new entry started with a photo that has no place.
    @Entry var photoHasNoPlace = false
}

private struct Pin: MapContent {
    let place: CLLocationCoordinate2D
    var body: some MapContent {
        Annotation(coordinate: place, anchor: .bottom) {
            Icon("map-pin", 20).foregroundStyle(Color.onMalachite).padding(8).background(Color.malachite, in: .circle)
        } label: {
            Text(verbatim: "")
        }
    }
}

/// The map with a search for an address. Done writes the place.
private struct PlaceSheet: View {
    let editor: Editor
    let node: Node
    let label: String
    @State var place: CLLocationCoordinate2D?
    @State private var camera = MapCameraPosition.automatic
    @State private var search = ""
    @State private var found: [MKMapItem] = []
    @State private var isEmpty = false
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Sheet {
            MapReader { map in
                Map(position: $camera) { if let place { Pin(place: place) } }
                    .onTapGesture { point in if let new = map.convert(point, from: .local) { place = new } }
            }
            .ignoresSafeArea(edges: .bottom)
            .safeAreaInset(edge: .top, spacing: 0) {
                VStack(alignment: .leading, spacing: 8) {
                    SearchInput(text: $search, prompt: "Search for an address").onSubmit { find() }
                    if isEmpty { Help("Nothing found") }
                    if found.isEmpty {
                        HereButton(title: "Use my location") { choose($0.coordinate) }
                        Help("Tap the map to move the place.")
                    } else {
                        Card {
                            ForEach(found.prefix(4), id: \.self) { item in
                                if item != found.first { Line() }
                                Button {
                                    hideKeyboard()
                                    choose(item.placemark.coordinate)
                                    found = []
                                } label: {
                                    VStack(alignment: .leading, spacing: 1) {
                                        Text(verbatim: item.name ?? "").text(.body).foregroundStyle(Color.ink)
                                        if let address = item.placemark.title { Help(verbatim: address) }
                                    }
                                    .multilineTextAlignment(.leading)
                                }
                                .buttonStyle(RowButton())
                            }
                        }
                    }
                }
                .padding(16).background(Color.ground)
            }
            .navigationTitle(label).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                if !node.required, node.latitude != nil {
                    ToolbarItem(placement: .topBarTrailing) {
                        Button("Clear") {
                            editor.set(node, nil)
                            dismiss()
                        }
                    }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") {
                        if let place { editor.setPlace(node, latitude: place.latitude, longitude: place.longitude) }
                        dismiss()
                    }.disabled(place == nil)
                }
            }
        }
        .interactiveDismissDisabled()
        .onAppear {
            if let place {
                camera = region(place)
            } else {
                camera = .region(.init(center: .init(latitude: 47.37, longitude: 8.54), latitudinalMeters: 200_000, longitudinalMeters: 200_000))
            }
        }
        .onChange(of: search) {
            if search.isEmpty {
                found = []
                isEmpty = false
            }
        }
    }

    private func region(_ place: CLLocationCoordinate2D) -> MapCameraPosition { .region(.init(center: place, latitudinalMeters: 600, longitudinalMeters: 600)) }

    private func choose(_ new: CLLocationCoordinate2D) {
        place = new
        withAnimation { camera = region(new) }
    }

    private func find() {
        let request = MKLocalSearch.Request()
        request.naturalLanguageQuery = search
        if let place { request.region = .init(center: place, latitudinalMeters: 100_000, longitudinalMeters: 100_000) }
        Task {
            found = (try? await MKLocalSearch(request: request).start())?.mapItems ?? []
            isEmpty = found.isEmpty
            if found.count == 1 {
                choose(found[0].placemark.coordinate)
                found = []
            }
        }
    }
}
