import SwiftUI

/// The first screen. The person who looks after the website does this once.
struct SetupView: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        @Bindable var app = app
        ScrollView {
            VStack(spacing: 24) {
                VStack(spacing: 16) {
                    Image("wordmark").resizable().scaledToFit().frame(height: 32).accessibilityLabel("Mica")
                    Text("Connect a website").text(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                }
                .padding(.top, 40)
                Card {
                    VStack(alignment: .leading, spacing: 20) {
                        Field(label: String(localized: "Project on GitLab")) {
                            TextInput(text: $app.project, label: String(localized: "Project on GitLab"), prompt: "group/project", isLine: true)
                                .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                        }
                        Field(label: String(localized: "Your name"), help: String(localized: "The history of the website shows who changed something.")) {
                            TextInput(text: $app.author, label: String(localized: "Your name"), isLine: true).textContentType(.name)
                        }
                        KeyView(line: app.publicLine)
                        if let problem = app.problem {
                            Notice(kind: .error, text: Text("The phone could not open the website. Check the project and the key, then try again."), detail: problem)
                        }
                        Button { hideKeyboard(); Task { await app.connect() } } label: {
                            HStack(spacing: 8) {
                                if app.isConnecting { ProgressView().tint(Color.onMalachite) }
                                Text(app.isConnecting ? "Connecting…" : "Connect")
                            }
                        }
                        .buttonStyle(MicaButton(kind: .primary, isWide: true))
                        .disabled(app.isConnecting || !app.project.contains("/") || app.author.isEmpty)
                    }
                    .padding(16)
                }
            }
            .padding(16).frame(maxWidth: 480).frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color.ground)
    }
}

struct KeyView: View {
    let line: String
    var body: some View {
        Field(label: String(localized: "Key of this phone"), help: String(localized: "Add it to the project as a deploy key with write access. To take the access away, remove the key there.")) {
            CodeBox(text: line)
            ShareLink(item: line) { Titled("share", "Share the key") }.buttonStyle(MicaButton(isWide: true))
        }
    }
}
