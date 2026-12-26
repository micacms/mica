import MicaContent
import MicaGit
import SwiftUI

/// Connects a website: first its address, then the key. The person who looks after the website does this once.
/// It is the first screen of the app, and a page behind the list of the websites.
struct SetupView: View {
    @Environment(AppModel.self) private var app
    /// After a website came to the others. Nil on the first screen.
    var done: (() -> Void)?
    /// Stays when the app ends while a person brings the key to the Git host.
    @AppStorage("typed") private var typed = ""
    @State private var address: Address?
    @State private var line = ""
    @State private var isWrong = false
    @State private var isConnecting = false
    @State private var problem: String?
    private var isFirst: Bool { done == nil }

    var body: some View {
        if isFirst { content } else {
            content.navigationTitle("Add a website").navigationBarTitleDisplayMode(.inline)
                .navigationBarBackButtonHidden(isConnecting).interactiveDismissDisabled(isConnecting)
        }
    }

    private var content: some View {
        ScrollView {
            VStack(spacing: 24) {
                if isFirst {
                    VStack(spacing: 16) {
                        Image("wordmark").resizable().scaledToFit().frame(height: 32).accessibilityLabel("Mica")
                        Text("Connect a website").text(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                    }
                    .padding(.top, 40)
                }
                Card { VStack(alignment: .leading, spacing: 20) { if let address { connects(address) } else { asks } }.padding(16) }
            }
            .padding(16).frame(maxWidth: 480).frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color.ground)
    }

    @ViewBuilder private var asks: some View {
        Field(label: String(localized: "Address of the project"), help: String(localized: "On GitLab or GitHub, as the browser shows it."),
              issue: isWrong ? String(localized: "This is not a project on gitlab.com or github.com.") : nil) {
            TextInput(text: $typed, label: String(localized: "Address of the project"), prompt: "github.com/name/website", isWrong: isWrong, isLine: true)
                .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                .onChange(of: typed) { isWrong = false }
        }
        Field(label: String(localized: "Your name"), help: String(localized: "The history of the website shows who changed something.")) {
            TextInput(text: Binding(get: { app.author }, set: { app.setAuthor($0) }), label: String(localized: "Your name"), isLine: true).textContentType(.name)
        }
        if let problem { Notice(kind: .error, text: Text(verbatim: problem)) }
        Button("Continue") {
            hideKeyboard()
            problem = nil
            guard let found = Address(typed) else { return isWrong = true }
            do { line = try app.publicLine(of: found); address = found } catch { problem = AppModel.words(error) }
        }
        .buttonStyle(MicaButton(kind: .primary, isWide: true))
        .disabled(typed.isEmpty || app.author.isEmpty)
    }

    @ViewBuilder private func connects(_ address: Address) -> some View {
        Field(label: String(localized: "Project on \(address.host.name)")) {
            CodeBox(text: address.path)
            Button("Change the address") { self.address = nil; problem = nil }.buttonStyle(MicaButton(kind: .ghost)).disabled(isConnecting)
        }
        KeyView(line: line, address: address)
        if let problem {
            Notice(kind: .error, text: Text("The phone could not open the website. Check the address and the key, then try again."), detail: problem)
        }
        Button { connect(address) } label: {
            HStack(spacing: 8) {
                if isConnecting { ProgressView().tint(Color.onMalachite) }
                Text(isConnecting ? "Connecting…" : "Connect")
            }
        }
        .buttonStyle(MicaButton(kind: .primary, isWide: true))
        .disabled(isConnecting)
    }

    private func connect(_ address: Address) {
        isConnecting = true
        problem = nil
        Task {
            do {
                try await app.connect(address)
                typed = ""
                done?()
            } catch { problem = AppModel.words(error) }
            isConnecting = false
        }
    }
}

/// The key of this phone for one project, and the way to the page of the host that takes it.
struct KeyView: View {
    let line: String
    let address: Address

    var body: some View {
        Field(label: String(localized: "Key of this phone"),
              help: String(localized: "Add it there as a deploy key, and select “\(address.host.writeOption)”. To take the access away, remove the key there.")) {
            CodeBox(text: line)
            ShareLink(item: line) { Titled("share", "Share the key") }.buttonStyle(MicaButton(isWide: true))
            Link(destination: address.keysPage) { Text("Open the deploy keys on \(address.host.name)") }.buttonStyle(MicaButton(isWide: true))
        }
    }
}

/// A website that does not open: its folder is damaged, or its model needs a newer app.
struct BrokenView: View {
    let website: Website
    @Environment(AppModel.self) private var app
    @State private var tries = false

    var body: some View {
        NavigationStack {
            Page(title: website.name, isLarge: true) {
                Help(verbatim: website.address.text)
            } content: {
                Notice(kind: .error, text: Text("This website does not open."), detail: app.problems[website.id])
                Button { tries = true; Task { await app.openAgain(website); tries = false } } label: { if tries { ProgressView().tint(Color.onMalachite) } else { Text("Try again") } }
                    .buttonStyle(MicaButton(kind: .primary, isWide: true)).disabled(tries)
                TakeOffButton(website: website, hasDrafts: true)
            }
            .toolbar { ToolbarItem(placement: .topBarLeading) { WebsitesButton() } }
        }
    }
}

struct TakeOffButton: View {
    let website: Website
    let hasDrafts: Bool
    var done: () -> Void = {}
    @Environment(AppModel.self) private var app
    @State private var asks = false

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button("Take the website off this phone") { asks = true }.buttonStyle(MicaButton(kind: .danger, isWide: true))
                .confirmationDialog("Take the website off this phone?", isPresented: $asks, titleVisibility: .visible) {
                    Button("Take it off", role: .destructive) { done(); Task { await app.disconnect(website) } }
                } message: { Text("The website itself stays as it is.") }
            if hasDrafts { Help("This also removes what is not published yet.") }
        }
    }
}

/// The logo opens the websites of this phone.
struct WebsitesButton: View {
    @State private var shows = false

    var body: some View {
        Button { shows = true } label: {
            HStack(spacing: 6) {
                Image(decorative: "mica").resizable().frame(width: 32, height: 32)
                Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(Color.inkSubtle)
            }
            .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Websites")
        .sheet(isPresented: $shows) { WebsitesView() }
    }
}

struct WebsitesView: View {
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Sheet {
            Page(title: String(localized: "Websites")) {
                Card {
                    ForEach(app.websites) { website in
                        if website != app.websites.first { Line() }
                        Button { dismiss(); app.show(website) } label: { row(website) }.buttonStyle(RowButton())
                            .accessibilityAddTraits(website.id == app.current ? .isSelected : [])
                    }
                }
                NavigationLink { SetupView { dismiss() } } label: { Titled("plus", "Add a website") }.buttonStyle(MicaButton(isWide: true))
            }
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }

    private func row(_ website: Website) -> some View {
        HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(verbatim: website.name).text(.strong).foregroundStyle(Color.ink)
                Text(verbatim: website.address.text).text(.help).foregroundStyle(Color.inkSubtle).lineLimit(1).truncationMode(.middle)
                if let summary = app.workspace(of: website)?.summary { StatusPill(kind: summary.kind, text: summary.text).padding(.top, 4) }
                else if app.problems[website.id] != nil { StatusPill(kind: .error, text: "Needs your attention").padding(.top, 4) }
            }
            Spacer(minLength: 0)
            if website.id == app.current { Image(systemName: "checkmark").font(.body.weight(.semibold)).foregroundStyle(Color.malachite) }
        }
        .multilineTextAlignment(.leading).padding(.vertical, 6)
    }
}
