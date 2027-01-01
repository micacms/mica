import AuthenticationServices
import MicaContent
import MicaGit
import SwiftUI

/// The sign-in with GitHub. Without the registration of the app at GitHub, as in a build of somebody else, there is only the way with a key.
extension AppModel {
    static let github: GitHub? = {
        func fact(_ name: String) -> String { (Bundle.main.object(forInfoDictionaryKey: name) as? String ?? "").trimmingCharacters(in: .whitespaces) }
        #if DEBUG
            // The server of scripts/check-web.sh
            if let host = UserDefaults.standard.string(forKey: "github").flatMap(URL.init(string:)) {
                return GitHub(id: "check-id", secret: "check-secret", slug: "check").at(host)
            }
        #endif
        let app = GitHub(id: fact("MicaGitHubID"), secret: fact("MicaGitHubSecret"), slug: fact("MicaGitHubSlug"))
        return app.id.isEmpty || app.secret.isEmpty || app.slug.isEmpty ? nil : app
    }()

    /// False when the person closed the page.
    func signIn(_ session: WebAuthenticationSession) async throws -> Bool {
        guard let github = Self.github else { return false }
        let attempt = github.attempt()
        guard let answer = try await Self.visit(attempt.page, session), let token = try await github.token(for: answer, attempt) else { return false }
        let person = try await github.person(token)
        let old = try? KeyStore.token()
        try KeyStore.setToken(token)
        // GitHub keeps each access until somebody ends it.
        if let old, old != token { Task { try? await github.signOut(old) } }
        setLogin(person.login)
        if author.isEmpty { setAuthor(person.name ?? person.login) }
        openSignedIn()
        return true
    }

    /// The page of GitHub where a person chooses the projects for Mica.
    func chooseProjects(_ session: WebAuthenticationSession) async throws {
        if let github = Self.github { _ = try await Self.visit(github.choice, session) }
    }

    func projects() async throws -> [GitHub.Project] {
        guard let github = Self.github, let token = try KeyStore.token() else { throw SiteError.signedOut("Nobody signed in.") }
        return try await github.projects(token)
    }

    /// The access always leaves this phone. False when GitHub did not hear it, such as without a network.
    func signOut() async throws -> Bool {
        var isEnded = true
        if let github = Self.github, let token = try KeyStore.token() {
            // Somebody can have taken the access back at GitHub already.
            do { try await github.signOut(token) } catch SiteError.signedOut {} catch SiteError.refused {} catch { isEnded = false }
        }
        try KeyStore.setToken(nil)
        setLogin(nil)
        openSignedIn()
        return isEnded
    }

    /// The keychain keeps the access when somebody deletes the app. After a new installation nobody is signed in, so it goes.
    func forgetOldAccess() {
        guard !websites.contains(where: Self.isSignedIn), let token = try? KeyStore.token() else { return }
        try? KeyStore.setToken(nil)
        Task { try? await Self.github?.signOut(token) }
    }

    /// Nil when the person closed the page.
    private static func visit(_ page: URL, _ session: WebAuthenticationSession) async throws -> URL? {
        do { return try await session.authenticate(using: page, callback: .customScheme(GitHub.scheme), additionalHeaderFields: [:]) } catch let error
            as ASWebAuthenticationSessionError where error.code == .canceledLogin
        { return nil }
    }
}

/// The first page for a new website: with GitHub, or with a key.
struct ConnectView: View {
    let done: () -> Void
    @Environment(AppModel.self) private var app
    @Environment(\.webAuthenticationSession) private var session
    /// A person brings a key to the Git host: that goes on where it was.
    @AppStorage("typed") private var typed = ""
    @State private var takesKey = false
    @State private var showsProjects = false
    @State private var isBusy = false
    @State private var problem: String?

    var body: some View {
        if AppModel.github == nil { SetupView(done: done) } else { choice }
    }

    private var choice: some View {
        ListPage(title: String(localized: "Connect a website")) {
            Section {
                Button {
                    if app.login == nil { signIn() } else { showsProjects = true }
                } label: {
                    row("GitHub", app.login.map { "Signed in as \($0)" } ?? "Sign in, and choose your website.", "person.crop.circle", isBusy)
                }.allowsHitTesting(!isBusy)
                Button {
                    takesKey = true
                } label: {
                    row("GitLab, or with a key", "For GitLab, or when somebody else gives this phone access.", "key")
                }
            } header: {
                Text("Where is the project of your website?")
            } footer: {
                Text("The website must use Mica. If you do not know where its project is, ask the person who looks after it.")
            }
            if let problem { Notice(kind: .error, text: Text("The sign-in did not work. Try again."), detail: problem).bare() }
        }
        .navigationDestination(isPresented: $showsProjects) { ProjectsView(done: done) }
        .navigationDestination(isPresented: $takesKey) { SetupView(done: done) }
        .onAppear { if !typed.isEmpty { takesKey = true } }
    }

