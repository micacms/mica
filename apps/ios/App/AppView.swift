import MicaContent
import SwiftUI

/// The icon of the website opens the page of the app, with all websites.
struct WebsitesButton: View {
    @State private var shows = false
    @Environment(AppModel.self) private var app

    var body: some View {
        Button {
            shows = true
        } label: {
            HStack(spacing: 6) {
                if let website = app.website { SiteIconView(website: website) }
                Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Color.inkSubtle)
            }
            .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Websites and app")
        .sheet(isPresented: $shows) { AppView() }
    }
}

/// The page of the app itself: the websites on this phone, and what belongs to all of them.
struct AppView: View {
    @Environment(AppModel.self) private var app
    @State private var problem: String?
    @Environment(\.dismiss) private var dismiss
    @Environment(\.dynamicTypeSize) private var size

    var body: some View {
        Sheet {
            Page(title: "Mica") {
                if !app.websites.isEmpty { websites }
                AppSettings()
            }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
        .onDisappear { Task { await app.followLanguage() } }
    }

    private var websites: some View {
        VStack(alignment: .leading, spacing: 12) {
            Heading("Websites")
            Card {
                ForEach(app.websites) { website in
                    if website != app.websites.first { Line() }
                    Button {
                        dismiss()
                        app.show(website)
                    } label: {
                        row(website)
                    }.buttonStyle(RowButton())
                        .accessibilityAddTraits(website.id == app.current ? .isSelected : [])
                }
            }
            NavigationLink {
                SetupView { dismiss() }
            } label: {
                Titled("plus", "Add a website")
            }.buttonStyle(MicaButton(isWide: true))
            if !app.websites.contains(where: { $0.address == nil }) {
                Button("Try the demo") {
                    Task {
                        do {
                            try await app.startDemo()
                            dismiss()
                        } catch { problem = AppModel.words(error) }
                    }
                }.buttonStyle(MicaButton(kind: .ghost, isWide: true))
            }
            if let problem { Notice(kind: .error, text: Text(verbatim: problem)) }
        }
        .padding(.bottom, 8)
    }

    private func row(_ website: Website) -> some View {
        HStack(spacing: 12) {
            SiteIconView(website: website, side: 44)
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: website.name).text(.strong).foregroundStyle(Color.ink)
                (website.address == nil ? Text("Demo, only on this phone") : Text(verbatim: website.id)).text(.help).foregroundStyle(Color.inkSubtle)
                    .lineLimit(size.isAccessibilitySize ? 3 : 1).truncationMode(.middle)
                if let summary = app.workspace(of: website)?.summary {
                    StatusPill(kind: summary.kind, text: summary.text).padding(.top, 4)
                } else if app.problems[website.id] != nil {
                    StatusPill(kind: .error, text: "Needs your attention").padding(.top, 4)
                }
            }
            Spacer(minLength: 0)
            if website.id == app.current { Image(systemName: "checkmark").font(.body.weight(.semibold)).foregroundStyle(Color.malachite) }
        }
        .multilineTextAlignment(.leading).padding(.vertical, 6)
    }
}

private struct Heading: View {
    let title: LocalizedStringKey
    init(_ title: LocalizedStringKey) { self.title = title }
    var body: some View { Text(title).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader) }
}

/// The settings that all websites share, and the pages about the app.
private struct AppSettings: View {
    @Environment(AppModel.self) private var app

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            Heading("This app")
            Field(label: String(localized: "Your name"), help: String(localized: "The history of the website shows who changed something.")) {
                TextInput(text: Binding(get: { app.author }, set: { app.setAuthor($0) }), label: String(localized: "Your name"), isLine: true)
            }
            Card { LanguageRow() }.padding(.top, 8)
            if Speech.shared.needsStart { Help("What comes from iOS itself, such as the choice of a photo, changes at the next start of the app.") }
            Card {
                row("About Mica") { AboutView() }
                Line()
                row("Help") { HelpView() }
                Line()
                row("Privacy") { PrivacyView() }
                Line()
                row("Licences") { LicencesView() }
            }
            .padding(.top, 8)
            Help(verbatim: "Mica \(AppModel.version)")
        }
    }

    private func row(_ title: LocalizedStringKey, @ViewBuilder _ page: @escaping () -> some View) -> some View {
        NavigationLink {
            page()
        } label: {
            HStack(spacing: 8) {
                Text(title).text(.body).foregroundStyle(Color.ink)
                Spacer(minLength: 0)
                Chevron()
            }
        }.buttonStyle(RowButton())
    }
}

/// What the app is good for: on the first screen, and on the page about Mica.
struct Benefits: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            point("wifi-off", "Your content is with you", "It is on this phone. You find and change things at once, also without a network.")
            point("camera", "From the camera to the page", "Take a photo right where the page needs it. The app removes the place where you took it.")
            point("send", "You decide when it goes online", "Changes stay drafts. You see before and after, and then you publish.")
            point("shield-check", "Nobody in between", "No account, no server of ours and no statistics. The app talks to your project on GitLab or GitHub.")
        }
    }

    private func point(_ icon: String, _ title: LocalizedStringKey, _ text: LocalizedStringKey) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Icon(icon, 24).foregroundStyle(Color.malachite)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).text(.strong).foregroundStyle(Color.ink)
                Help(text)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
    }
}

