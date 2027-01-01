import MicaContent
import SwiftUI

// The pages about the app itself.

/// What the app is good for: on the first screen, and on the page about Mica.
struct Benefits: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 20) {
            point("iphone", "Your content is with you", "It is on this phone. You find and change things at once, also without a network.")
            point("camera", "From the camera to the page", "Take a photo right where the page needs it. The app removes the place where you took it.")
            point("paperplane", "You decide when it goes online", "Changes stay drafts. You see before and after, and then you publish.")
            point(
                "checkmark.shield", "Nobody in between", "No account, no server of ours and no statistics. The app talks to your project on GitLab or GitHub.")
        }
    }

    private func point(_ icon: String, _ title: LocalizedStringKey, _ text: LocalizedStringKey) -> some View {
        HStack(alignment: .top, spacing: 16) {
            Image(systemName: icon).font(.title2).foregroundStyle(Color.malachite).frame(width: 36).accessibilityHidden(true)
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.headline)
                Text(text).font(.subheadline).foregroundStyle(Color.inkSubtle)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
    }
}

struct AboutView: View {
    var body: some View {
        ListPage(title: String(localized: "About Mica")) {
            Section {
                VStack(alignment: .leading, spacing: 12) {
                    Image("wordmark").resizable().scaledToFit().frame(height: 32).accessibilityLabel("Mica")
                    Text("Mica is the editor for websites built with Astro.").font(.headline)
                    Text(
                        "Its forms come from your website: texts, photos, building blocks and languages, as you need them. The content is plain files in the project of your website. It stays yours, also without Mica."
                    ).foregroundStyle(Color.inkSubtle)
                }.padding(.vertical, 8)
            }
            Section("What this app does for you") { Benefits().padding(.vertical, 8) }
            Section { PageLink(url: AppModel.home, title: "Visit mica.build") }
        }
    }
}

/// A page of short texts with headings.
private struct TextPage: View {
    let title: String
    let parts: [(title: LocalizedStringKey, text: LocalizedStringKey)]
    var body: some View {
        ListPage(title: title) {
            ForEach(parts.indices, id: \.self) { index in Section(parts[index].title) { Text(parts[index].text) } }
        }
    }
}

struct HelpView: View {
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
                (
                    "I lost this phone",
                    "Did you sign in with GitHub? Then open the settings of GitHub on another device, and end the access of Mica under Applications. Did you connect with a key? Then remove the key of this phone from the project on GitLab or GitHub. The phone can then no longer change the website."
                ),
                (
                    "Can the app write for me?",
                    "It translates empty texts: choose the language at the top of a form. On an iPhone with Apple Intelligence, it also suggests what a photo shows. Read each suggestion before you publish."
                ),
                (
                    "Something does not work",
                    "Open Status, copy the report, and send it to the person who looks after your website. Is something wrong with the app itself? Write to app@mica.build."
                ),
            ])
    }
}

struct PrivacyView: View {
    var body: some View {
        TextPage(
            title: String(localized: "Privacy"),
            parts: [
                ("Mica collects nothing", "There is no account with Mica, no server of the app and no statistics."),
                (
                    "Who the app talks to",
                    "GitLab or GitHub, for the websites that you connect, and the storage that they use for large images. Your website itself, for its icon and to see whether a change is there, when you give its address. Apple Maps, when you search for a place or see a map. And the services that your website uses, such as a map or a video, when a preview shows them."
                ),
                (
                    "Where you are",
                    "The app asks for your location only when you look for entries nearby, use it as a place, or start an entry with the camera. From a photo that you choose for a new entry, it takes the date and the place. Both stay on this phone until you publish the entry."
                ),
                (
                    "What this phone suggests",
                    "The translations and the descriptions of photos come from models on this phone. No text and no photo leaves it for that."
                ),
                (
                    "When you sign in with GitHub",
                    "The app gets your name and the list of the projects that you choose there, and no password. Your access stays in the keychain of this phone. When you sign out in the settings, GitHub ends it."
                ),
                ("What others can see", "Your name and your changes are in the history of the website. Everybody who can open the project can read it."),
                (
                    "What stays on this phone",
                    "The keys are in the keychain of this phone, and do not move to another phone. When you take a website off this phone, its content and your drafts go away. Its key stays, so that you can connect it again. A backup of the phone can have the content and the drafts too, but not the keys."
                ),
            ])
    }
}

struct LicencesView: View {
    private let files = (Bundle.main.urls(forResourcesWithExtension: "txt", subdirectory: nil) ?? []).filter { $0.lastPathComponent.hasSuffix("-LICENSE.txt") }
        .map { (name: $0.lastPathComponent.replacingOccurrences(of: "-LICENSE.txt", with: ""), file: $0) }.sorted {
            $0.name.localizedStandardCompare($1.name) == .orderedAscending
        }

    var body: some View {
        ListPage(title: String(localized: "Licences")) {
            Section {
                ForEach(files, id: \.name) { one in NavigationLink(one.name) { LicenceView(name: one.name, file: one.file) } }
            } footer: {
                Text("Mica is open source. It contains the work of these projects.")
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
                ForEach(paragraphs.indices, id: \.self) { Text(verbatim: paragraphs[$0]).font(.subheadline).foregroundStyle(Color.ink) }
            }.padding(16)
        }
        .background(Color.ground).navigationTitle(name).navigationBarTitleDisplayMode(.inline)
        .onAppear { paragraphs = ((try? String(contentsOf: file, encoding: .utf8)) ?? "").components(separatedBy: "\n\n").filter { !$0.isEmpty } }
    }
}
