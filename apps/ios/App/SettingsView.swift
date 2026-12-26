import MicaContent
import SwiftUI

/// What belongs to the website on the screen, and what belongs to the app.
struct SettingsView: View {
    let workspace: Workspace
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Sheet { page.toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } } }
    }

    private var page: some View {
        Page(title: String(localized: "Settings")) {
            if let website = app.website {
                section("This website") {
                    Card {
                        NavigationLink { StatusView(workspace: workspace) } label: {
                            HStack(spacing: 8) { Text("Status").text(.body).foregroundStyle(Color.ink); Spacer(minLength: 0); StatusPill(kind: workspace.summary.kind, text: workspace.summary.text); Chevron() }
                        }
                        .buttonStyle(RowButton())
                        Line()
                        row("Connection") { ConnectionView(workspace: workspace, website: website) { dismiss() } }
                    }
                    if website.address != nil { AddressInput(website: website) }
                }
            }
            section("This app") {
                Field(label: String(localized: "Your name"), help: String(localized: "The history of the website shows who changed something.")) {
                    TextInput(text: Binding(get: { app.author }, set: { app.setAuthor($0) }), label: String(localized: "Your name"), isLine: true)
                }
                Card {
                    LanguageRow()
                    Line()
                    row("Help") { HelpView() }
                    Line()
                    row("Privacy") { PrivacyView() }
                    Line()
                    row("Licences") { LicencesView() }
                }
                if Speech.shared.needsStart { Help("What comes from iOS itself, such as the choice of a photo, changes at the next start of the app.") }
                Help(verbatim: "Mica \(Self.version)")
            }
        }
    }

    static var version: String {
        let facts = Bundle.main.infoDictionary ?? [:]
        return "\(facts["CFBundleShortVersionString"] ?? "?") (\(facts["CFBundleVersion"] ?? "?"))"
    }

    private func section(_ title: LocalizedStringKey, @ViewBuilder _ content: () -> some View) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(title).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader)
            content()
        }
    }

    private func row(_ title: LocalizedStringKey, @ViewBuilder _ page: @escaping () -> some View) -> some View {
        NavigationLink { page() } label: { HStack(spacing: 8) { Text(title).text(.body).foregroundStyle(Color.ink); Spacer(minLength: 0); Chevron() } }.buttonStyle(RowButton())
    }
}

/// The language of the app. The names of the fields come from the website.
private struct LanguageRow: View {
    @Environment(AppModel.self) private var app
    private static let names = ["en": "English", "de": "Deutsch"]

    var body: some View {
        let choice = Speech.shared.choice, name = choice.flatMap { Self.names[$0] }.map { Text(verbatim: $0) } ?? Text("As on this phone")
        Menu {
            Picker(selection: Binding(get: { choice }, set: { language in Task { await app.speak(language) } })) {
                Text("As on this phone").tag(String?.none)
                ForEach(Speech.languages, id: \.self) { Text(verbatim: Self.names[$0] ?? $0).tag(Optional($0)) }
            } label: { Text("Language") }
            .pickerStyle(.inline)
        } label: {
            HStack(spacing: 8) {
                Text("Language").text(.body).foregroundStyle(Color.ink)
                Spacer(minLength: 0)
                name.text(.body).foregroundStyle(Color.inkSubtle)
                Icon("chevron-down").foregroundStyle(Color.inkSubtle)
            }
        }
        .buttonStyle(RowButton())
        .accessibilityLabel("Language").accessibilityValue(name)
    }
}

/// The address of the website itself, for the links to its pages. The model has only the paths.
private struct AddressInput: View {
    let website: Website
    @Environment(AppModel.self) private var app
    @State private var text = ""

    private var isWrong: Bool { !text.isEmpty && AppModel.webAddress(text) == nil }

    var body: some View {
        Field(label: String(localized: "Address of the website"), help: String(localized: "The app then links to the pages of the website."), issue: isWrong ? String(localized: "This is not a web address.") : nil) {
            TextInput(text: $text, label: String(localized: "Address of the website"), prompt: "www.example.com", isWrong: isWrong, isLine: true)
                .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL).textContentType(.URL)
        }
        .onAppear { text = app.typedAddress(of: website) }
        .onChange(of: text) { app.setAddress(text, of: website) }
    }
}

