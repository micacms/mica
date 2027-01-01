import MicaContent
import SwiftUI

/// Everything that a person can set: for the website on the screen, and for the app.
struct SettingsView: View {
    /// Nil when no website is open.
    let workspace: Workspace?
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ListPage(title: String(localized: "Settings")) {
                if let workspace, let website = app.website {
                    Section {
                        if website.address != nil { AddressInput(website: website) }
                        NavigationLink {
                            StatusView(workspace: workspace)
                        } label: {
                            LabeledContent("Status") { Text(workspace.summary.text) }
                        }
                        NavigationLink("Connection") { ConnectionView(workspace: workspace, website: website) { dismiss() } }
                    } header: {
                        Text(verbatim: website.name)
                    }
                }
                Section("This app") {
                    NameInput()
                    LanguagePicker()
                }
                AccountSection()
                Section {
                    NavigationLink("About Mica") { AboutView() }
                    NavigationLink("Help") { HelpView() }
                    NavigationLink("Privacy") { PrivacyView() }
                    NavigationLink("Licences") { LicencesView() }
                } footer: {
                    Text(verbatim: "Mica \(AppModel.version)")
                }
            }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .tint(Color.malachite)
        .onDisappear { Task { await app.followLanguage() } }
    }
}

/// The name in the history of the website.
struct NameInput: View {
    @Environment(AppModel.self) private var app
    var body: some View {
        Field(label: String(localized: "Your name"), help: String(localized: "The history of the website shows who changed something.")) {
            TextInput(
                text: Binding(get: { app.author }, set: { app.setAuthor($0) }), label: String(localized: "Your name"), prompt: String(localized: "Required"),
                isLine: true
            )
            .textContentType(.name)
        }
    }
}

/// The language of the app. The names of the fields come from the website.
private struct LanguagePicker: View {
    @Environment(AppModel.self) private var app
    private static let names = ["en": "English", "de": "Deutsch"]

    var body: some View {
        Picker("Language", selection: Binding(get: { Speech.shared.choice }, set: { language in Task { await app.speak(language) } })) {
            Text("As on this phone").tag(String?.none)
            ForEach(Speech.languages, id: \.self) { Text(verbatim: Self.names[$0] ?? $0).tag(Optional($0)) }
        }
        if Speech.shared.needsStart { Help("What comes from iOS itself, such as the choice of a photo, changes at the next start of the app.") }
    }
}

/// The address of the website itself, for the links to its pages. The model has only the paths.
private struct AddressInput: View {
    let website: Website
    @Environment(AppModel.self) private var app
    @State private var text = ""

    private var isWrong: Bool { !text.isEmpty && AppModel.webAddress(text) == nil }

    var body: some View {
        Field(
            label: String(localized: "Address of the website"),
            help: String(localized: "The app then links to the pages of the website, shows its icon, and can see when a change is there."),
            issue: isWrong ? String(localized: "This is not a web address.") : nil
        ) {
            TextInput(text: $text, label: String(localized: "Address of the website"), prompt: "www.example.com", isLine: true)
                .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL).textContentType(.URL)
        }
        .onAppear { text = app.typedAddress(of: website) }
        .onChange(of: text) { app.setAddress(text, of: website) }
        // Not for each letter.
        .onDisappear { app.workspace?.watch() }
    }
}

/// Where the website is, and the key of this phone for it.
private struct ConnectionView: View {
    let workspace: Workspace
    let website: Website
    let done: () -> Void
    @Environment(AppModel.self) private var app

    var body: some View {
        ListPage(title: String(localized: "Connection")) {
            if let address = website.address {
                Section {
                    Code(address.path, label: Text("Project on \(address.host.name)"))
                    if let folder = Workspace.chosen(in: workspace.folder) { Code(folder, label: Text("Folder in the project")) }
                }
                if AppModel.isSignedIn(website) {
                    Section { LabeledContent("Signed in as") { Text(verbatim: app.login ?? "–") } }
                } else if let line = try? app.publicLine(of: address) {
                    KeyView(line: line, address: address)
                }
            } else {
                Text("The demo is on this phone only. It has no project and no key.")
            }
            TakeOffButton(website: website, hasDrafts: !workspace.knowsDrafts || !workspace.drafts.isEmpty || workspace.waiting > 0, done: done)
        }
    }
}

/// What a computer reads, such as a key, below its name.
struct Code: View {
    let text: String
    let label: Text
    init(_ text: String, label: Text) { (self.text, self.label) = (text, label) }
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            label.font(.footnote).foregroundStyle(Color.inkSubtle)
            Text(verbatim: text).font(.subheadline.monospaced()).textSelection(.enabled)
        }.accessibilityElement(children: .combine)
    }
}
