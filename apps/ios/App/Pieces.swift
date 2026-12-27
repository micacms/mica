import SwiftUI

// The pieces of the Mica editor, as packages/editor-ui/src/style.css describes them.

/// A Lucide icon.
struct Icon: View {
    let name: String
    @ScaledMetric private var size: CGFloat

    init(_ name: String, _ size: CGFloat = 16) {
        self.name = name
        _size = ScaledMetric(wrappedValue: size, relativeTo: .body)
    }

    var body: some View { Image(decorative: name).resizable().frame(width: size, height: size) }
}

/// A page below the bar of iOS: first what the page says about itself, then its content.
struct Page<Intro: View, Content: View>: View {
    let title: String
    var isLarge = false
    @ViewBuilder let intro: Intro
    @ViewBuilder let content: Content
    @Environment(Shell.self) private var shell: Shell?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) { intro; content }
                .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24).frame(maxWidth: 720).frame(maxWidth: .infinity)
        }
        .background(Color.ground)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) { if let step = shell?.step, step.isValid() { StepBack(step: step) { shell?.takeBack() } } }
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(isLarge ? .large : .inline)
    }
}

extension Page where Intro == EmptyView {
    init(title: String, isLarge: Bool = false, @ViewBuilder content: () -> Content) { self.init(title: title, isLarge: isLarge, intro: { EmptyView() }, content: content) }
}

/// What belongs to the whole app: the tab that shows, and the last thing that somebody deleted.
@MainActor @Observable
final class Shell {
    enum Tab { case content, images, publish }
    struct Step: Identifiable {
        let id = UUID()
        let text: String
        /// False as soon as something else changed that the way back needs.
        let isValid: () -> Bool
        let back: () -> Void
    }

    var tab = Tab.content
    private(set) var step: Step?

    /// Offers the way back for a few seconds.
    func offer(_ text: String, while isValid: @escaping () -> Bool = { true }, _ back: @escaping () -> Void) {
        let new = Step(text: text, isValid: isValid, back: back)
        withAnimation(.easeOut(duration: 0.2)) { step = new }
        UIAccessibility.post(notification: .announcement, argument: text)
        Task {
            // VoiceOver needs time to come to the button.
            try? await Task.sleep(for: .seconds(UIAccessibility.isVoiceOverRunning ? 20 : 6))
            if step?.id == new.id { withAnimation(.easeOut(duration: 0.2)) { step = nil } }
        }
    }

    func takeBack() {
        let last = step
        withdraw()
        if last?.isValid() == true { last?.back() }
    }

    func withdraw() { if step != nil { withAnimation(.easeOut(duration: 0.2)) { step = nil } } }
}

private struct StepBack: View {
    let step: Shell.Step
    let back: () -> Void
    var body: some View {
        HStack(spacing: 8) {
            Text(verbatim: step.text).text(.label).foregroundStyle(Color.onBar).lineLimit(2)
            Spacer(minLength: 0)
            Button("Undo", action: back).text(.label).foregroundStyle(Color.glint).frame(minHeight: 44).padding(.horizontal, 8).contentShape(.rect)
        }
        .padding(.leading, 16).padding(.trailing, 8).padding(.vertical, 2)
        .background(Color.bar, in: .rect(cornerRadius: 14))
        .padding(.horizontal, 16).padding(.bottom, 8).frame(maxWidth: 560)
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }
}

/// A sheet with the bar of iOS: Cancel on the left, and Done on the right.
struct Sheet<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View { NavigationStack { content }.tint(Color.malachite) }
}

struct Line: View { var body: some View { Rectangle().fill(Color.line).frame(height: 1) } }

/// A panel with a border and no shadow.
struct Card<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 0) { content }
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(Color.surface)
            .clipShape(.rect(cornerRadius: 10))
            .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.line) }
    }
}

struct Help: View {
    let text: Text
    init(_ key: LocalizedStringKey) { text = Text(key) }
    init(verbatim: String) { text = Text(verbatim: verbatim) }
    var body: some View { text.text(.help).foregroundStyle(Color.inkSubtle).fixedSize(horizontal: false, vertical: true) }
}

struct Issue: View {
    let text: String
    var body: some View { Text(verbatim: text).text(.help).foregroundStyle(Color.danger).fixedSize(horizontal: false, vertical: true) }
}

/// A field: its label, its control, and what helps or is wrong.
struct Field<Control: View>: View {
    let label: String
    var required = false
    var help: String?
    var issue: String?
    @ViewBuilder let control: Control

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            FieldLabel(label: label, required: required)
            control
            if let issue { Issue(text: issue) }
            if let help { Help(verbatim: help) }
        }
    }
}

