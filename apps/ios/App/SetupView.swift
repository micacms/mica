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
    /// The try that runs, and how far it is.
    @State private var attempt: Task<Void, Never>?
    @State private var step: CloneStep?
    private var isConnecting: Bool { attempt != nil }
    @State private var problem: String?
    /// The address whose key a person brings to the host, and who does it. Both stay too: somebody else can need some days.
    @AppStorage("asked") private var asked = ""
    @AppStorage("way") private var way = ""
    @State private var obstacle = Obstacle.other
    /// The app was not on the screen since the last try.
    @State private var wasAway = false
    @Environment(\.scenePhase) private var phase

    /// Why the phone does not get in, as far as a person can do something about it.
    private enum Obstacle { case newKey, readOnly, offline, other }

    var body: some View {
        ScrollView {
            Card { VStack(alignment: .leading, spacing: 20) { if let address { connects(address) } else { asks } }.padding(16) }
                .padding(16).frame(maxWidth: 480).frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Color.ground)
        .navigationTitle("Connect a website").navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(isConnecting).interactiveDismissDisabled(isConnecting)
        .onAppear {
            guard address == nil, !asked.isEmpty, let known = Address(typed), known.text == asked, let key = try? app.publicLine(of: known) else { return }
            (line, address) = (key, known)
            if !way.isEmpty { connect(known) }
        }
        .onChange(of: phase) { _, now in
            if now == .background { wasAway = true }
            guard now == .active, wasAway else { return }
            wasAway = false
            if let address, !way.isEmpty, !isConnecting { connect(address) }
        }
    }

    @ViewBuilder private var asks: some View {
        Field(
            label: String(localized: "Address of the project"), help: String(localized: "On GitLab or GitHub, as the browser shows it."),
            issue: isWrong ? String(localized: "This is not a project on gitlab.com or github.com.") : nil
        ) {
            TextInput(text: $typed, label: String(localized: "Address of the project"), prompt: "github.com/name/website", isWrong: isWrong, isLine: true)
                .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                .onChange(of: typed) { isWrong = false }
        }
        Field(label: String(localized: "Your name"), help: String(localized: "The history of the website shows who changed something.")) {
            TextInput(text: Binding(get: { app.author }, set: { app.setAuthor($0) }), label: String(localized: "Your name"), isLine: true).textContentType(
                .name)
        }
        if let problem { Notice(kind: .error, text: Text(verbatim: problem)) }
        Button("Continue") {
            hideKeyboard()
            problem = nil
            guard let found = Address(typed) else {
                isWrong = true
                return
            }
            do {
                line = try app.publicLine(of: found)
                if asked != found.text { (asked, way) = (found.text, "") }
                address = found
            } catch { problem = AppModel.words(error) }
        }
        .buttonStyle(MicaButton(kind: .primary, isWide: true))
        .disabled(typed.isEmpty || app.author.isEmpty)
    }

    @ViewBuilder private func connects(_ address: Address) -> some View {
        Field(label: String(localized: "Project on \(address.host.name)")) {
            CodeBox(text: address.path)
            Button("Change the address") {
                self.address = nil
                problem = nil
                asked = ""
            }.buttonStyle(MicaButton(kind: .ghost)).disabled(isConnecting)
        }
        AccessView(address: address, line: line, way: $way)
        if let problem {
            switch obstacle {
            case .newKey: Notice(kind: .warning, text: Text("\(address.host.name) does not know the key of this phone yet."), detail: problem)
            case .readOnly:
                Notice(
                    kind: .error,
                    text: Text("The key can only read. Remove it on \(address.host.name), add it again and select “\(address.host.writeOption)”."),
                    detail: problem)
            case .offline: Notice(kind: .warning, text: Text("No connection. Try again when the network is back."), detail: problem)
            case .other:
                Notice(kind: .error, text: Text("The phone could not open the website. Check the address and the key, then try again."), detail: problem)
            }
        }
        Button {
            connect(address)
        } label: {
            HStack(spacing: 8) {
                if isConnecting { ProgressView().tint(Color.onMalachite) }
                Text(isConnecting ? "Connecting…" : "Connect")
            }
        }
        .buttonStyle(MicaButton(kind: .primary, isWide: true))
        .disabled(isConnecting || way.isEmpty)
        if let attempt {
            VStack(alignment: .leading, spacing: 8) {
                switch step {
                case .receiving(let part, let bytes):
                    ProgressView(value: part)
                    Help("Getting the website: \(bytes.formatted(.byteCount(style: .file).locale(Speech.shared.locale)))")
                case .writing(let part):
                    ProgressView(value: part)
                    Help("Almost done…")
                case nil: Help("Asking \(address.host.name)…")
                }
                Button("Cancel") { attempt.cancel() }.buttonStyle(MicaButton(kind: .ghost)).disabled(attempt.isCancelled)
            }
            .tint(Color.malachite)
        }
    }

    private func connect(_ address: Address) {
        problem = nil
        step = nil
        attempt = Task {
            defer { attempt = nil }
            do {
                try await app.connect(address) { step = $0 }
                (typed, asked, way) = ("", "", "")
                done()
            } catch is CancellationError {
            } catch {
                obstacle =
                    switch error {
                    case SiteError.readOnly: .readOnly
                    case SiteError.offline: .offline
                    // The host says no more than that. A project that it does not find is another thing.
                    case SiteError.refused(let text) where !text.contains("found"): .newKey
                    default: .other
                    }
                problem = AppModel.words(error)
            }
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
                Button {
                    tries = true
                    Task {
                        await app.openAgain(website)
                        tries = false
                    }
                } label: {
                    if tries { ProgressView().tint(Color.onMalachite) } else { Text("Try again") }
                }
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
                    Button("Take it off", role: .destructive) {
                        done()
                        Task { await app.disconnect(website) }
                    }
                } message: {
                    if website.address == nil { Text("You can start the demo again at any time.") } else { Text("The website itself stays as it is.") }
                }
            if hasDrafts { Help("This also removes what is not published yet.") }
        }
    }
}