    private func row(_ title: LocalizedStringKey, _ words: LocalizedStringKey, _ symbol: String, _ isBusy: Bool = false) -> some View {
        HStack(spacing: 12) {
            Label {
                VStack(alignment: .leading, spacing: 2) {
                    Text(title).foregroundStyle(Color.ink)
                    Text(words).font(.subheadline).foregroundStyle(Color.inkSubtle)
                }
            } icon: {
                Image(systemName: symbol).foregroundStyle(Color.malachite)
            }
            Spacer(minLength: 0)
            if isBusy {
                ProgressView()
            } else {
                Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(Color(.tertiaryLabel)).accessibilityHidden(true)
            }
        }.contentShape(.rect)
    }

    private func signIn() {
        (isBusy, problem) = (true, nil)
        Task {
            var isIn = false
            do { isIn = try await app.signIn(session) } catch { problem = AppModel.words(error) }
            isBusy = false
            // The page of GitHub still leaves the screen: a new page loses its title in that moment.
            if isIn {
                try? await Task.sleep(for: .seconds(0.6))
                showsProjects = true
            }
        }
    }
}

/// The projects at GitHub that Mica can open. A tap brings one to the phone.
struct ProjectsView: View {
    let done: () -> Void
    @Environment(AppModel.self) private var app
    @Environment(\.webAuthenticationSession) private var session
    @State private var projects: [GitHub.Project]?
    @State private var connector = Connector()
    @State private var problem: Error?
    @State private var text = ""

    var body: some View {
        ListPage(title: String(localized: "Choose a project")) {
            if connector.isRunning {
                ConnectorRows(connector: connector)
            } else {
                if let problem = connector.problem ?? problem { notice(problem) }
                if let projects { if projects.isEmpty { none } else { list(projects) } } else if problem == nil { Working("Asking GitHub…", tint: .inkSubtle) }
            }
        }
        .safeAreaBar(edge: .bottom) {
            if connector.isRunning, !connector.asksPerson { StopButton(connector: connector).padding(.horizontal, 20).padding(.bottom, 8) }
        }
        .navigationBarBackButtonHidden(connector.isRunning).interactiveDismissDisabled(connector.isRunning)
        .task { if projects == nil { await load() } }
        .refreshable { await load() }
    }

    @ViewBuilder private func list(_ projects: [GitHub.Project]) -> some View {
        let words = text.trimmingCharacters(in: .whitespaces)
        let found = words.isEmpty ? projects : projects.filter { $0.address.path.localizedStandardContains(words) }
        if projects.count > 12 {
            Section { TextField("Search", text: $text).textInputAutocapitalization(.never).autocorrectionDisabled().submitLabel(.search) }
        }
        Section {
            ForEach(found) { project in
                Button {
                    connector.start(project.address, asPerson: true, in: app, done: done)
                } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: project.name).foregroundStyle(Color.ink)
                        Text(verbatim: project.owner).font(.subheadline).foregroundStyle(Color.inkSubtle)
                    }.frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
                }
            }
            if found.isEmpty { Text("Nothing found").foregroundStyle(Color.inkSubtle) }
        }
        Section {
            Button("Choose more projects on GitHub") { choose() }
        } footer: {
            Text("Mica sees only the projects that you choose there.")
        }
    }

    @ViewBuilder private var none: some View {
        Section {
            Button("Choose projects on GitHub") { choose() }
        } header: {
            Text("Mica cannot open a project yet")
        } footer: {
            Text("GitHub asks which projects Mica can open. Choose the one of your website. You can change this at any time.")
        }
        if let github = AppModel.github {
            Section {
                ShareLink(item: github.choice) { Label("Send the link", systemImage: "square.and.arrow.up") }
            } header: {
                Text("Does the project belong to somebody else?")
            } footer: {
                Text("Its owner must allow Mica once with this link. Then pull this page down to refresh it.")
            }
        }
    }

    @ViewBuilder private func notice(_ problem: Error) -> some View {
        let detail = AppModel.words(problem)
        switch problem {
        case SiteError.offline: Notice(kind: .warning, text: Text("No connection. Try again when the network is back."), detail: detail) { again }.bare()
        case SiteError.signedOut:
            Notice(kind: .warning, text: Text("GitHub does not know this phone any more."), detail: detail) { SignInButton { await load() } }.bare()
        case SiteError.readOnly: Notice(kind: .error, text: Text("You can read this project, but not change it."), detail: detail).bare()
        default: Notice(kind: .error, text: Text("The phone could not open the website."), detail: detail) { if projects == nil { again } }.bare()
        }
    }

    private var again: some View { Button("Try again") { Task { await load() } }.buttonStyle(.bordered) }

    private func load() async {
        do { (projects, problem) = (try await app.projects(), nil) } catch is CancellationError {} catch let error as URLError where error.code == .cancelled {
        } catch {
            problem = error
        }
        connector.forget()
    }

    /// Whatever the person does there, the list can be another one afterwards.
    private func choose() {
        Task {
            try? await app.chooseProjects(session)
            await load()
        }
    }
}

