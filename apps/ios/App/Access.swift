import MicaContent
import MicaGit
import SwiftUI

/// How this phone gets access to a project: the person does it, or somebody else does.
struct AccessView: View {
    let address: Address
    let line: String
    /// "self" or "other"; empty before the choice.
    @Binding var way: String
    @Environment(AppModel.self) private var app

    var body: some View {
        Section {
            TickRow(isChosen: way == "self") {
                way = "self"
            } label: {
                Text("I can")
            }
            TickRow(isChosen: way == "other") {
                way = "other"
            } label: {
                Text("Somebody else")
            }
        } header: {
            Text("Who can open the settings of the project on \(address.host.name)?")
        }
        if way == "self" { steps } else if way == "other" { message }
    }

    @ViewBuilder private var steps: some View {
        Section {
            Step(1, "Copy the key of this phone.")
            CopyButton(title: "Copy the key", text: line)
            ShareLink(item: line) { Label("Share the key", systemImage: "square.and.arrow.up") }
            Step(2, "Open the deploy keys of the project, and add a new one.")
            Link(destination: address.keysPage) { Label("Open \(address.host.name)", systemImage: "safari") }
            Step(3, "Paste the key, and select “\(address.host.writeOption)”.")
            Step(4, "Come back here. The app then connects by itself.")
        } footer: {
            if address.host.name == "GitHub" {
                Text("Does GitHub say “Disabled by” an organisation? An owner of the organisation must first allow deploy keys in its settings.")
            }
        }
    }

    private var message: some View {
        Section {
            Text(verbatim: text).font(.subheadline).textSelection(.enabled)
            ShareLink(item: text) { Label("Send the message", systemImage: "square.and.arrow.up") }
            CopyButton(title: "Copy", text: text)
        } header: {
            Text("Send this message to the person who looks after the project.")
        } footer: {
            Text("When it is done, open the app again. It then connects by itself.")
        }
    }

    private var text: String {
        String(
            localized: """
                Hello

                I would like to edit our website with the Mica app on my iPhone. For that, my iPhone needs a key in the project \(address.path) on \(address.host.name):

                1. Open \(address.keysPage.absoluteString)
                2. Add a deploy key with the title “Mica iPhone”.
                3. Paste this key:
                \(line)
                4. Select “\(address.host.writeOption)” and save.

                The key opens only this project, and you can remove it at any time. Thank you!
                \(app.author)
                """)
    }
}

/// One numbered step. What a person needs for it is in the rows below.
private struct Step: View {
    let number: Int
    let title: LocalizedStringKey
    init(_ number: Int, _ title: LocalizedStringKey) { (self.number, self.title) = (number, title) }

    var body: some View {
        Label {
            Text(title)
        } icon: {
            Image(systemName: "\(number).circle.fill").foregroundStyle(Color.malachite).accessibilityLabel(Text(verbatim: "\(number)"))
        }
        .accessibilityElement(children: .combine)
    }
}

struct CopyButton: View {
    let title: LocalizedStringKey
    let text: String
    @State private var isCopied = false

    var body: some View {
        Button {
            UIPasteboard.general.string = text
            isCopied = true
        } label: {
            Label(isCopied ? "Copied" : title, systemImage: isCopied ? "checkmark" : "doc.on.doc").contentTransition(.symbolEffect(.replace))
        }
        .sensoryFeedback(.success, trigger: isCopied) { _, now in now }
        .task(id: isCopied) {
            if isCopied {
                try? await Task.sleep(for: .seconds(3))
                isCopied = false
            }
        }
    }
}

/// The key of this phone for a project that is connected, and the page of the host that has it.
struct KeyView: View {
    let line: String
    let address: Address

    var body: some View {
        Section {
            Code(line, label: Text("Key of this phone"))
            CopyButton(title: "Copy the key", text: line)
            Link(destination: address.keysPage) { Label("Open \(address.host.name)", systemImage: "safari") }
        } footer: {
            Text("To take the access away, remove the key on \(address.host.name).")
        }
    }
}