struct FieldLabel: View {
    let label: String
    var required = false
    var style = TextStyle.label
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text(verbatim: label).foregroundStyle(Color.ink)
            if required { Text(verbatim: "*").foregroundStyle(Color.danger).accessibilityLabel("required") }
        }
        .text(style)
        .accessibilityElement(children: .combine)
    }
}

private struct InputFrame: ViewModifier {
    let isActive: Bool, isWrong: Bool
    @Environment(\.isEnabled) private var isEnabled

    func body(content: Content) -> some View {
        content
            .foregroundStyle(isEnabled ? Color.ink : .inkSubtle)
            .padding(.horizontal, 12).padding(.vertical, 9)
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .background(isEnabled ? Color.surface : .sidebar, in: .rect(cornerRadius: 6))
            .overlay {
                RoundedRectangle(cornerRadius: 6).strokeBorder(isWrong ? Color.danger : .lineStrong)
                if isActive { RoundedRectangle(cornerRadius: 9).strokeBorder(Color.strata, lineWidth: 2).padding(-4) }
            }
            .contentShape(.rect)
    }
}

extension View {
    func inputFrame(isActive: Bool = false, isWrong: Bool = false) -> some View { modifier(InputFrame(isActive: isActive, isWrong: isWrong)) }
}

/// A line of text, or several, in the frame of an input.
struct TextInput: View {
    @Binding var text: String
    let label: String
    var prompt: String?
    var style = TextStyle.body
    var lines: ClosedRange<Int> = 1...6
    var isWrong = false
    /// Return goes to the next field, and not to a new line.
    var isLine = false
    @State private var typed: String
    /// What this input gave away while a person types: an answer that comes late must not replace newer letters.
    @State private var sent = Sent()
    private final class Sent { var texts: Set<String> = [] }
    @FocusState private var isActive: Bool
    @Environment(\.goesOn) private var goesOn

    init(text: Binding<String>, label: String, prompt: String? = nil, style: TextStyle = .body, lines: ClosedRange<Int> = 1...6, isWrong: Bool = false, isLine: Bool = false) {
        _text = text
        self.label = label
        self.prompt = prompt
        self.style = style
        self.lines = lines
        self.isWrong = isWrong
        self.isLine = isLine
        _typed = State(initialValue: text.wrappedValue)
    }

    var body: some View {
        TextField(text: $typed, prompt: Text(verbatim: prompt ?? "").foregroundStyle(Color.inkSubtle), axis: .vertical) { Text(verbatim: label) }
            .text(style)
            .lineLimit(lines)
            .focused($isActive)
            .submitLabel(isLine ? .next : .return)
            .inputFrame(isActive: isActive, isWrong: isWrong)
            .onTapGesture { isActive = true }
            .task { if goesOn != nil, text.isEmpty { await focusSoon { isActive = true } } }
            .onChange(of: typed) { _, now in
                if isLine, now.contains(where: \.isNewline) {
                    let plain = now.filter { !$0.isNewline }
                    // Return alone, in any place; the keyboard can also correct the last word with it.
                    let isReturn = plain == text || now.count == plain.count + 1 && now.last?.isNewline == true
                    typed = isReturn ? plain : now.split(whereSeparator: \.isNewline).joined(separator: " ")
                    // The text without the new line goes to the form first.
                    if isReturn { if let goesOn { Task { goesOn() } } else { moveFocus(1) } }
                } else if now != text {
                    sent.texts.insert(now)
                    text = now
                }
            }
            .onChange(of: text) { _, now in if now != typed, !(isActive && sent.texts.contains(now)) { typed = now } }
            .onChange(of: isActive) {
                sent.texts = []
                if !isActive, typed != text { typed = text }
            }
    }
}

struct SearchInput: View {
    @Binding var text: String
    var prompt: LocalizedStringKey = "Search"
    @FocusState private var isActive: Bool
    var body: some View {
        HStack(spacing: 8) {
            Icon("search").foregroundStyle(Color.inkSubtle)
            TextField(text: $text, prompt: Text(prompt).foregroundStyle(Color.inkSubtle)) { Text(prompt) }.text(.body).submitLabel(.search).focused($isActive).autocorrectionDisabled()
            if !text.isEmpty { Button { text = "" } label: { Icon("x") }.foregroundStyle(Color.inkSubtle).accessibilityLabel("Clear") }
        }
        .inputFrame(isActive: isActive)
    }
}

struct MicaButton: ButtonStyle {
    enum Kind { case primary, secondary, ghost, danger }
    var kind = Kind.secondary
    var isWide = false
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .text(.strong)
            .foregroundStyle(kind == .primary ? Color.onMalachite : kind == .danger ? .danger : .ink)
            .padding(.horizontal, kind == .ghost ? 10 : 16)
            .frame(maxWidth: isWide ? .infinity : nil, minHeight: 44)
            .background(kind == .primary ? Color.malachite : kind == .ghost ? .clear : .surface, in: .rect(cornerRadius: 10))
            .overlay { if kind == .secondary || kind == .danger { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.lineStrong) } }
            .contentShape(.rect)
            .opacity(!isEnabled ? 0.4 : configuration.isPressed ? 0.7 : 1)
    }
}

