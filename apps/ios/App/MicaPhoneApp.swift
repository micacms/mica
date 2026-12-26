import MicaContent
import Observation
import SwiftUI

@main
struct MicaPhoneApp: App {
    @State private var app = AppModel()

    init() { Look.apply() }

    var body: some Scene {
        WindowGroup {
            Group {
                if let workspace = app.workspace { MainView(workspace: workspace) } else { SetupView() }
            }
            .environment(app)
            .tint(Color.malachite)
        }
    }
}

/// The connection of this phone to one website.
@MainActor @Observable
final class AppModel {
    private(set) var workspace: Workspace?
    private(set) var publicLine = ""
    private(set) var isConnecting = false
    /// Why the connection failed, as the Git host or the system says it.
    private(set) var problem: String?
    var project: String { didSet { UserDefaults.standard.set(project, forKey: "project") } }
    var author: String {
        didSet {
            UserDefaults.standard.set(author, forKey: "author")
            workspace?.author = author
        }
    }

    /// The fingerprints from docs.gitlab.com/user/gitlab_com
    private static let gitlab: Set<String> = [
        "eUXGGm1YGsMAS7vkcx6JOJdOGHPem5gQp4taiCfCLB8",
        "ROQFvPThGrW4RuWLoL9tq9I9zJ42fK4XywyRtbOz/EQ",
        "HbW3g8zUjNSksFbqTiUWPWg2Bq1x8xdGUrliXFzSnUw",
    ]
    static let folder = URL.applicationSupportDirectory.appending(path: "site")

    init() {
        project = UserDefaults.standard.string(forKey: "project") ?? ""
        author = UserDefaults.standard.string(forKey: "author") ?? ""
        do {
            publicLine = try KeyStore.key().publicLine
            if FileManager.default.fileExists(atPath: Self.folder.path) { try open() }
        } catch { problem = "\(error)" }
    }

    private func remote() throws -> Remote {
        try Remote(url: "ssh://git@gitlab.com/\(project).git", hostFingerprints: Self.gitlab, key: KeyStore.key())
    }

    private func open() throws { workspace = try Workspace(folder: Self.folder, remote: remote(), author: author, language: Bundle.main.preferredLocalizations.first ?? "en") }

    func connect() async {
        isConnecting = true
        problem = nil
        defer { isConnecting = false }
        project = project.trimmingCharacters(in: .whitespaces.union(["/"]))
        do {
            let remote = try remote(), folder = Self.folder
            try await Task.detached {
                try? FileManager.default.removeItem(at: folder)
                try FileManager.default.createDirectory(at: folder.deletingLastPathComponent(), withIntermediateDirectories: true)
                try Workspace.clone(remote, to: folder)
            }.value
            try open()
        } catch {
            try? FileManager.default.removeItem(at: Self.folder)
            problem = "\(error)"
        }
    }

    /// Takes the website off this phone. The key stays.
    func disconnect() async {
        await workspace?.close()
        workspace = nil
        try? FileManager.default.removeItem(at: Self.folder)
    }
}
