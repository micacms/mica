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

    var body: some View {
        Group {
            if node.kind == "boolean" {
                VStack(alignment: .leading, spacing: 6) {
                    Toggle(isOn: Binding(get: { node.on ?? false }, set: { editor.set(node, $0) })) { FieldLabel(label: label, required: node.required) }.tint(Color.malachite).frame(minHeight: 44)
                    if let issue = node.issue { Issue(text: issue) }
                    if let help { Help(verbatim: help) }
                }
            } else { Field(label: label, required: node.required, help: help, issue: node.issue) { control } }
        }
        .disabled(node.locked)
    }

    @ViewBuilder private var control: some View {
        switch node.kind {
        case "text": input()
        case "email": input().keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "url": input().keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "id": input(.code).textInputAutocapitalization(.never).autocorrectionDisabled()
        case "textarea": input(lines: 3...12)
        case "richText":
            if let (text, blocks) = editor.richText(node) {
                NavigationLink { RichTextScreen(workspace: workspace, editor: editor, node: node, label: label, text: text, blocks: blocks) } label: {
                    HStack(alignment: .top, spacing: 8) {
                        if let plain = node.plain, !plain.isEmpty { Text(verbatim: plain).text(.body).lineLimit(8).multilineTextAlignment(.leading) } else { Text("Write a text").text(.body).foregroundStyle(Color.inkSubtle) }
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
        case "number": NumberInput(editor: editor, node: node)
        case "date": DateInput(editor: editor, node: node, label: label)
        case "color": ColorInput(editor: editor, node: node, label: label)
        case "select", "relation": ChoiceInput(editor: editor, node: node, label: label)
        case "tags":
            NavigationLink { TagsScreen(editor: editor, node: node, label: label) } label: { ChipsFrame(texts: node.chosen ?? [], empty: "New tag", isWrong: node.issue != nil) }.buttonStyle(.plain)
        case "location": PlaceInput(editor: editor, node: node, label: label)
        case "media": PhotosInput(workspace: workspace, editor: editor, node: node)
        default: Text("This app cannot change this field yet.").text(.body).inputFrame().disabled(true)
        }
    }

    private func input(_ style: TextStyle = .body, lines: ClosedRange<Int> = 1...6) -> some View {
        TextInput(text: Binding(get: { node.text ?? "" }, set: { editor.set(node, $0) }), label: label, prompt: node.placeholder, style: style, lines: lines, isWrong: node.issue != nil)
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
        text = node.number.map { $0.formatted(.number.grouping(.never).precision(.fractionLength(0...10)).locale(Locale(identifier: "en"))) } ?? ""
    }
}

struct DateInput: View {
    let editor: Editor
    let node: Node
    let label: String
    @State private var opens = false

    private var withTime: Bool { node.withTime == true }
    private var date: Date? {
        guard let text = node.text else { return nil }
        if withTime { return Self.moment.date(from: text) }
        return try? Date(text, strategy: Self.day)
    }
    /// A calendar day has no time zone: the day here is the day that the website shows.
    private static var day: Date.ISO8601FormatStyle { Date.ISO8601FormatStyle(timeZone: .current).year().month().day() }
    /// A moment has its offset, such as `2026-12-25T18:00:00+01:00`.
    private static var moment: ISO8601DateFormatter {
        let format = ISO8601DateFormatter()
        format.timeZone = .current
        return format
    }

    var body: some View {
        Button { hideKeyboard(); if date == nil { write(.now) }; opens = true } label: {
            HStack(spacing: 8) {
                if let date { Text(verbatim: date.formatted(date: .long, time: withTime ? .shortened : .omitted)).text(.body) } else { Text("Choose a date").text(.body).foregroundStyle(Color.inkSubtle) }
                Spacer(minLength: 0)
                Icon("calendar").foregroundStyle(Color.inkSubtle)
            }
            .inputFrame(isActive: opens, isWrong: node.issue != nil)
        }
        .buttonStyle(.plain)
        .sheet(isPresented: $opens) {
            VStack(spacing: 0) {
                PageHeader(title: label) {} side: {
                    if !node.required { Button("Clear") { editor.set(node, nil); opens = false }.buttonStyle(MicaButton(kind: .ghost)) }
                    Button("Done") { opens = false }.buttonStyle(MicaButton())
                }
                Line()
                DatePicker(selection: Binding(get: { date ?? .now }, set: write), displayedComponents: withTime ? [.date, .hourAndMinute] : .date) { Text(verbatim: label) }
                    .datePickerStyle(.graphical).labelsHidden().tint(Color.malachite).padding(16)
                Spacer(minLength: 0)
            }
            .background(Color.surface.ignoresSafeArea())
            .presentationDetents([.height(withTime ? 520 : 470), .large])
        }
    }

    private func write(_ date: Date) {
        editor.set(node, withTime ? Self.moment.string(from: date) : date.formatted(Self.day))
    }
}

struct ColorInput: View {
    let editor: Editor
    let node: Node
    let label: String

    var body: some View {
        ColorPicker(selection: Binding(get: { Color(uiColor: UIColor(hex: number(node.text) ?? 0xFFFFFF)) }, set: { editor.set(node, hex($0)) }), supportsOpacity: false) {
            Text(verbatim: node.text ?? "").text(.code).accessibilityLabel(Text(verbatim: label))
        }
        .inputFrame(isWrong: node.issue != nil)
        if let presets = node.options, !presets.isEmpty {
            Flow(gap: 8) {
                ForEach(presets, id: \.value) { preset in
                    let isChosen = preset.value.lowercased() == node.text?.lowercased()
                    Button { editor.set(node, preset.value) } label: {
                        RoundedRectangle(cornerRadius: 6).fill(Color(uiColor: UIColor(hex: number(preset.value) ?? 0))).strokeBorder(Color.lineStrong).frame(width: 36, height: 36)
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
    let editor: Editor
    let node: Node
    let label: String

    var body: some View {
        let options = node.options ?? [], chosen = node.chosen ?? []
        let name = { (one: String) in options.first { $0.value == one }?.label ?? one }
        if node.multiple == true {
            NavigationLink { ChoicesScreen(editor: editor, node: node, label: label) } label: { ChipsFrame(texts: chosen.map(name), empty: "None", isWrong: node.issue != nil) }.buttonStyle(.plain)
        } else {
            Menu {
                Picker(selection: Binding(get: { chosen.first }, set: { editor.set(node, $0) })) {
                    if !node.required || chosen.isEmpty { Text("None").tag(String?.none) }
                    ForEach(options, id: \.value) { Text(verbatim: $0.label).tag(Optional($0.value)) }
                    // A value that the model does not offer stays until somebody changes it.
                    if let one = chosen.first, !options.contains(where: { $0.value == one }) { Text(verbatim: one).tag(Optional(one)) }
                } label: { Text(verbatim: label) }
                .pickerStyle(.inline)
            } label: {
                HStack(spacing: 8) {
                    if let one = chosen.first { Text(verbatim: name(one)).text(.body) } else { Text("None").text(.body).foregroundStyle(Color.inkSubtle) }
                    Spacer(minLength: 0)
                    Icon("chevron-down").foregroundStyle(Color.inkSubtle)
                }
                .multilineTextAlignment(.leading)
                .inputFrame(isWrong: node.issue != nil)
            }
            .buttonStyle(.plain)
        }
    }
}

struct ChoicesScreen: View {
    let editor: Editor
    let node: Node
    let label: String
    @State private var chosen: [String] = []
    @State private var search = ""

    var body: some View {
        let all = node.options ?? [], shown = all.filter { search.isEmpty || $0.label.localizedStandardContains(search) }
        Page(title: label) { PageHeader(title: label) {} side: {} } content: {
            if all.count > 7 { SearchInput(text: $search) }
            if shown.isEmpty { Nothing(title: "Nothing found") } else {
                Card {
                    ForEach(shown, id: \.value) { option in
                        if option != shown.first { Line() }
                        let isChosen = chosen.contains(option.value)
                        Button {
                            if isChosen { chosen.removeAll { $0 == option.value } } else { chosen.append(option.value) }
                            editor.set(node, chosen)
                        } label: {
                            HStack(spacing: 12) { Text(verbatim: option.label).text(.body).foregroundStyle(Color.ink); Spacer(minLength: 0); if isChosen { Icon("check", 20).foregroundStyle(Color.malachite) } }
                        }
                        .buttonStyle(RowButton()).accessibilityAddTraits(isChosen ? .isSelected : [])
                    }
                }
            }
        }
        .onAppear { chosen = node.chosen ?? [] }
    }
}

struct TagsScreen: View {
    let editor: Editor
    let node: Node
    let label: String
    @State private var tags: [String] = []
    @State private var new = ""
    @FocusState private var isActive: Bool

    var body: some View {
        Page(title: label) { PageHeader(title: label) {} side: {} } content: {
            TextField(text: $new, prompt: Text("New tag").foregroundStyle(Color.inkSubtle)) { Text("New tag") }
                .text(.body).focused($isActive).submitLabel(.done).inputFrame(isActive: isActive).onSubmit { add(new); new = "" }
            if !tags.isEmpty {
                Card {
                    ForEach(tags, id: \.self) { tag in
                        if tag != tags.first { Line() }
                        HStack {
                            Text(verbatim: tag).text(.body).foregroundStyle(Color.ink)
                            Spacer(minLength: 0)
                            Button { tags.removeAll { $0 == tag }; editor.set(node, tags) } label: { Icon("x", 20).foregroundStyle(Color.inkMuted).frame(width: 44, height: 44).contentShape(.rect) }.accessibilityLabel("Remove")
                        }
                        .padding(.leading, 16).padding(.trailing, 4).padding(.vertical, 4)
                    }
                }
            }
            let more = (node.options ?? []).filter { !tags.contains($0.value) }
            if !more.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Suggestions").text(.label).foregroundStyle(Color.inkSubtle)
                    Flow(gap: 8) { ForEach(more, id: \.value) { tag in Button { add(tag.value) } label: { Titled("plus", verbatim: tag.label) }.buttonStyle(MicaButton()) } }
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

/// A place on the map. A tap moves it.
struct PlaceInput: View {
    let editor: Editor
    let node: Node
    let label: String

    var body: some View {
        let place = node.latitude.flatMap { latitude in node.longitude.map { CLLocationCoordinate2D(latitude: latitude, longitude: $0) } }
        let zurich = CLLocationCoordinate2D(latitude: 47.37, longitude: 8.54)
        MapReader { map in
            Map(initialPosition: .region(.init(center: place ?? zurich, latitudinalMeters: place == nil ? 200_000 : 600, longitudinalMeters: place == nil ? 200_000 : 600))) {
                if let place {
                    Annotation(coordinate: place, anchor: .bottom) {
                        Icon("map-pin", 20).foregroundStyle(Color.onMalachite).padding(8).background(Color.malachite, in: .circle)
                    } label: { Text(verbatim: "") }
                }
            }
            .onTapGesture { point in
                if !node.locked, let new = map.convert(point, from: .local) { editor.setPlace(node, latitude: new.latitude, longitude: new.longitude) }
            }
        }
        .frame(height: 200)
        .clipShape(.rect(cornerRadius: 10))
        .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.lineStrong).allowsHitTesting(false) }
        .accessibilityLabel(Text(verbatim: label))
        HStack {
            Help("Tap the map to move the place.")
            Spacer(minLength: 0)
            if place != nil, !node.required { Button("Clear") { editor.set(node, nil) }.buttonStyle(MicaButton(kind: .ghost)) }
        }
    }
}