/// An icon with its word, as a button shows them.
struct Titled: View {
    let icon: String
    let text: Text
    init(_ icon: String, _ key: LocalizedStringKey) { self.icon = icon; text = Text(key) }
    init(_ icon: String, verbatim: String) { self.icon = icon; text = Text(verbatim: verbatim) }
    var body: some View { HStack(spacing: 8) { Icon(icon); text } }
}

/// A row that opens something.
struct RowButton: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            .padding(.horizontal, 16).padding(.vertical, 8)
            .background(configuration.isPressed ? Color.ground : .clear)
            .contentShape(.rect)
    }
}

struct Chevron: View { var body: some View { Icon("chevron-right").foregroundStyle(Color.inkSubtle) } }

/// A state as a word with a dot: the word carries the meaning.
struct StatusPill: View {
    enum Kind { case draft, success, error, busy }
    let kind: Kind
    let text: LocalizedStringKey

    var body: some View {
        HStack(spacing: 8) {
            Circle().fill(dot).frame(width: 8, height: 8).overlay { if kind == .draft { Circle().strokeBorder(Color.onGlint) } }
            Text(text).fixedSize(horizontal: false, vertical: true)
        }
        .text(.label).foregroundStyle(Color.ink)
        .padding(.leading, 8).padding(.trailing, 10).padding(.vertical, 2)
        .background(ground, in: .rect(cornerRadius: 12))
        .accessibilityElement(children: .combine)
    }

    private var dot: Color { switch kind { case .draft: .glint; case .success: .malachite; case .error: .danger; case .busy: .inkSubtle } }
    private var ground: Color { switch kind { case .success: .malachiteSoft; case .error: .dangerSoft; case .draft: .glintSoft; case .busy: .line.opacity(0.6) } }
}

/// A number in a small round pill.
struct Count: View {
    let number: Int
    var isWrong = false
    var body: some View {
        Text(verbatim: "\(number)").text(.label).monospacedDigit()
            .foregroundStyle(isWrong ? Color.surface : .onGlint)
            .padding(.horizontal, 6).frame(minWidth: 20, minHeight: 20)
            .background(isWrong ? Color.danger : .glint, in: .capsule)
    }
}

struct Notice<Action: View>: View {
    enum Kind { case success, warning, error }
    let kind: Kind
    let text: Text
    var detail: String?
    @ViewBuilder var action: Action
    @State private var showsDetail = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                Icon(kind == .success ? "circle-check" : "triangle-alert", 20)
                text.text(.body).foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true)
            }
            action
            if let detail {
                Button { showsDetail.toggle() } label: { HStack(spacing: 6) { Icon("chevron-down").rotationEffect(.degrees(showsDetail ? 180 : 0)); Text("Details") } }
                    .text(.label).foregroundStyle(Color.inkMuted).frame(minHeight: 28)
                if showsDetail { Text(verbatim: detail).text(.code).foregroundStyle(Color.ink).textSelection(.enabled) }
            }
        }
        .foregroundStyle(kind == .success ? Color.malachite : kind == .error ? .danger : .ink)
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(kind == .success ? Color.malachiteSoft : kind == .error ? .dangerSoft : .glintSoft, in: .rect(cornerRadius: 10))
    }
}

extension Notice where Action == EmptyView {
    init(kind: Kind, text: Text, detail: String? = nil) { self.init(kind: kind, text: text, detail: detail) { EmptyView() } }
}

/// What a page says when it has nothing to show.
struct Nothing: View {
    let title: LocalizedStringKey
    var message: LocalizedStringKey?
    var body: some View {
        Card {
            VStack(spacing: 6) {
                Text(title).text(.strong).foregroundStyle(Color.ink)
                if let message { Text(message).text(.body).foregroundStyle(Color.inkSubtle) }
            }
            .multilineTextAlignment(.center).padding(32).frame(maxWidth: .infinity)
        }
    }
}

/// What a computer reads, such as a key.
struct CodeBox: View {
    let text: String
    var body: some View {
        Text(verbatim: text).text(.code).foregroundStyle(Color.ink).textSelection(.enabled).padding(12)
            .frame(maxWidth: .infinity, alignment: .leading).background(Color.strataSoft, in: .rect(cornerRadius: 6))
    }
}

