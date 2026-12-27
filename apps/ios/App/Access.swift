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
        VStack(alignment: .leading, spacing: 8) {
            Text("Who can open the settings of the project on \(address.host.name)?").text(.label).foregroundStyle(Color.ink)
            Card {
                TickRow(isChosen: way == "self") {
                    way = "self"
                } label: {
                    Text("I can").text(.body).foregroundStyle(Color.ink)
                }
                Line()
                TickRow(isChosen: way == "other") {
                    way = "other"
                } label: {
                    Text("Somebody else").text(.body).foregroundStyle(Color.ink)
                }
            }
        }
        if way == "self" { steps } else if way == "other" { message }
    }

    private var steps: some View {
        VStack(alignment: .leading, spacing: 20) {
            Step(1, "Copy the key of this phone.") {
                Flow(gap: 8) {
                    CopyButton(title: "Copy the key", text: line)
                    ShareLink(item: line) { Titled("share", "Share") }.buttonStyle(MicaButton(kind: .ghost))
                }
            }
            Step(2, "Open the deploy keys of the project, and add a new one.") {
                Link(destination: address.keysPage) { Titled("external-link", "Open \(address.host.name)") }.buttonStyle(MicaButton())
            }
            Step(3, "Paste the key, and select “\(address.host.writeOption)”.") {}
            Step(4, "Come back here. The app then connects by itself.") {}
        }
    }

    private var message: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Send this message to the person who looks after the project.").text(.body).foregroundStyle(Color.ink)
            Text(verbatim: text).text(.help).foregroundStyle(Color.ink).textSelection(.enabled).padding(12)
                .frame(maxWidth: .infinity, alignment: .leading).background(Color.strataSoft, in: .rect(cornerRadius: 6))
            Flow(gap: 8) {
                ShareLink(item: text) { Titled("send", "Send the message") }.buttonStyle(MicaButton())
                CopyButton(title: "Copy", text: text, kind: .ghost)
            }
            Help("When it is done, open the app again. It then connects by itself.")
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

/// One numbered step, with what a person needs for it.
private struct Step<Content: View>: View {
    let number: Int
    let title: LocalizedStringKey
    let content: Content
    init(_ number: Int, _ title: LocalizedStringKey, @ViewBuilder _ content: () -> Content) {
        (self.number, self.title, self.content) = (number, title, content())
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Text(verbatim: "\(number)").text(.label).monospacedDigit().foregroundStyle(Color.malachite).frame(minWidth: 26, minHeight: 26).background(
                Color.malachiteSoft, in: .circle)
            VStack(alignment: .leading, spacing: 8) {
                Text(title).text(.body).foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true).padding(.top, 2)
                content
            }
        }
        .accessibilityElement(children: .contain)
    }
}

struct CopyButton: View {
    let title: LocalizedStringKey
    let text: String
    var kind = MicaButton.Kind.secondary
    @State private var isCopied = false

    var body: some View {
        Button {
            UIPasteboard.general.string = text
            isCopied = true
        } label: {
            if isCopied { Titled("check", "Copied") } else { Titled("copy", title) }
        }
        .buttonStyle(MicaButton(kind: kind)).sensoryFeedback(.success, trigger: isCopied) { _, now in now }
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
        Field(label: String(localized: "Key of this phone"), help: String(localized: "To take the access away, remove the key on \(address.host.name).")) {
            CodeBox(text: line)
            Flow(gap: 8) {
                CopyButton(title: "Copy the key", text: line)
                Link(destination: address.keysPage) { Titled("external-link", "Open \(address.host.name)") }.buttonStyle(MicaButton())
            }
        }
    }
}
