import MicaContent
import SwiftUI

struct NumberInput: View {
    let editor: Editor
    let node: Node
    /// Next to the title of a row, as the date of iOS stands there.
    var isSmall = false
    @State private var text = ""
    @FocusState private var isActive: Bool
    @Environment(\.goesOn) private var goesOn

    var body: some View {
        HStack(spacing: 6) {
            TextField(text: $text, prompt: Text(verbatim: node.required && !isSmall ? String(localized: "Required") : "").foregroundStyle(Color.placeholder)) {
                Text(verbatim: node.label)
            }
            .keyboardType(node.positive == true ? (node.integer == true ? .numberPad : .decimalPad) : .numbersAndPunctuation)
            .focused($isActive)
            .monospacedDigit()
            .multilineTextAlignment(isSmall ? .trailing : .leading)
            .accessibilityLabel(Text(verbatim: node.unit.map { "\(node.label), \($0)" } ?? node.label))
            if let unit = node.unit { Text(verbatim: unit).foregroundStyle(Color.inkSubtle).lineLimit(1).accessibilityHidden(true) }
        }
        .padding(.horizontal, isSmall ? 12 : 0).padding(.vertical, isSmall ? 6 : 0)
        .background(isSmall ? Color.ground : .clear, in: .capsule).contentShape(.rect)
        .onTapGesture { isActive = true }
        .task { if goesOn != nil, node.number == nil { await focusSoon { isActive = true } } }
        .onAppear { show() }
        .onChange(of: node.number) { if !isActive { show() } }
        .onChange(of: isActive) { if !isActive, node.number != nil { show() } }
        .onChange(of: text) { _, now in
            guard isActive else { return }
            let clean = now.trimmingCharacters(in: .whitespaces)
            // A text that is not a number stays, so that the form can say so.
            if clean.isEmpty { editor.set(node, nil) } else { editor.set(node, TypedNumber.read(clean) ?? clean) }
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
    /// The calendar is in the page itself, and does not open from a small date.
    var isOpen = false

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

    var body: some View {
        if isOpen {
            picker.datePickerStyle(.graphical).labelsHidden()
        } else {
            LabeledContent {
                if date == nil {
                    // A look at an empty date writes nothing.
                    Button("Choose a date", action: takeStart).buttonStyle(.borderless)
                } else {
                    HStack(spacing: 8) {
                        picker.datePickerStyle(.compact).labelsHidden()
                        if !node.required, !node.locked {
                            Button("Clear", systemImage: "xmark.circle.fill") { editor?.set(node, nil) }
                                .labelStyle(.iconOnly).buttonStyle(.borderless).tint(.secondary)
                        }
                    }
                }
            } label: {
                Text(verbatim: label)
            }
        }
    }

    private var picker: some View {
        DatePicker(selection: Binding(get: { date ?? start }, set: write), in: limits, displayedComponents: withTime ? [.date, .hourAndMinute] : .date) {
            Text(verbatim: label)
        }.tint(Color.malachite)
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
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: label)
                if let text = node.text { Text(verbatim: text).font(.footnote.monospaced()).foregroundStyle(Color.inkSubtle) }
            }
        }
        if let presets = node.options, !presets.isEmpty {
            Flow(gap: 4) {
                ForEach(presets, id: \.value) { preset in
                    let isChosen = preset.value.lowercased() == node.text?.lowercased()
                    Button {
                        editor.set(node, preset.value)
                    } label: {
                        Circle().fill(Color(uiColor: UIColor(hex: number(preset.value) ?? 0))).strokeBorder(Color.line).frame(width: 30, height: 30)
                            .padding(7).overlay { if isChosen { Circle().strokeBorder(Color.malachite, lineWidth: 2).padding(3) } }.contentShape(.rect)
                    }
                    .buttonStyle(.borderless).accessibilityLabel(Text(verbatim: preset.label)).accessibilityAddTraits(isChosen ? .isSelected : [])
                }
            }.padding(.horizontal, -7)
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
