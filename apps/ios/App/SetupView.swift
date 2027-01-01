import MicaContent
import MicaGit
import SwiftUI

/// Connects a website with a key: first its address, then the key. The person who looks after the website does this once.
struct SetupView: View {
    @Environment(AppModel.self) private var app
    let done: () -> Void
    /// Stays when the app ends while a person brings the key to the Git host.
    @AppStorage("typed") private var typed = ""
    @State private var address: Address?
    @State private var line = ""
    @State private var isWrong = false
    @State private var connector = Connector()
    private var isConnecting: Bool { connector.isRunning }
    @State private var problem: String?
    /// The address whose key a person brings to the host, and who does it. Both stay too: somebody else can need some days.
    @AppStorage("asked") private var asked = ""
    @AppStorage("way") private var way = ""
    /// The app was not on the screen since the last try.
    @State private var wasAway = false
    @Environment(\.scenePhase) private var phase

    /// Why the phone does not get in, as far as a person can do something about it.
    private enum Obstacle { case newKey, readOnly, offline, other }

    private var obstacle: Obstacle {
        guard let problem = connector.problem else { return .other }
        switch problem {
        case SiteError.readOnly: return .readOnly
        case SiteError.offline: return .offline
        // The host says no more than that. A project that it does not find is another thing.
        case SiteError.refused(let text) where !text.contains("found"): return .newKey
        default: return .other
        }
    }

    var body: some View {
        ListPage(title: String(localized: "Connect a website")) {
            // The host knows the key, so the form is done.
            if connector.asksPerson || connector.work.map({ $0.step != .asking }) == true {
                ConnectorRows(connector: connector)
            } else if let address {
                connects(address)
            } else {
                asks
            }
        }
        .safeAreaBar(edge: .bottom) { if !connector.asksPerson { bottom.padding(.horizontal, 20).padding(.bottom, 8) } }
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
        Section {
            Field(
                label: String(localized: "Address of the project"), help: String(localized: "On GitLab or GitHub, as the browser shows it."),
                issue: isWrong ? String(localized: "This is not a project on gitlab.com or github.com.") : nil
            ) {
                TextInput(text: $typed, label: String(localized: "Address of the project"), prompt: "github.com/name/website", isLine: true)
                    .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL)
                    .onChange(of: typed) { isWrong = false }
            }
            NameInput()
        }
        if let problem { Notice(kind: .error, text: Text(verbatim: problem)).bare() }
    }

    @ViewBuilder private func connects(_ address: Address) -> some View {
        Section {
            Code(address.path, label: Text("Project on \(address.host.name)"))
            Button("Change the address") {
                self.address = nil
                connector.forget()
                asked = ""
            }.disabled(isConnecting)
        }
        if let problem = connector.problem.map(AppModel.words) {
            switch obstacle {
            case .newKey: Notice(kind: .warning, text: Text("\(address.host.name) does not know the key of this phone yet."), detail: problem).bare()
            case .readOnly:
                Notice(
                    kind: .error,
                    text: Text("The key can only read. Remove it on \(address.host.name), add it again and select “\(address.host.writeOption)”."),
                    detail: problem
                ).bare()
            case .offline: Notice(kind: .warning, text: Text("No connection. Try again when the network is back."), detail: problem).bare()
            case .other:
                Notice(kind: .error, text: Text("The phone could not open the website. Check the address and the key, then try again."), detail: problem).bare()
            }
        }
        AccessView(address: address, line: line, way: $way)
        if connector.work?.isStuck == true { Help("This takes longer than usual. It still runs.").bareText() }
    }

    /// The next step, at the bottom of the page.
    @ViewBuilder private var bottom: some View {
        if isConnecting {
            VStack(spacing: 8) {
                if connector.work?.step == .asking, let address { Working("Asking \(address.host.name)…", tint: .inkSubtle).font(.subheadline) }
                StopButton(connector: connector)
            }
        } else if let address {
            Button("Connect") { connect(address) }.mainButton().disabled(way.isEmpty)
        } else {
            Button("Continue") { goOn() }.mainButton().disabled(typed.isEmpty || app.author.isEmpty)
        }
    }

    private func goOn() {
        hideKeyboard()
        problem = nil
        guard let found = Address(typed) else {
            isWrong = true
            return
        }
        do {
            line = try app.publicLine(of: found) ?? ""
            if asked != found.text { (asked, way) = (found.text, "") }
            address = found
        } catch { problem = AppModel.words(error) }
    }

    private func connect(_ address: Address) {
        connector.start(address, in: app) {
            (typed, asked, way) = ("", "", "")
            done()
        }
    }
}

/// The way to one more website, in a sheet.
struct SetupSheet: View {
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            ConnectView { dismiss() }.toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel", role: .cancel) { dismiss() } } }
        }.tint(Color.malachite)
    }
}

/// A website that does not open: its folder is damaged, or its model needs a newer app.
struct BrokenView: View {
    let website: Website
    @Environment(AppModel.self) private var app
    @State private var tries = false

    var body: some View {
        NavigationStack {
            ListPage(title: website.name, isLarge: true) {
                Notice(kind: .error, text: Text("This website does not open."), detail: app.problems[website.id]).bare()
                Section {
                    Button {
                        tries = true
                        Task {
                            await app.openAgain(website)
                            tries = false
                        }
                    } label: {
                        if tries { Working("Opening the website…", tint: .inkSubtle) } else { Text("Try again") }
                    }.allowsHitTesting(!tries)
                }
                TakeOffButton(website: website, hasDrafts: true)
            }
            .toolbar { ToolbarItem(placement: .topBarLeading) { WebsitesMenu() }.sharedBackgroundVisibility(.hidden) }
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
        Section {
            Button("Take the website off this phone", role: .destructive) { asks = true }.tint(.danger)
                .confirmationDialog("Take the website off this phone?", isPresented: $asks, titleVisibility: .visible) {
                    Button("Take it off", role: .destructive) {
                        done()
                        Task { await app.disconnect(website) }
                    }
                } message: {
                    if website.address == nil { Text("You can start the demo again at any time.") } else { Text("The website itself stays as it is.") }
                }
        } footer: {
            if hasDrafts { Text("This also removes what is not published yet.") }
        }
    }
}
