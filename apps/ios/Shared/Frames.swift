import SwiftUI

// The pieces that the app and its part in the share menu have in common.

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
    var body: some View { text.font(.footnote).foregroundStyle(Color.inkSubtle).fixedSize(horizontal: false, vertical: true) }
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
            .padding(.horizontal, kind == .ghost ? 10 : 16).padding(.vertical, 8)
            .frame(maxWidth: isWide ? .infinity : nil, minHeight: 44)
            .background(kind == .primary ? Color.malachite : kind == .ghost ? .clear : .surface, in: .rect(cornerRadius: 10))
            .overlay { if kind == .secondary || kind == .danger { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.lineStrong) } }
            .contentShape(.rect)
            .opacity(!isEnabled ? 0.4 : configuration.isPressed ? 0.7 : 1)
    }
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