/// Signs in again, after somebody took the access back.
struct SignInButton: View {
    var done: () async -> Void = {}
    @Environment(AppModel.self) private var app
    @Environment(\.webAuthenticationSession) private var session
    @State private var isBusy = false
    @State private var problem: String?

    var body: some View {
        Button {
            (isBusy, problem) = (true, nil)
            Task {
                do { if try await app.signIn(session) { await done() } } catch { problem = AppModel.words(error) }
                isBusy = false
            }
        } label: {
            if isBusy { Working("Signing in…", tint: .ink) } else { Text("Sign in with GitHub") }
        }
        .buttonStyle(.bordered).allowsHitTesting(!isBusy)
        if let problem { Text(verbatim: problem).font(.subheadline).foregroundStyle(Color.danger) }
    }
}

/// GitHub does not take the access of this phone any more.
struct SignedOutNotice: View {
    let workspace: Workspace
    @Environment(AppModel.self) private var app: AppModel?
    private var isKnown: Bool { app?.login != nil }

    var body: some View {
        let text =
            isKnown
            ? Text("GitHub does not know this phone any more. Sign in again, and Mica goes on where it was. Your changes are safe on this phone.")
            : Text("You are not signed in to GitHub. Your changes are safe on this phone.")
        Notice(kind: .warning, text: text, detail: isKnown ? workspace.connection?.text : nil) { SignInButton() }
    }
}

/// The person who signed in, in the settings.
struct AccountSection: View {
    @Environment(AppModel.self) private var app
    @Environment(\.webAuthenticationSession) private var session
    @State private var asks = false
    @State private var isBusy = false
    @State private var problem: String?
    /// GitHub still has the access.
    @State private var isLeft = false
    private static let accesses = URL(string: "https://github.com/settings/apps/authorizations")!

    var body: some View {
        if isLeft, app.login == nil {
            Section {
                Notice(kind: .warning, text: Text("You are signed out on this phone, but GitHub did not answer. End the access of Mica there too.")) {
                    Link("Open the settings of GitHub", destination: Self.accesses).buttonStyle(.bordered)
                }
            } header: {
                Text(verbatim: "GitHub")
            }
        }
        if let login = app.login {
            Section {
                LabeledContent("Signed in as") { Text(verbatim: login) }
                Button("Choose projects on GitHub") { Task { try? await app.chooseProjects(session) } }
                Button(role: .destructive) {
                    asks = true
                } label: {
                    if isBusy { Working("Signing out…", tint: .ink) } else { Text("Sign out") }
                }
                .tint(.danger).allowsHitTesting(!isBusy)
                .confirmationDialog("Sign out of GitHub?", isPresented: $asks, titleVisibility: .visible) {
                    Button("Sign out", role: .destructive) { signOut() }
                } message: {
                    Text("Your websites and drafts stay on this phone. To publish, you sign in again.")
                }
                if let problem { Issue(text: problem) }
            } header: {
                Text(verbatim: "GitHub")
            }
        }
    }

    private func signOut() {
        (isBusy, problem) = (true, nil)
        Task {
            do { isLeft = try await !app.signOut() } catch { problem = AppModel.words(error) }
            isBusy = false
        }
    }
}
