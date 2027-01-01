import MicaContent
import MicaGit
import MicaPreview
import Observation
import SwiftUI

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
    /// The name of the person who signed in to GitHub.
    private(set) var login: String?
    /// The phone has a network, but the Git host can still be out of reach.
    var hasNetwork = true
    /// Mobile data, or a network where the phone saves data.
    var savesData = false
    /// A tap on a message wants to see Publish.
    var asksForPublish = false
    /// The language of the screens under the settings.
    private(set) var spoken = Speech.shared.language

    var website: Website? { websites.first { $0.id == current } }
    var workspace: Workspace? { current.flatMap { workspaces[$0] } }
    /// Its model changed on the Git host.
    var outdated: Website? { websites.first { workspaces[$0.id]?.isOutdated == true } }
    func workspace(of website: Website) -> Workspace? { workspaces[website.id] }

    /// Where the person is in each website. It stays when the screens start again, such as in another language.
    @ObservationIgnored private var shells: [Website.ID: Shell] = [:]
    /// Of the website on the screen.
    var shell: Shell {
        let id = current ?? ""
        if let shell = shells[id] { return shell }
        let new = Shell(Self.settings.dictionary(forKey: "places")?[id] as? Data)
        shells[id] = new
        return new
    }

    /// The preview of the website on the screen. It stays while the phone has the memory, so that the next look at a page is quick.
    @ObservationIgnored private var shown: (workspace: ObjectIdentifier, engine: PreviewEngine)?
    func preview(of workspace: Workspace) -> PreviewEngine {
        if let shown, shown.workspace == ObjectIdentifier(workspace) { return shown.engine }
        closePreview()
        let engine = PreviewEngine()
        shown = (ObjectIdentifier(workspace), engine)
        return engine
    }
    /// Whether a preview is on the screen.
    @ObservationIgnored var showsPreview = false
    func freeMemory() { if showsPreview { shown?.engine.freeMemory() } else { closePreview() } }
    func closePreview() {
        shown?.engine.stop()
        shown = nil
    }

    private static let settings = UserDefaults.standard, files = FileManager.default
    private static let support = URL.applicationSupportDirectory, folders = support.appending(path: "sites")
    /// In the folder of the website that has the one key from before.
    private static let oldKey = ".git/mica-old-key"
    static func folder(of id: Website.ID) -> URL { folders.appending(path: id.replacingOccurrences(of: "/", with: "~")) }
    private static func isClone(_ folder: URL) -> Bool { files.fileExists(atPath: folder.appending(path: ".git/HEAD").path) }

    init() {
        load()
        removeRests()
        if let website { open(website) }
    }

    /// What a first connection left behind when iOS ended the app.
    private func removeRests() {
        let rests = ((try? Self.files.contentsOfDirectory(atPath: Self.folders.path)) ?? []).filter { $0.hasPrefix(".new-") }.map {
            Self.folders.appending(path: $0)
        }
        if !rests.isEmpty { Task.detached { for rest in rests { try? FileManager.default.removeItem(at: rest) } } }
    }

    /// Reads which websites there are. It writes no setting: what it reads can be empty when the phone is locked.
    private func load() {
        takeOver()
        let names = Self.settings.dictionary(forKey: "names") as? [String: String] ?? [:]
        let order = Self.settings.stringArray(forKey: "order") ?? []
        let found = ((try? Self.files.contentsOfDirectory(atPath: Self.folders.path)) ?? []).compactMap { name -> Website? in
            if name == Website.demo { return Website(address: nil, name: name) }
            return Address(name.replacingOccurrences(of: "~", with: "/")).map { Website(address: $0, name: names[$0.text] ?? $0.path) }
        }
        websites = found.filter { Self.isClone(Self.folder(of: $0.id)) }
            .sorted { (order.firstIndex(of: $0.id) ?? .max, $0.id) < (order.firstIndex(of: $1.id) ?? .max, $1.id) }
        author = Self.settings.string(forKey: "author") ?? ""
        login = Self.settings.string(forKey: "login")
        readChoices()
        current = Self.settings.string(forKey: "current")
        if website == nil { current = websites.first?.id }
    }

    /// After a change by a person.
    private func store() {
        Self.settings.set(websites.map(\.id), forKey: "order")
        Self.settings.set(Dictionary(websites.map { ($0.id, $0.name) }) { $1 }, forKey: "names")
        Self.settings.set(current, forKey: "current")
        offerPlaces()
    }

    func setAuthor(_ name: String) {
        author = name
        Self.settings.set(name, forKey: "author")
        for workspace in workspaces.values { workspace.author = signature }
    }

    func setLogin(_ name: String?) {
        login = name
        Self.settings.set(name, forKey: "login")
    }

    /// The demo starts before the app knows the person.
    private var signature: String { author.isEmpty ? String(localized: "You") : author }

    /// A phone from the time of one website on GitLab. The folder moves in one step, so an end in the middle does no harm.
    private func takeOver() {
        let old = Self.support.appending(path: "site")
        guard Self.isClone(old) else { return }
        let lines = ((try? String(contentsOf: old.appending(path: ".git/config"), encoding: .utf8)) ?? "").split(separator: "\n").map {
            $0.trimmingCharacters(in: .whitespaces)
        }
        let origin = lines.first { $0.hasPrefix("url = ") }.flatMap { Address(String($0.dropFirst(6))) }
        guard let address = origin ?? Self.settings.string(forKey: "project").flatMap({ Address("gitlab.com/\($0)") }),
            !Self.isClone(Self.folder(of: address.text)),
            (try? Data().write(to: old.appending(path: Self.oldKey))) != nil
        else { return }
        try? Self.files.createDirectory(at: Self.folders, withIntermediateDirectories: true)
        try? Self.files.moveItem(at: old, to: Self.folder(of: address.text))
    }

    // MARK: Open

    /// Whether the person opened it with the sign-in, and not with a key.
    static func isSignedIn(_ website: Website) -> Bool { website.address != nil && Site.isWeb(folder(of: website.id)) }

    func remote(of address: Address) throws -> Remote {
        if Site.isWeb(Self.folder(of: address.text)) { return try signedIn(address) }
        return try address.remote(
            key: KeyStore.key(for: address, takesOld: Self.files.fileExists(atPath: Self.folder(of: address.text).appending(path: Self.oldKey).path)))
    }

    /// Without an access, GitHub says so, and the app then asks for the sign-in.
    private func signedIn(_ address: Address) throws -> Remote {
        guard let github = Self.github else { throw SiteError.refused("This build of the app has no sign-in.") }
        return github.remote(of: address, token: try KeyStore.token() ?? "")
    }

    private func remote(of website: Website) throws -> Remote { try website.address.map(remote(of:)) ?? .device }

    func publicLine(of address: Address) throws -> String? { try remote(of: address).publicLine }

    /// Opens a website, or opens it again.
    func open(_ website: Website) {
        problems[website.id] = nil
        do {
            let workspace = try Workspace(
                folder: Self.folder(of: website.id), remote: remote(of: website), author: signature,
                language: Speech.shared.language)
            workspace.page = Self.webAddress(typedAddress(of: website))
            if website.address == nil, let model = Self.demoModels["en"].flatMap({ try? String(contentsOf: $0, encoding: .utf8) }),
                Workspace.parts(in: model) == Set(workspace.parts.map(\.name))
            {
                // The demo of an older app can be another website, which these templates do not fit.
                workspace.ownPreview = Bundle.main.url(forResource: "preview", withExtension: nil)
            }
            workspaces[website.id] = workspace
            if let name = workspace.label, name != website.name, let index = websites.firstIndex(where: { $0.id == website.id }) {
                websites[index].name = name
                store()
            }
            offerPlaces()
            Task { await workspace.refresh() }
        } catch {
            workspaces[website.id] = nil
            problems[website.id] = Self.words(error)
        }
    }

    /// After a new sign-in, or without one: the websites of the person get the new access.
    func openSignedIn() {
        for website in websites where Self.isSignedIn(website) {
            workspaces[website.id]?.saveAll()
            open(website)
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
        if login == nil { login = Self.settings.string(forKey: "login") }
        if login == nil { forgetOldAccess() }
        readChoices()
        renew()
        for workspace in workspaces.values { Task { await workspace.refresh() } }
        if let website, workspaces[website.id] == nil { await openAgain(website) }
        await receive()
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
    func saveAll() {
        for workspace in workspaces.values { workspace.saveAll() }
        // Not from a start in the background: it knows no places.
        guard !shells.isEmpty else { return }
        let places = Self.settings.dictionary(forKey: "places") ?? [:]
        Self.settings.set(places.merging(shells.compactMapValues(\.saved)) { $1 }.filter { id, _ in websites.contains { $0.id == id } }, forKey: "places")
    }

    /// A website is on its way to the phone.
    var isConnecting: Bool { !connecting.isEmpty }

    /// A person published something that is not on the Git host yet, or that the website does not show yet.
    var hasWork: Bool { workspaces.values.contains { $0.isPublishing || $0.canSend || $0.isExpected } }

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
        await lookForChanges()
        renew()
    }

    /// Tells the person when a website shows the change, or when it takes too long.
    private func lookForChanges() async {
        for website in websites {
            guard let workspace = workspaces[website.id] else { continue }
            // Told already. A publish from just now has no answer yet, so it gets a look too.
            if case .shown = workspace.live { continue }
            if workspace.live == .late { continue }
            await workspace.look()
            if UIApplication.shared.applicationState == .background, let live = workspace.live, live != .building { Messages.tell(website, live) }
        }
    }

    /// Opens the websites again that got another model. Without a window, nobody else does it.
    private func renew() { for website in websites where workspaces[website.id]?.isOutdated == true { open(website) } }

    // MARK: Pages of the website

    /// What a person typed as the address of each website.
    private var addresses: [String: String] = [:]
    private func readChoices() {
        addresses = Self.settings.dictionary(forKey: "addresses") as? [String: String] ?? [:]
        starred = Self.settings.dictionary(forKey: "favourites") as? [String: [String]] ?? [:]
    }
    func typedAddress(of website: Website) -> String { addresses[website.id] ?? "" }
    func setAddress(_ text: String, of website: Website) {
        guard typedAddress(of: website) != text else { return }
        addresses[website.id] = text.isEmpty ? nil : text
        Self.settings.set(addresses, forKey: "addresses")
        workspaces[website.id]?.page = Self.webAddress(text)
    }

    /// `www.example.com` as a person writes it.
    static func webAddress(_ text: String) -> URL? {
        let text = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let url = URL(string: text.contains("://") ? text : "https://\(text)"), ["http", "https"].contains(url.scheme?.lowercased()),
            let host = url.host(), host.contains("."), !host.hasSuffix(".")
        else { return nil }
        return url
    }

    /// The link to a page of the website on the screen. The path comes from the model.
    func link(to path: String = "") -> URL? {
        guard let website, let base = Self.webAddress(typedAddress(of: website)) else { return nil }
        let text = base.absoluteString
        return URL(string: (text.hasSuffix("/") ? String(text.dropLast()) : text) + path)
    }

    // MARK: Favourites

    /// The names of the parts that a person wants first, for each website.
    private var starred: [Website.ID: [String]] = [:]
    /// Of the website on the screen. The model can be without a part by now.
    var favourites: [Part] {
        guard let current, let parts = workspace?.parts else { return [] }
        return (starred[current] ?? []).compactMap { name in parts.first { $0.name == name } }
    }

    func setFavourites(_ parts: [Part]) { if let current { star(parts.map(\.name), of: current) } }
    private func star(_ names: [String], of id: Website.ID) {
        starred[id] = names.isEmpty ? nil : names
        Self.settings.set(starred, forKey: "favourites")
    }

    // MARK: Connect

    /// Puts the demo on the phone, and shows it.
    func startDemo() async throws {
        let demo = Website(address: nil, name: Website.demo)
        if let known = websites.first(where: { $0.id == demo.id }) { return show(known) }
        guard connecting.insert(demo.id).inserted else { throw EngineError(message: String(localized: "The app is still busy.")) }
        defer { connecting.remove(demo.id) }
        let content = Bundle.main.url(forResource: "content", withExtension: nil)!
        let folder = Self.folder(of: demo.id)
        let new = Self.folders.appending(path: ".new-\(UUID().uuidString)")
        defer { try? Self.files.removeItem(at: new) }
        let model = Self.demoModels[Speech.shared.language]
        let icon = Bundle.main.url(forResource: "icon", withExtension: "png")
        try await Task.detached { try Workspace.create(from: content, to: new, model: model, icon: icon) }.value
        try? Self.files.removeItem(at: folder)
        try Self.files.moveItem(at: new, to: folder)
        try add(demo)
    }

    /// The models of the demo: they have the names of the fields.
    private static let demoModels = [
        "en": Bundle.main.url(forResource: "content", withExtension: nil)!.appending(path: ".mica/schema.json"),
        "de": Bundle.main.url(forResource: "schema.de", withExtension: "json")!,
    ]

    /// Gives the demo the model of this version of the app, with the names in its language. A demo with other parts stays as it is.
    func translateDemo() async {
        guard let demo = workspaces[Website.demo], let model = Self.demoModels[Speech.shared.language],
            let new = try? String(contentsOf: model, encoding: .utf8), new != demo.schema, Workspace.parts(in: new) == Set(demo.parts.map(\.name))
        else { return }
        await demo.take(model: model, message: String(localized: "New version of the demo"))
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
        offerPlaces()
    }

    // MARK: The share menu

    /// What came from the share menu, for the screen to show.
    enum Arrival {
        case entry(Editor)
        case entries(Part)
        case library
        case problem(String)
    }
    var arrival: Arrival?
    private var isReceiving = false

    /// Tells the share menu where a photo can go. The website on the screen comes first.
    private func offerPlaces() {
        let old = Inbox.offer?.sites ?? []
        let sites = websites.compactMap { website -> Inbox.Site? in
            // One that is not open yet keeps what it offered before.
            guard let workspace = workspaces[website.id] else { return old.first { $0.id == website.id } }
            let fits = workspace.parts.filter { $0.collection && $0.photo != nil && $0.locked == nil }
            return Inbox.Site(id: website.id, name: website.name, collections: fits.map { .init(id: $0.name, single: $0.single ?? $0.label) })
        }
        Inbox.offer = .init(language: Speech.shared.language, sites: sites.filter { $0.id == current } + sites.filter { $0.id != current })
    }

    /// Takes the photos from the share menu. Each one goes away there when it is here.
    private func receive() async {
        guard !isReceiving else { return }
        isReceiving = true
        defer { isReceiving = false }
        Inbox.clean()
        var last: (website: Website, arrival: Arrival)?
        var count = 0
        parcels: for parcel in Inbox.parcels {
            // The website is not on this phone any more. The photo is still in the library of the phone.
            guard let website = websites.first(where: { $0.id == parcel.choice.site }) else {
                if !websites.isEmpty { Inbox.remove(parcel.folder) }
                continue
            }
            if workspaces[website.id] == nil { await openAgain(website) }
            guard let workspace = workspaces[website.id], !workspace.isOutdated else { continue }
            await workspace.prepare()
            for photo in parcel.photos {
                do {
                    last = (website, try await take(photo, for: parcel.choice.collection, in: workspace))
                    count += 1
                } catch {
                    // The website opens again with another model, and the photo waits for that.
                    if workspace.isOutdated { continue parcels }
                    last = (website, .problem(error.localizedDescription))
                }
                Inbox.remove(photo)
            }
            Inbox.remove(parcel.folder)
        }
        guard let last else { return }
        // Somebody who is in the middle of something finds it in the lists.
        let window = UIApplication.shared.connectedScenes.lazy.compactMap { ($0 as? UIWindowScene)?.keyWindow }.first
        guard window?.rootViewController?.presentedViewController == nil else { return }
        if last.website.id != current { show(last.website) }
        if case .entry(let editor) = last.arrival, count > 1 { arrival = .entries(editor.part) } else { arrival = last.arrival }
    }

    private func take(_ photo: URL, for collection: String?, in workspace: Workspace) async throws -> Arrival {
        let data = try Data(contentsOf: photo)
        let facts = await Task.detached { Photo.facts(of: data) }.value
        // A new model can be without the collection.
        guard let part = workspace.parts.first(where: { $0.name == collection && $0.photo != nil && $0.locked == nil }) else {
            _ = try await workspace.addToLibrary(photo: data, name: LibraryView.photoName(facts.day))
            return .library
        }
        let editor = try workspace.editor(part, "")
        await editor.start { (data, facts) }
        if let problem = editor.fileProblem {
            _ = await workspace.abandon(editor)
            throw EngineError(message: problem.text)
        }
        workspace.postpone(editor)
        return .entry(editor)
    }

    /// Opens a website that came to the phone, and shows it.
    private func add(_ website: Website) throws {
        open(website)
        guard let workspace = workspaces[website.id] else { throw EngineError(message: problems.removeValue(forKey: website.id) ?? "") }
        websites.append(Website(address: website.address, name: workspace.label ?? website.name))
        show(website)
    }

    /// Clones the website next to the others, and shows it. A website that is on the phone already stays as it is, with its drafts.
    /// `report` hears how far it is, and `choose` gets the websites of a project with several. A task that somebody cancels leaves nothing behind.
    func connect(
        _ address: Address, asPerson: Bool = false, report: @escaping @MainActor (Step) -> Void = { _ in },
        choose: @MainActor ([FoundSite]) async throws -> FoundSite = { $0[0] }
    ) async throws {
        if let known = websites.first(where: { $0.id.lowercased() == address.text.lowercased() }) { return show(known) }
        guard connecting.insert(address.text).inserted else { throw EngineError(message: String(localized: "The app is still busy.")) }
        defer { connecting.remove(address.text) }
        let folder = Self.folder(of: address.text)
        let isHere = Self.isClone(folder)
        if !isHere {
            let new = Self.folders.appending(path: ".new-\(UUID().uuidString)")
            defer { try? Self.files.removeItem(at: new) }
            let sites = try await download(asPerson ? signedIn(address) : remote(of: address), to: new, report: report)
            if sites.count > 1 { try Workspace.choose(await choose(sites), in: new) }
            try Task.checkCancellation()
            // The rest of a website that went off the phone while something still ran.
            if !Self.isClone(folder) { try? Self.files.removeItem(at: folder) }
            try Self.files.moveItem(at: new, to: folder)
        }
        do { try add(Website(address: address, name: address.path)) } catch {
            if !isHere { try? Self.files.removeItem(at: folder) }
            throw error
        }
    }

    /// Gives the websites that are in the project.
    private func download(_ remote: Remote, to new: URL, report: @escaping @MainActor (Step) -> Void) async throws -> [FoundSite] {
        // The phone stays on: iOS would end the connection with the screen.
        UIApplication.shared.isIdleTimerDisabled = true
        defer { UIApplication.shared.isIdleTimerDisabled = false }
        let copy = Task.detached {
            try FileManager.default.createDirectory(at: new.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Workspace.clone(remote, to: new) { step in
                Task { @MainActor in report(step) }
                return !Task.isCancelled
            }
            return Workspace.sites(in: new)
        }
        return try await withTaskCancellationHandler {
            try await copy.value
        } onCancel: {
            copy.cancel()
        }
    }

    /// Takes the website off this phone. The key stays, for another connection later.
    func disconnect(_ website: Website) async {
        if let workspace = workspaces[website.id], shown?.workspace == ObjectIdentifier(workspace) { closePreview() }
        await workspaces[website.id]?.close()
        workspaces[website.id] = nil
        problems[website.id] = nil
        try? Self.files.removeItem(at: Self.folder(of: website.id))
        PreviewSource.forgetPictures()
        SiteIcons.shared.forget(website)
        shells[website.id] = nil
        setAddress("", of: website)
        star([], of: website.id)
        websites.removeAll { $0.id == website.id }
        if current == website.id { current = websites.first?.id }
        store()
        if let next = self.website { show(next) }
    }

    static func words(_ error: Error) -> String { (error as? SiteError)?.detail ?? error.localizedDescription }
}
