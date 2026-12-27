import MicaContent
import MicaGit
import Network
import Observation
import SwiftUI

@main
struct MicaPhoneApp: App {
    @State private var app: AppModel
    @Environment(\.scenePhase) private var phase

    init() {
        Look.apply()
        let app = AppModel()
        _app = State(initialValue: app)
        Messages.start(app)
    }

    var body: some Scene {
        WindowGroup {
            Group {
                if let workspace = app.workspace {
                    // Another website starts at its first screen. In another language too: the tab bar keeps the widths of its old names.
                    MainView(workspace: workspace).id([AnyHashable(ObjectIdentifier(workspace)), app.spoken])
                } else if let website = app.website { BrokenView(website: website) } else { WelcomeView() }
            }
            .environment(app)
            .environment(\.locale, Speech.shared.locale)
            .tint(Color.malachite)
            .task { for await path in NWPathMonitor() where path.status == .satisfied { app.each { await $0.networkReturned() } } }
            .onChange(of: phase, initial: true) { _, now in
                if now == .active { Task { await app.wake() } } else { app.saveAll() }
                if now == .background { Background.finish(app) }
            }
            .onChange(of: app.outdated, initial: true) { _, website in if let website { app.open(website) } }
        }
        .backgroundTask(.appRefresh(Background.id)) { await Background.wake(app) }
    }
}

/// A website that this phone is connected to.
struct Website: Identifiable, Equatable {
    /// Nil for the demo, which is on this phone only.
    let address: Address?
    /// As the model of the website names it.
    var name: String
    var id: String { address?.text ?? Self.demo }
    static let demo = "demo"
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
    /// A tap on a message wants to see Publish.
    var asksForPublish = false
    /// The language of the screens under the settings.
    private(set) var spoken = Speech.shared.language

    var website: Website? { websites.first { $0.id == current } }
    var workspace: Workspace? { current.flatMap { workspaces[$0] } }
    /// Its model changed on the Git host.
    var outdated: Website? { websites.first { workspaces[$0.id]?.isOutdated == true } }
    func workspace(of website: Website) -> Workspace? { workspaces[website.id] }

    private static let settings = UserDefaults.standard, files = FileManager.default
    private static let support = URL.applicationSupportDirectory, folders = support.appending(path: "sites")
    /// In the folder of the website that has the one key from before.
    private static let oldKey = ".git/mica-old-key"
    static func folder(of id: Website.ID) -> URL { folders.appending(path: id.replacingOccurrences(of: "/", with: "~")) }
    private static func isClone(_ folder: URL) -> Bool { files.fileExists(atPath: folder.appending(path: ".git/HEAD").path) }

    init() {
        load()
        if let website { open(website) }
    }

    /// Reads which websites there are. It writes no setting: what it reads can be empty when the phone is locked.
    private func load() {
        takeOver()
        let names = Self.settings.dictionary(forKey: "names") as? [String: String] ?? [:], order = Self.settings.stringArray(forKey: "order") ?? []
        let found = ((try? Self.files.contentsOfDirectory(atPath: Self.folders.path)) ?? []).compactMap { name -> Website? in
            if name == Website.demo { return Website(address: nil, name: name) }
            return Address(name.replacingOccurrences(of: "~", with: "/")).map { Website(address: $0, name: names[$0.text] ?? $0.path) }
        }
        websites = found.filter { Self.isClone(Self.folder(of: $0.id)) }
            .sorted { (order.firstIndex(of: $0.id) ?? .max, $0.id) < (order.firstIndex(of: $1.id) ?? .max, $1.id) }
        author = Self.settings.string(forKey: "author") ?? ""
        readAddresses()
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
        for workspace in workspaces.values { workspace.author = signature }
    }

    /// The demo starts before the app knows the person.
    private var signature: String { author.isEmpty ? String(localized: "You") : author }

