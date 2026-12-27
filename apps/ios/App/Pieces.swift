import MicaContent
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
    @Environment(AppModel.self) private var app: AppModel?
    /// What the open website gets or sends. Its forms wait for that, so each page says why.
    private var work: Work? { shell == nil ? nil : app?.workspace?.work.flatMap { $0.isLong ? $0 : nil } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                intro
                content
            }
            .padding(.horizontal, 16).padding(.top, 8).padding(.bottom, 24).frame(maxWidth: 720).frame(maxWidth: .infinity)
        }
        .background(Color.ground)
        .scrollDismissesKeyboard(.interactively)
        .safeAreaInset(edge: .bottom, spacing: 0) { if let step = shell?.step, step.isValid() { StepBack(step: step) { shell?.takeBack() } } }
        .safeAreaInset(edge: .bottom, spacing: 0) { if let work { WorkInset(work: work, host: app?.website?.address?.host.name) } }
        .animation(.easeOut(duration: 0.2), value: work == nil)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(isLarge ? .large : .inline)
    }
}

extension Page where Intro == EmptyView {
    init(title: String, isLarge: Bool = false, @ViewBuilder content: () -> Content) {
        self.init(title: title, isLarge: isLarge, intro: { EmptyView() }, content: content)
    }
}

/// A sheet with the bar of iOS: Cancel on the left, and Done on the right.
struct Sheet<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View { NavigationStack { content }.tint(Color.malachite) }
}

/// An icon with its word, as a button shows them.
struct Titled: View {
    let icon: String
    let text: Text
    init(_ icon: String, _ key: LocalizedStringKey) {
        self.icon = icon
        text = Text(key)
    }
    init(_ icon: String, verbatim: String) {
        self.icon = icon
        text = Text(verbatim: verbatim)
    }
    var body: some View {
        HStack(spacing: 8) {
            Icon(icon)
            text
        }
    }
}

/// Two things next to each other. With the very large text sizes of iOS there is no room for that, and the second one goes below.
struct Beside<First: View, Second: View>: View {
    var alignment = VerticalAlignment.center
    var spacing: CGFloat = 12
    @ViewBuilder let first: First
    @ViewBuilder let second: Second
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        if size.isAccessibilitySize {
            VStack(alignment: .leading, spacing: 6) {
                first
                second
            }.frame(maxWidth: .infinity, alignment: .leading)
        } else {
            HStack(alignment: alignment, spacing: spacing) {
                first
                Spacer(minLength: 0)
                second
            }
        }
    }
}

struct Chevron: View { var body: some View { Icon("chevron-right").foregroundStyle(Color.inkSubtle) } }

/// A state as a word with a dot: the word carries the meaning.
struct StatusPill: View {
    enum Kind { case draft, success, error, busy }
    let kind: Kind
    let text: LocalizedStringKey
    @ScaledMetric private var side: CGFloat = 8

    var body: some View {
        HStack(spacing: 8) {
            Circle().fill(dot).frame(width: side, height: side).overlay { if kind == .draft { Circle().strokeBorder(Color.onGlint) } }
            Text(text).fixedSize(horizontal: false, vertical: true)
        }
        .text(.label).foregroundStyle(Color.ink)
        .padding(.leading, 8).padding(.trailing, 10).padding(.vertical, 2)
        .background(ground, in: .rect(cornerRadius: 12))
        .accessibilityElement(children: .combine)
        // A long word must fit next to an icon.
        .dynamicTypeSize(...DynamicTypeSize.accessibility2)
    }

    private var dot: Color {
        switch kind {
        case .draft: .glint
        case .success: .malachite
        case .error: .danger
        case .busy: .inkSubtle
        }
    }
    private var ground: Color {
        switch kind {
        case .success: .malachiteSoft
        case .error: .dangerSoft
        case .draft: .glintSoft
        case .busy: .line.opacity(0.6)
        }
    }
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
    /// Something still goes on.
    var isBusy = false
    @ViewBuilder var action: Action
    @State private var showsDetail = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 10) {
                if isBusy { ProgressView().frame(width: 20, height: 20) } else { Icon(kind == .success ? "circle-check" : "triangle-alert", 20) }
                text.text(.body).foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true)
            }
            action
            if let detail {
                Button {
                    showsDetail.toggle()
                } label: {
                    HStack(spacing: 6) {
                        Icon("chevron-down").rotationEffect(.degrees(showsDetail ? 180 : 0))
                        Text("Details")
                    }
                }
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
            view.place(
                at: CGPoint(x: bounds.minX + place.x, y: bounds.minY + place.y),
                proposal: ProposedViewSize(width: min(bounds.width, view.sizeThatFits(.unspecified).width), height: nil))
        }
    }

    private func places(_ width: CGFloat, _ views: Subviews) -> (points: [CGPoint], size: CGSize) {
        var points: [CGPoint] = []
        var x: CGFloat = 0
        var y: CGFloat = 0
        var height: CGFloat = 0
        var widest: CGFloat = 0
        for view in views {
            var size = view.sizeThatFits(.unspecified)
            // One that is wider than a line gets more lines.
            if size.width > width { size = view.sizeThatFits(ProposedViewSize(width: width, height: nil)) }
            if x > 0, x + size.width > width {
                x = 0
                y += height + gap
                height = 0
            }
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

/// Something is on its way. It shows only after a moment, so that a quick answer does not flicker.
struct Waiting: View {
    @State private var isSlow = false
    var body: some View {
        ProgressView().opacity(isSlow ? 1 : 0).frame(maxWidth: .infinity)
            .task {
                try? await Task.sleep(for: .milliseconds(300))
                isSlow = true
            }
    }
}
