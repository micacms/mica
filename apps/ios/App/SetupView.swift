import MicaContent
import MicaGit
import SwiftUI

/// Connects a website: first its address, then the key. The person who looks after the website does this once.
/// It is a page behind the first screen, and behind the list of the websites.
struct SetupView: View {
    @Environment(AppModel.self) private var app
    let done: () -> Void
    /// Stays when the app ends while a person brings the key to the Git host.
    @AppStorage("typed") private var typed = ""
    @State private var address: Address?
    @State private var line = ""
    @State private var isWrong = false
    @State private var isConnecting = false
    @State private var problem: String?
    /// The host takes the key, but no change.
    @State private var isReadOnly = false

    var body: some View {
        ScrollView {
            Card { VStack(alignment: .leading, spacing: 20) { if let address { connects(address) } else { asks } }.padding(16) }
                .padding(16).frame(maxWidth: 480).frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color.ground)
        .navigationTitle("Connect a website").navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(isConnecting).interactiveDismissDisabled(isConnecting)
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
            Notice(kind: .error, text: isReadOnly ? Text("The key can only read. Remove it on \(address.host.name), add it again and select “\(address.host.writeOption)”.")
                : Text("The phone could not open the website. Check the address and the key, then try again."), detail: problem)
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
        isReadOnly = false
        Task {
            do {
                try await app.connect(address)
                typed = ""
                done()
            } catch {
                if case SiteError.readOnly = error { isReadOnly = true }
                problem = AppModel.words(error)
            }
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
                Help(verbatim: website.id)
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
                } message: { if website.address == nil { Text("You can start the demo again at any time.") } else { Text("The website itself stays as it is.") } }
            if hasDrafts { Help("This also removes what is not published yet.") }
        }
    }
}
