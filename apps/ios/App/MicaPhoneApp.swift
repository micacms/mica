import MicaContent
import MicaGit
import Network
import Observation
import SwiftUI

@main
struct MicaPhoneApp: App {
    @State private var app = AppModel()
    @Environment(\.scenePhase) private var phase

    init() { Look.apply() }

    var body: some Scene {
        WindowGroup {
            Group {
                if let workspace = app.workspace {
                    // Another website starts at its first screen.
                    MainView(workspace: workspace).id(ObjectIdentifier(workspace))
                } else if let website = app.website { BrokenView(website: website) } else { SetupView() }
            }
            .environment(app)
            .tint(Color.malachite)
            .task { for await path in NWPathMonitor() where path.status == .satisfied { app.each { await $0.networkReturned() } } }
            .onChange(of: phase, initial: true) { _, now in
                if now == .active { Task { await app.wake() } } else { app.saveAll() }
            }
            .onChange(of: app.outdated) { _, website in if let website { app.open(website) } }
        }
    }
}

/// A website that this phone is connected to.
struct Website: Identifiable, Equatable {
    let address: Address
    /// As the model of the website names it.
    var name: String
    var id: String { address.text }
}

/// The websites on this phone. Each one has its own folder and its own deploy key. All of them stay open, so that a change that waits goes out too.
/// The folders say which websites there are. The settings only know their order and names: iOS can start the app before it can read the settings.
@MainActor @Observable
final class AppModel {
    private(set) var websites: [Website] = []
    /// The one on the screen.
    private(set) var current: Website.ID?
    private var workspaces: [Website.ID: Workspace] = [:]
    /// Why a website does not open.
    private(set) var problems: [Website.ID: String] = [:]
    private var connecting: Set<Website.ID> = []
    private(set) var author = ""

    var website: Website? { websites.first { $0.id == current } }
    var workspace: Workspace? { current.flatMap { workspaces[$0] } }
    /// Its model changed on the Git host.
    var outdated: Website? { websites.first { workspaces[$0.id]?.isOutdated == true } }
    func workspace(of website: Website) -> Workspace? { workspaces[website.id] }

    private static let settings = UserDefaults.standard, files = FileManager.default
    private static let support = URL.applicationSupportDirectory, folders = support.appending(path: "sites")
    /// In the folder of the website that has the one key from before.
    private static let oldKey = ".git/mica-old-key"
    static func folder(of address: Address) -> URL { folders.appending(path: address.text.replacingOccurrences(of: "/", with: "~")) }
    private static func isClone(_ folder: URL) -> Bool { files.fileExists(atPath: folder.appending(path: ".git/HEAD").path) }

    init() {
        load()
        if let website { open(website) }
    }

    /// Reads which websites there are. It writes no setting: what it reads can be empty when the phone is locked.
    private func load() {
        takeOver()
        let names = Self.settings.dictionary(forKey: "names") as? [String: String] ?? [:], order = Self.settings.stringArray(forKey: "order") ?? []
        let found = ((try? Self.files.contentsOfDirectory(atPath: Self.folders.path)) ?? []).compactMap { Address($0.replacingOccurrences(of: "~", with: "/")) }
            .filter { Self.isClone(Self.folder(of: $0)) }
        websites = found.map { Website(address: $0, name: names[$0.text] ?? $0.path) }
            .sorted { (order.firstIndex(of: $0.id) ?? .max, $0.id) < (order.firstIndex(of: $1.id) ?? .max, $1.id) }
        author = Self.settings.string(forKey: "author") ?? ""
        current = Self.settings.string(forKey: "current")
        if website == nil { current = websites.first?.id }
    }

    /// After a change by a person.
    private func store() {
        Self.settings.set(websites.map(\.id), forKey: "order")
        Self.settings.set(Dictionary(websites.map { ($0.id, $0.name) }) { $1 }, forKey: "names")
        Self.settings.set(current, forKey: "current")
    }

    func setAuthor(_ name: String) {
        author = name
        Self.settings.set(name, forKey: "author")
        for workspace in workspaces.values { workspace.author = name }
    }

