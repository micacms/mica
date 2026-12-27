import MicaContent
import SwiftUI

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
