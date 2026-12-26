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

/// A page: its header stays in view, and the content scrolls under it.
struct Page<Header: View, Content: View>: View {
    let title: String
    @ViewBuilder let header: Header
    @ViewBuilder let content: Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) { content }.padding(16).frame(maxWidth: 720).frame(maxWidth: .infinity)
        }
        .background(Color.ground)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .top, spacing: 0) {
            VStack(spacing: 0) { header; Line() }.background(Color.surface.ignoresSafeArea(edges: .top))
        }
        // The page has its own title. The bar needs the name for the way back.
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar { ToolbarItem(placement: .principal) { Color.clear.frame(width: 1, height: 1).accessibilityHidden(true) } }
    }
}

struct PageHeader<Below: View, Side: View>: View {
    let title: String
    @ViewBuilder var below: Below
    @ViewBuilder var side: Side

    var body: some View {
        HStack(alignment: .center, spacing: 12) {
            VStack(alignment: .leading, spacing: 4) {
                Text(verbatim: title).text(.title).foregroundStyle(Color.ink).lineLimit(2).accessibilityAddTraits(.isHeader)
                below
            }
            Spacer(minLength: 0)
            side
        }
        .padding(.horizontal, 16).padding(.vertical, 12)
    }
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
    @FocusState private var isActive: Bool

    var body: some View {
        TextField(text: $text, prompt: Text(verbatim: prompt ?? "").foregroundStyle(Color.inkSubtle), axis: .vertical) { Text(verbatim: label) }
            .text(style)
            .lineLimit(lines)
            .focused($isActive)
            .inputFrame(isActive: isActive, isWrong: isWrong)
            .onTapGesture { isActive = true }
    }
}

struct SearchInput: View {
    @Binding var text: String
    @FocusState private var isActive: Bool
    var body: some View {
        HStack(spacing: 8) {
            Icon("search").foregroundStyle(Color.inkSubtle)
            TextField(text: $text, prompt: Text("Search").foregroundStyle(Color.inkSubtle)) { Text("Search") }.text(.body).focused($isActive).autocorrectionDisabled()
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

struct RowTool: View {
    let icon: String, name: LocalizedStringKey
    var isOff = false
    let action: () -> Void

    var body: some View {
        Button(action: action) { Icon(icon, 20).frame(width: 40, height: 44).contentShape(.rect) }
            .foregroundStyle(Color.inkMuted).opacity(isOff ? 0.3 : 1).disabled(isOff).accessibilityLabel(name)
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
            Text(text).lineLimit(1)
        }
        .text(.label).foregroundStyle(Color.ink)
        .padding(.leading, 8).padding(.trailing, 10).padding(.vertical, 2)
        .background(ground, in: .capsule)
        .layoutPriority(1)
        .accessibilityElement(children: .combine)
    }

    private var dot: Color { switch kind { case .draft: .glint; case .success: .malachite; case .error: .danger; case .busy: .inkSubtle } }
    private var ground: Color { switch kind { case .success: .malachiteSoft; case .error: .dangerSoft; default: .sidebar } }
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
