import MicaContent
import SwiftUI

/// A document that two people changed: both versions, and the choice of one.
struct ClashView: View {
    let clash: Clash
    @Binding var answer: Winner?
    @State private var showsAll = false

    /// A long text shows its start only, until somebody wants all of it.
    private var isLong: Bool { clash.changes.contains { max($0.before.count, $0.after.count) > 300 } }

    var body: some View {
        Card {
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: clash.title).text(.strong).foregroundStyle(Color.ink)
                if clash.title != clash.label { Help(verbatim: clash.label) }
                if let other = clash.other {
                    Help(
                        verbatim: String(
                            localized: "Other version: \(other.author), \(other.date.formatted(.relative(presentation: .named).locale(Speech.shared.locale)))"))
                }
            }
            .padding(.horizontal, 16).padding(.vertical, 12)
            Line()
            VStack(alignment: .leading, spacing: 16) {
                switch clash.remover {
                case .mine: Text("You deleted it, and somebody else changed it.").text(.body).foregroundStyle(Color.ink)
                case .theirs: Text("Somebody else deleted it, and you changed it.").text(.body).foregroundStyle(Color.ink)
                case nil: if clash.changes.isEmpty { Text("Mica cannot show what differs.").text(.body).foregroundStyle(Color.ink) }
                }
                ForEach(clash.changes, id: \.self) { change in
                    BeforeAfter(
                        change: change, titles: ("Other version", "My version"), lines: showsAll ? nil : 8, isChoice: true,
                        chosen: answer.map { $0 == .mine ? 1 : 0 })
                }
                if isLong, !showsAll { Button("Show everything") { showsAll = true }.buttonStyle(MicaButton()) }
            }
            .padding(16)
            Line()
            choice(.mine, "Keep mine")
            Line()
            choice(.theirs, "Use theirs")
        }
        .sensoryFeedback(.selection, trigger: answer)
    }

    private func choice(_ winner: Winner, _ title: LocalizedStringKey) -> some View {
        TickRow(isChosen: answer == winner) {
            answer = winner
        } label: {
            Text(title).text(.strong).foregroundStyle(Color.ink)
        }
    }
}

/// Two versions of a value next to each other, or below each other with very large text.
struct BeforeAfter: View {
    let change: Review.Change
    var titles: (LocalizedStringKey, LocalizedStringKey) = ("Before", "After")
    var showsBefore = true
    var lines: Int? = 8
    /// Neither side is good or bad before a person chose one.
    var isChoice = false
    /// The side that a person chose: 0 or 1. The other one steps back.
    var chosen: Int?
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(spacing: 8)) : AnyLayout(HStackLayout(alignment: .top, spacing: 8))
        return VStack(alignment: .leading, spacing: 6) {
            Text(verbatim: change.label).text(.label).foregroundStyle(Color.ink)
            layout {
                if !isChoice, change.isAdded {
                    side("New", change.after, .malachiteSoft, .malachite, 1)
                } else if !isChoice, change.isRemoved {
                    side("Removed", change.before, .dangerSoft, .danger, 0)
                } else {
                    if showsBefore { side(titles.0, change.before, .dangerSoft, .danger, 0) }
                    side(titles.1, change.after, .malachiteSoft, .malachite, 1)
                }
            }
            .fixedSize(horizontal: false, vertical: true)
        }
    }

    private func side(_ title: LocalizedStringKey, _ value: String, _ ground: Color, _ edge: Color, _ index: Int) -> some View {
        let isChosen = chosen == index
        return VStack(alignment: .leading, spacing: 2) {
            Text(title).text(.help).foregroundStyle(Color.inkMuted)
            if value.isEmpty {
                Text("empty").text(.body).foregroundStyle(Color.inkMuted)
            } else {
                Text(verbatim: value).text(.body).foregroundStyle(Color.ink).lineLimit(lines)
            }
        }
        .padding(8)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(isChoice ? (isChosen ? Color.malachiteSoft : .ground) : ground.opacity(0.6), in: .rect(cornerRadius: 6))
        .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(isChoice ? (isChosen ? Color.malachite : .line) : edge.opacity(0.15)) }
        .opacity(chosen == nil || isChosen ? 1 : 0.6)
        .accessibilityElement(children: .combine)
    }
}