struct AboutView: View {
    var body: some View {
        Page(title: String(localized: "About Mica")) {
            VStack(alignment: .leading, spacing: 12) {
                Image("wordmark").resizable().scaledToFit().frame(height: 32).accessibilityLabel("Mica")
                Text("Mica is the editor for websites built with Astro.").text(.strong).foregroundStyle(Color.ink)
                Text(
                    "Its forms come from your website: texts, photos, building blocks and languages, as you need them. The content is plain files in the project of your website. It stays yours, also without Mica."
                ).text(.body).foregroundStyle(Color.inkMuted)
            }
            .fixedSize(horizontal: false, vertical: true).padding(.vertical, 8)
            Heading("What this app does for you")
            Benefits()
            PageLink(url: AppModel.home, title: "Visit mica.build")
        }
    }
}

/// The language of the app. The names of the fields come from the website.
private struct LanguageRow: View {
    @Environment(AppModel.self) private var app
    private static let names = ["en": "English", "de": "Deutsch"]

    var body: some View {
        let choice = Speech.shared.choice
        let name = choice.flatMap { Self.names[$0] }.map { Text(verbatim: $0) } ?? Text("As on this phone")
        Menu {
            Picker(selection: Binding(get: { choice }, set: { language in Task { await app.speak(language) } })) {
                Text("As on this phone").tag(String?.none)
                ForEach(Speech.languages, id: \.self) { Text(verbatim: Self.names[$0] ?? $0).tag(Optional($0)) }
            } label: {
                Text("Language")
            }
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
        TextPage(
            title: String(localized: "Help"),
            parts: [
                (
                    "When does the website show my change?",
                    "The app saves each change as a draft. Publish sends all drafts to the website. It then builds itself again, often within a few minutes."
                ),
                (
                    "What can I do without a network?",
                    "Everything, also Publish. The app sends your changes when the network is back. When the app is closed, iOS decides when it can do that. Open the app to send them at once."
                ),
                (
                    "Somebody else changed the same thing",
                    "The app shows both versions, and you choose for each entry. Until then, nothing on the website changes."
                ),
                ("I lost this phone", "Remove the key of this phone from the project on GitLab or GitHub. The phone can then no longer change the website."),
                (
                    "Can the app write for me?",
                    "It translates empty texts: choose the language at the top of a form. On an iPhone with Apple Intelligence, it also suggests what a photo shows. Read each suggestion before you publish."
                ),
                ("Something does not work", "Open Status, copy the report, and send it to the person who looks after your website."),
            ])
    }
}

private struct PrivacyView: View {
    var body: some View {
        TextPage(
            title: String(localized: "Privacy"),
            parts: [
                ("Mica collects nothing", "The app has no account, no server of its own and no statistics."),
                (
                    "Who the app talks to",
                    "GitLab or GitHub, for the websites that you connect, and the storage that they use for large images. Your website itself, for its icon and to see whether a change is there, when you give its address. Apple Maps, when you search for a place or see a map."
                ),
                (
                    "Where you are",
                    "The app asks for your location only when you look for entries nearby, use it as a place, or start an entry with the camera. From a photo that you choose for a new entry, it takes the date and the place. Both stay on this phone until you publish the entry."
                ),
                (
                    "What this phone suggests",
                    "The translations and the descriptions of photos come from models on this phone. No text and no photo leaves it for that."
                ),
                ("What others can see", "Your name and your changes are in the history of the website. Everybody who can open the project can read it."),
                (
                    "What stays on this phone",
                    "The key is in the keychain of this phone, and does not move to another phone. The content of the website and your drafts go away when you take the website off this phone."
                ),
            ])
    }
}

private struct LicencesView: View {
    private let files = (Bundle.main.urls(forResourcesWithExtension: "txt", subdirectory: nil) ?? []).filter { $0.lastPathComponent.hasSuffix("-LICENSE.txt") }
        .map { (name: $0.lastPathComponent.replacingOccurrences(of: "-LICENSE.txt", with: ""), file: $0) }.sorted {
            $0.name.localizedStandardCompare($1.name) == .orderedAscending
        }

    var body: some View {
        Page(title: String(localized: "Licences")) {
            Help("Mica is open source. It contains the work of these projects.")
        } content: {
            Card {
                ForEach(files, id: \.name) { one in
                    if one.name != files.first?.name { Line() }
                    NavigationLink {
                        LicenceView(name: one.name, file: one.file)
                    } label: {
                        HStack {
                            Text(verbatim: one.name).text(.body).foregroundStyle(Color.ink)
                            Spacer(minLength: 0)
                            Chevron()
                        }
                    }.buttonStyle(RowButton())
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
            LazyVStack(alignment: .leading, spacing: 12) {
                ForEach(paragraphs.indices, id: \.self) { Text(verbatim: paragraphs[$0]).text(.help).foregroundStyle(Color.ink) }
            }.padding(16)
        }
        .background(Color.ground).navigationTitle(name).navigationBarTitleDisplayMode(.inline)
        .onAppear { paragraphs = ((try? String(contentsOf: file, encoding: .utf8)) ?? "").components(separatedBy: "\n\n").filter { !$0.isEmpty } }
    }
}