    /// A phone from the time of one website on GitLab. The folder moves in one step, so an end in the middle does no harm.
    private func takeOver() {
        let old = Self.support.appending(path: "site")
        guard Self.isClone(old) else { return }
        let lines = ((try? String(contentsOf: old.appending(path: ".git/config"), encoding: .utf8)) ?? "").split(separator: "\n").map { $0.trimmingCharacters(in: .whitespaces) }
        let origin = lines.first { $0.hasPrefix("url = ") }.flatMap { Address(String($0.dropFirst(6))) }
        guard let address = origin ?? Self.settings.string(forKey: "project").flatMap({ Address("gitlab.com/\($0)") }), !Self.isClone(Self.folder(of: address.text)),
              (try? Data().write(to: old.appending(path: Self.oldKey))) != nil else { return }
        try? Self.files.createDirectory(at: Self.folders, withIntermediateDirectories: true)
        try? Self.files.moveItem(at: old, to: Self.folder(of: address.text))
    }

    // MARK: Open

    func remote(of address: Address) throws -> Remote {
        try address.remote(key: KeyStore.key(for: address, takesOld: Self.files.fileExists(atPath: Self.folder(of: address.text).appending(path: Self.oldKey).path)))
    }

    private func remote(of website: Website) throws -> Remote { try website.address.map(remote(of:)) ?? .device }

    func publicLine(of address: Address) throws -> String { try remote(of: address).publicLine }

