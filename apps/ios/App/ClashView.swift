import MicaContent
import SwiftUI

/// A document that two people changed: the choice of one version, and what differs.
struct ClashPage: View {
    let clash: Clash
    @Binding var answer: Winner?

    var body: some View {
        ListPage(title: clash.title) {
            Section {
                choice(.mine, "Keep mine")
                choice(.theirs, "Use theirs")
            } header: {
                Text("Which version goes on the website?")
            } footer: {
                if let other = clash.other {
                    Text("Other version: \(other.author), \(other.date.formatted(.relative(presentation: .named).locale(Speech.shared.locale)))")
                }
            }
            switch clash.remover {
            case .mine: Text("You deleted it, and somebody else changed it.")
            case .theirs: Text("Somebody else deleted it, and you changed it.")
            case nil: if clash.changes.isEmpty { Text("Mica cannot show what differs.") }
            }
            ForEach(clash.changes, id: \.self) { change in
                Section {
                    Version(title: "My version", text: change.after, isOld: answer == .theirs)
                    Version(title: "Other version", text: change.before, isOld: answer == .mine)
                } header: {
                    Text(verbatim: change.label)
                }
            }
        }
        .navigationSubtitle(Text(verbatim: clash.title == clash.label ? "" : clash.label))
        .sensoryFeedback(.selection, trigger: answer)
    }

    private func choice(_ winner: Winner, _ title: LocalizedStringKey) -> some View {
        TickRow(isChosen: answer == winner) {
            answer = winner
        } label: {
            Text(title)
        }
    }
}