/// Where the website is, and the key of this phone for it.
private struct ConnectionView: View {
    let workspace: Workspace
    let website: Website
    let done: () -> Void
    @Environment(AppModel.self) private var app

    var body: some View {
        Page(title: String(localized: "Connection")) {
            if let address = website.address {
                Field(label: String(localized: "Project on \(address.host.name)")) { CodeBox(text: address.path) }
                if let line = try? app.publicLine(of: address) { KeyView(line: line, address: address) }
            } else { Text("The demo is on this phone only. It has no project and no key.").text(.body).foregroundStyle(Color.ink) }
            TakeOffButton(website: website, hasDrafts: !workspace.knowsDrafts || !workspace.drafts.isEmpty || workspace.waiting > 0, done: done)
        }
    }
}

/// A page of short texts with headings.
private struct TextPage: View {
    let title: String
    let parts: [(title: LocalizedStringKey, text: LocalizedStringKey)]
    var body: some View {
        Page(title: title) {
            ForEach(parts.indices, id: \.self) { index in
                VStack(alignment: .leading, spacing: 4) {
                    Text(parts[index].title).text(.strong).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                    Text(parts[index].text).text(.body).foregroundStyle(Color.inkMuted).fixedSize(horizontal: false, vertical: true)
                }
            }
        }
    }
}

private struct HelpView: View {
    var body: some View {
        TextPage(title: String(localized: "Help"), parts: [
            ("When does the website show my change?", "The app saves each change as a draft. Publish sends all drafts to the website. It then builds itself again, often within a few minutes."),
            ("What can I do without a network?", "Everything, also Publish. The app sends your changes when the network is back. When the app is closed, iOS decides when it can do that. Open the app to send them at once."),
            ("Somebody else changed the same thing", "The app asks whose version to keep. Until you decide, nothing on the website changes."),
            ("I lost this phone", "Remove the key of this phone from the project on GitLab or GitHub. The phone can then no longer change the website."),
            ("Something does not work", "Open Status, copy the report, and send it to the person who looks after your website."),
        ])
    }
}

private struct PrivacyView: View {
    var body: some View {
        TextPage(title: String(localized: "Privacy"), parts: [
            ("Mica collects nothing", "The app has no account, no server of its own and no statistics."),
            ("Who the app talks to", "GitLab or GitHub, for the websites that you connect, and the storage that they use for large images. Apple Maps, when you search for a place or see a map."),
            ("What others can see", "Your name and your changes are in the history of the website. Everybody who can open the project can read it."),
            ("What stays on this phone", "The key is in the keychain of this phone, and does not move to another phone. The content of the website and your drafts go away when you take the website off this phone."),
        ])
    }
}

private struct LicencesView: View {
    private let files = (Bundle.main.urls(forResourcesWithExtension: "txt", subdirectory: nil) ?? []).filter { $0.lastPathComponent.hasSuffix("-LICENSE.txt") }
        .map { (name: $0.lastPathComponent.replacingOccurrences(of: "-LICENSE.txt", with: ""), file: $0) }.sorted { $0.name.localizedStandardCompare($1.name) == .orderedAscending }

    var body: some View {
        Page(title: String(localized: "Licences")) { Help("Mica is open source. It contains the work of these projects.") } content: {
            Card {
                ForEach(files, id: \.name) { one in
                    if one.name != files.first?.name { Line() }
                    NavigationLink { LicenceView(name: one.name, file: one.file) } label: { HStack { Text(verbatim: one.name).text(.body).foregroundStyle(Color.ink); Spacer(minLength: 0); Chevron() } }.buttonStyle(RowButton())
                }
            }
        }
    }
}

private struct LicenceView: View {
    let name: String, file: URL
    @State private var paragraphs: [String] = []
    var body: some View {
        ScrollView {
            // Some of these texts are long: only what shows is laid out.
            LazyVStack(alignment: .leading, spacing: 12) { ForEach(paragraphs.indices, id: \.self) { Text(verbatim: paragraphs[$0]).text(.help).foregroundStyle(Color.ink) } }.padding(16)
        }
        .background(Color.ground).navigationTitle(name).navigationBarTitleDisplayMode(.inline)
        .onAppear { paragraphs = ((try? String(contentsOf: file, encoding: .utf8)) ?? "").components(separatedBy: "\n\n").filter { !$0.isEmpty } }
    }
}