    /// A phone from the time of one website on GitLab. The folder moves in one step, so an end in the middle does no harm.
    private func takeOver() {
        let old = Self.support.appending(path: "site")
        guard Self.isClone(old) else { return }
        let lines = ((try? String(contentsOf: old.appending(path: ".git/config"), encoding: .utf8)) ?? "").split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }
        let origin = lines.first { $0.hasPrefix("url = ") }.flatMap { Address(String($0.dropFirst(6))) }
        guard let address = origin ?? Self.settings.string(forKey: "project").flatMap({ Address("gitlab.com/\($0)") }), !Self.isClone(Self.folder(of: address)),
              (try? Data().write(to: old.appending(path: Self.oldKey))) != nil else { return }
        try? Self.files.createDirectory(at: Self.folders, withIntermediateDirectories: true)
        try? Self.files.moveItem(at: old, to: Self.folder(of: address))
    }

    // MARK: Open

    func remote(of address: Address) throws -> Remote {
        try address.remote(key: KeyStore.key(for: address, takesOld: Self.files.fileExists(atPath: Self.folder(of: address).appending(path: Self.oldKey).path)))
    }

    func publicLine(of address: Address) throws -> String { try remote(of: address).publicLine }

    /// Opens a website, or opens it again.
    func open(_ website: Website) {
        problems[website.id] = nil
        do {
            let workspace = try Workspace(folder: Self.folder(of: website.address), remote: remote(of: website.address), author: author,
                                          language: Bundle.main.preferredLocalizations.first ?? "en")
            workspaces[website.id] = workspace
            if let name = workspace.label, name != website.name, let index = websites.firstIndex(where: { $0.id == website.id }) {
                websites[index].name = name
                store()
            }
            Task { await workspace.refresh() }
        } catch {
            workspaces[website.id] = nil
            problems[website.id] = Self.words(error)
        }
    }

    /// Opens a website that did not open. Its model can be correct on the host by now.
    func openAgain(_ website: Website) async {
        open(website)
        guard workspaces[website.id] == nil, let remote = try? remote(of: website.address) else { return }
        let folder = Self.folder(of: website.address)
        await Task.detached { try? Workspace.catchUp(folder, remote: remote) }.value
        if workspaces[website.id] == nil, websites.contains(where: { $0.id == website.id }) { open(website) }
    }

    /// The app is on the screen: the phone is not locked, and everything can be read.
    func wake() async {
        if websites.isEmpty, connecting.isEmpty { load() }
        if author.isEmpty { author = Self.settings.string(forKey: "author") ?? "" }
        for workspace in workspaces.values { Task { await workspace.refresh() } }
        if let website, workspaces[website.id] == nil { await openAgain(website) }
        await openOthers()
    }

    /// The others after the one on the screen, each after a pause: the start of the core needs a moment.
    func openOthers() async {
        for website in websites where workspaces[website.id] == nil {
            try? await Task.sleep(for: .seconds(1))
            guard workspaces[website.id] == nil, websites.contains(where: { $0.id == website.id }) else { continue }
            await openAgain(website)
        }
    }

    func show(_ website: Website) {
        workspace?.saveAll()
        current = website.id
        store()
        if let workspace { Task { await workspace.refresh() } } else { open(website) }
    }

    func each(_ action: @escaping (Workspace) async -> Void) { for workspace in workspaces.values { Task { await action(workspace) } } }
    func saveAll() { for workspace in workspaces.values { workspace.saveAll() } }

    // MARK: Connect

    /// Clones the website next to the others, and shows it. A website that is on the phone already stays as it is, with its drafts.
    func connect(_ address: Address) async throws {
        if let known = websites.first(where: { $0.id.lowercased() == address.text.lowercased() }) { return show(known) }
        guard connecting.insert(address.text).inserted else { throw EngineError(message: String(localized: "The app is still busy.")) }
        defer { connecting.remove(address.text) }
        let folder = Self.folder(of: address), isHere = Self.isClone(folder)
        if !isHere {
            let remote = try remote(of: address), new = Self.folders.appending(path: ".new-\(UUID().uuidString)")
            defer { try? Self.files.removeItem(at: new) }
            try await Task.detached {
                try FileManager.default.createDirectory(at: new.deletingLastPathComponent(), withIntermediateDirectories: true)
                try Workspace.clone(remote, to: new)
            }.value
            // The rest of a website that went off the phone while something still ran.
            if !Self.isClone(folder) { try? Self.files.removeItem(at: folder) }
            try Self.files.moveItem(at: new, to: folder)
        }
        let website = Website(address: address, name: address.path)
        open(website)
        guard let workspace = workspaces[website.id] else {
            let problem = problems.removeValue(forKey: website.id) ?? ""
            if !isHere { try? Self.files.removeItem(at: folder) }
            throw EngineError(message: problem)
        }
        websites.append(Website(address: address, name: workspace.label ?? address.path))
        show(website)
    }

    /// Takes the website off this phone. The key stays, for another connection later.
    func disconnect(_ website: Website) async {
        await workspaces[website.id]?.close()
        workspaces[website.id] = nil
        problems[website.id] = nil
        try? Self.files.removeItem(at: Self.folder(of: website.address))
        websites.removeAll { $0.id == website.id }
        if current == website.id { current = websites.first?.id }
        store()
        if let next = self.website { show(next) }
    }

    static func words(_ error: Error) -> String { (error as? SiteError)?.detail ?? error.localizedDescription }
}