    /// Opens a website, or opens it again.
    func open(_ website: Website) {
        problems[website.id] = nil
        do {
            let workspace = try Workspace(folder: Self.folder(of: website.id), remote: remote(of: website), author: signature,
                                          language: Speech.shared.language)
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
        guard workspaces[website.id] == nil, let remote = try? remote(of: website) else { return }
        let folder = Self.folder(of: website.id)
        await Task.detached { try? Workspace.catchUp(folder, remote: remote) }.value
        if workspaces[website.id] == nil, websites.contains(where: { $0.id == website.id }) { open(website) }
    }

    /// The app is on the screen: the phone is not locked, and everything can be read.
    func wake() async {
        Messages.clear()
        if websites.isEmpty, connecting.isEmpty { load() }
        if author.isEmpty { author = Self.settings.string(forKey: "author") ?? "" }
        if addresses.isEmpty { readAddresses() }
        renew()
        for workspace in workspaces.values { Task { await workspace.refresh() } }
        if let website, workspaces[website.id] == nil { await openAgain(website) }
        await openOthers()
        await translateDemo()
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

    func showPublish(of id: Website.ID) {
        guard let website = websites.first(where: { $0.id == id }) else { return }
        if current != id { show(website) }
        asksForPublish = true
    }

    func each(_ action: @escaping (Workspace) async -> Void) { for workspace in workspaces.values { Task { await action(workspace) } } }
    func saveAll() { for workspace in workspaces.values { workspace.saveAll() } }

    /// A person published something that is not on the Git host yet.
    var hasWork: Bool { workspaces.values.contains { $0.isPublishing || $0.canSend } }

    /// Sends what waits, on all websites at the same time.
    func send() async {
        for website in websites where workspaces[website.id] == nil && problems[website.id] == nil { open(website) }
        // What a person waits for, and how it was before.
        let before = workspaces.filter { $0.value.isPublishing || $0.value.canSend }.mapValues { $0.isPublishing ? nil : $0.outcome }
        let all = workspaces.values.map { workspace in Task { await workspace.finish() } }
        for one in all { await one.value }
        if UIApplication.shared.applicationState == .background {
            for website in websites where website.address != nil {
                if let old = before[website.id], let new = workspaces[website.id]?.outcome, new != old { Messages.tell(website, new) }
            }
        }
        renew()
    }

    /// Opens the websites again that got another model. Without a window, nobody else does it.
    private func renew() { for website in websites where workspaces[website.id]?.isOutdated == true { open(website) } }

    // MARK: Pages of the website

    /// What a person typed as the address of each website.
    private var addresses: [String: String] = [:]
    private func readAddresses() { addresses = Self.settings.dictionary(forKey: "addresses") as? [String: String] ?? [:] }
    func typedAddress(of website: Website) -> String { addresses[website.id] ?? "" }
    func setAddress(_ text: String, of website: Website) {
        guard typedAddress(of: website) != text else { return }
        addresses[website.id] = text.isEmpty ? nil : text
        Self.settings.set(addresses, forKey: "addresses")
    }

    /// `www.example.com` as a person writes it.
    static func webAddress(_ text: String) -> URL? {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: text.contains("://") ? text : "https://\(text)"), ["http", "https"].contains(url.scheme?.lowercased()), let host = url.host(), host.contains("."), !host.hasSuffix(".") else { return nil }
        return url
    }

    /// The link to a page of the website on the screen. The path comes from the model.
    func link(to path: String = "") -> URL? {
        guard let website, let base = Self.webAddress(typedAddress(of: website)) else { return nil }
        let text = base.absoluteString
        return URL(string: (text.hasSuffix("/") ? String(text.dropLast()) : text) + path)
    }

    // MARK: Connect

    /// Puts the demo on the phone, and shows it.
    func startDemo() async throws {
        let demo = Website(address: nil, name: Website.demo)
        if let known = websites.first(where: { $0.id == demo.id }) { return show(known) }
        guard connecting.insert(demo.id).inserted else { throw EngineError(message: String(localized: "The app is still busy.")) }
        defer { connecting.remove(demo.id) }
        let content = Bundle.main.url(forResource: "content", withExtension: nil)!, folder = Self.folder(of: demo.id), new = Self.folders.appending(path: ".new-\(UUID().uuidString)")
        defer { try? Self.files.removeItem(at: new) }
        let model = Self.demoModels[Speech.shared.language], icon = Bundle.main.url(forResource: "icon", withExtension: "png")
        try await Task.detached { try Workspace.create(from: content, to: new, model: model, icon: icon) }.value
        try? Self.files.removeItem(at: folder)
        try Self.files.moveItem(at: new, to: folder)
        try add(demo)
    }

    /// The models of the demo: they have the names of the fields.
    private static let demoModels = ["en": Bundle.main.url(forResource: "content", withExtension: nil)!.appending(path: ".mica/schema.json"), "de": Bundle.main.url(forResource: "schema.de", withExtension: "json")!]

    /// Gives the demo the names of its fields in the language of the app. A demo with another model stays as it is.
    func translateDemo() async {
        guard let demo = workspaces[Website.demo], let model = Self.demoModels[Speech.shared.language],
              Self.demoModels.values.contains(where: { $0 != model && (try? String(contentsOf: $0, encoding: .utf8)) == demo.schema }) else { return }
        await demo.take(model: model, message: String(localized: "Language"))
    }

    /// The settings are closed: the screens under them can start again in a new language.
    func followLanguage() async {
        spoken = Speech.shared.language
        await translateDemo()
    }

    static let home = URL(string: "https://mica.build")!
    static var version: String {
        let facts = Bundle.main.infoDictionary ?? [:]
        return "\(facts["CFBundleShortVersionString"] ?? "?") (\(facts["CFBundleVersion"] ?? "?"))"
    }

    /// Nil: the language of the phone.
    func speak(_ language: String?) async {
        Speech.shared.choose(language)
        for workspace in workspaces.values { await workspace.speak(Speech.shared.language) }
    }

    /// Opens a website that came to the phone, and shows it.
    private func add(_ website: Website) throws {
        open(website)
        guard let workspace = workspaces[website.id] else { throw EngineError(message: problems.removeValue(forKey: website.id) ?? "") }
        websites.append(Website(address: website.address, name: workspace.label ?? website.name))
        show(website)
    }

    /// Clones the website next to the others, and shows it. A website that is on the phone already stays as it is, with its drafts.
    func connect(_ address: Address) async throws {
        if let known = websites.first(where: { $0.id.lowercased() == address.text.lowercased() }) { return show(known) }
        guard connecting.insert(address.text).inserted else { throw EngineError(message: String(localized: "The app is still busy.")) }
        defer { connecting.remove(address.text) }
        let folder = Self.folder(of: address.text), isHere = Self.isClone(folder)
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
        do { try add(Website(address: address, name: address.path)) } catch {
            if !isHere { try? Self.files.removeItem(at: folder) }
            throw error
        }
    }

    /// Takes the website off this phone. The key stays, for another connection later.
    func disconnect(_ website: Website) async {
        await workspaces[website.id]?.close()
        workspaces[website.id] = nil
        problems[website.id] = nil
        try? Self.files.removeItem(at: Self.folder(of: website.id))
        SiteIcons.shared.forget(website)
        setAddress("", of: website)
        websites.removeAll { $0.id == website.id }
        if current == website.id { current = websites.first?.id }
        store()
        if let next = self.website { show(next) }
    }

    static func words(_ error: Error) -> String { (error as? SiteError)?.detail ?? error.localizedDescription }
}