/// Puts small pieces next to each other, and into the next line when the line is full.
struct Flow: Layout {
    var gap: CGFloat = 6

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize { places(proposal.width ?? .infinity, subviews).size }
    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        for (view, place) in zip(subviews, places(bounds.width, subviews).points) {
            view.place(at: CGPoint(x: bounds.minX + place.x, y: bounds.minY + place.y), proposal: ProposedViewSize(width: min(bounds.width, view.sizeThatFits(.unspecified).width), height: nil))
        }
    }

    private func places(_ width: CGFloat, _ views: Subviews) -> (points: [CGPoint], size: CGSize) {
        var points: [CGPoint] = [], x: CGFloat = 0, y: CGFloat = 0, height: CGFloat = 0, widest: CGFloat = 0
        for view in views {
            let size = view.sizeThatFits(.unspecified)
            if x > 0, x + size.width > width { x = 0; y += height + gap; height = 0 }
            points.append(CGPoint(x: x, y: y))
            x += size.width + gap
            height = max(height, size.height)
            widest = max(widest, x - gap)
        }
        return (points, CGSize(width: min(widest, width), height: y + height))
    }
}

struct Chip: View {
    let text: String
    var body: some View {
        Text(verbatim: text).text(.body).foregroundStyle(Color.ink).lineLimit(1).padding(.horizontal, 8).padding(.vertical, 2)
            .background(Color.ground, in: .rect(cornerRadius: 6)).overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Color.line) }
    }
}

@MainActor func hideKeyboard() { UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil) }

/// Something is on its way. It shows only after a moment, so that a quick answer does not flicker.
struct Waiting: View {
    @State private var isSlow = false
    var body: some View {
        ProgressView().opacity(isSlow ? 1 : 0).frame(maxWidth: .infinity)
            .task { try? await Task.sleep(for: .milliseconds(300)); isSlow = true }
    }
}

/// The next or the last input on the screen. A form does not know its inputs: they come from the model.
/// `canScroll`: a long list has only the inputs near the screen, so the page moves first when the next one is far away.
@MainActor func moveFocus(_ step: Int, canScroll: Bool = true) {
    func inputs(_ view: UIView) -> [UIView] {
        guard !view.isHidden, view.alpha > 0, view.isUserInteractionEnabled else { return [] }
        if let text = view as? UITextView { return text.isEditable ? [text] : [] }
        return view is UITextField ? [view] : view.subviews.flatMap(inputs)
    }
    guard let window = UIApplication.shared.connectedScenes.compactMap({ ($0 as? UIWindowScene)?.keyWindow }).first else { return }
    // A sheet keeps the screen below it in the window.
    var top = window.rootViewController
    while let next = top?.presentedViewController, !next.isBeingDismissed { top = next }
    guard let view = top?.view else { return }
    let all = inputs(view).map { (view: $0, place: $0.convert(CGPoint.zero, to: nil)) }.sorted { ($0.place.y, $0.place.x) < ($1.place.y, $1.place.x) }.map(\.view)
    guard let now = all.firstIndex(where: \.isFirstResponder) else { return hideKeyboard() }
    let next = all.indices.contains(now + step) ? all[now + step] : nil
    let way = next.map { abs($0.convert(CGPoint.zero, to: all[now]).y) } ?? .infinity
    if canScroll, way > 400, let page = sequence(first: all[now], next: \.superview).lazy.compactMap({ $0 as? UIScrollView }).first(where: { !($0 is UITextView) }) {
        let field = all[now].convert(all[now].bounds, to: page), inset = page.adjustedContentInset
        let last = max(-inset.top, page.contentSize.height + inset.bottom - page.bounds.height)
        let y = min(max(step > 0 ? field.minY - inset.top - 16 : field.maxY + inset.bottom + 16 - page.bounds.height, -inset.top), last)
        if abs(y - page.contentOffset.y) > 1 {
            page.contentOffset.y = y
            Task { try? await Task.sleep(for: .milliseconds(50)); moveFocus(step, canScroll: false) }
            return
        }
    }
    guard let next else { return hideKeyboard() }
    next.becomeFirstResponder()
}

/// The buttons over the keyboard in a form.
/// The keyboard comes when the new screen is in its place: iOS does not take it before.
@MainActor func focusSoon(_ focus: () -> Void) async {
    try? await Task.sleep(for: .milliseconds(500))
    if !Task.isCancelled { focus() }
}

struct KeyboardBar: ToolbarContent {
    var body: some ToolbarContent {
        ToolbarItemGroup(placement: .keyboard) {
            Button { moveFocus(-1) } label: { Image(systemName: "chevron.up") }.accessibilityLabel("Previous field")
            Button { moveFocus(1) } label: { Image(systemName: "chevron.down") }.accessibilityLabel("Next field")
            Spacer()
            Button("Done", action: hideKeyboard).text(.strong)
        }
    }
}
