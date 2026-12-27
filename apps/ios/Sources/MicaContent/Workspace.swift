import Foundation
import MicaGit
import Observation

public typealias Remote = MicaGit.Remote
public typealias DeployKey = MicaGit.DeployKey
public typealias SiteError = MicaGit.SiteError
public typealias Winner = MicaGit.Winner
typealias Decisions = MicaGit.Decisions
public typealias Kept = MicaGit.Kept
typealias Versions = MicaGit.Versions
public typealias Publication = MicaGit.Publication
public typealias Pointer = MicaGit.Pointer

/// The website on this device: its content, the drafts, and the way to publish them.
@MainActor @Observable
public final class Workspace {
    public let parts: [Part]
    public let label: String?
    /// Nil when this app can change the website.
    public let age: Age?
    public internal(set) var drafts: [Draft] = []
    /// The drafts were read at least once.
    public internal(set) var knowsDrafts = false
    /// Publications that the website does not have yet.
    public internal(set) var waiting = 0
    /// The files of the project change at this moment.
    public internal(set) var isBusy = false
    public internal(set) var isPublishing = false
    /// The app asks the website for news. A person can go on.
    public internal(set) var isUpdating = false
    /// How far the transfer from or to the host is, while one runs.
    public internal(set) var work: Work?
    /// The documents that were saved since the drafts were read.
    var justSaved: Set<String> = []
    /// Nobody can change a document at this moment.
    public var isLocked: Bool { isBusy || isPublishing || isOutdated }
    /// The model of the website is another one now. Only a new workspace can work with it: this one does not know all fields.
    public internal(set) var isOutdated = false
    /// The files that somebody put into the library before anything uses them. Other new files go away when no document uses them.
    /// Git cannot say that, so a file in its folder does.
    @ObservationIgnored lazy var added: Set<String> = Set(
        ((try? String(contentsOf: addedList, encoding: .utf8)) ?? "").split(separator: "\n").map(String.init))
    {
        didSet { try? added.sorted().joined(separator: "\n").write(to: addedList, atomically: true, encoding: .utf8) }
    }
    /// The changes as Git knows them, and the files that the app wrote since. Nil: Git must look at all files.
    @ObservationIgnored var seenChanges: [String: FileChange]?
    @ObservationIgnored var touched: Set<String> = []
    /// Counts how often Git changed the files: an answer from before is not a start for the next one.
    @ObservationIgnored var resets = 0
    @ObservationIgnored var looking: Task<[FileChange], Error>?
    @ObservationIgnored var asked = 0
    @ObservationIgnored var answered = 0
    @ObservationIgnored var reading: Task<Void, Never>?

    /// Waits for the end of an action that changes the files.
    public func settle() async { while isBusy || isPublishing { try? await Task.sleep(for: .milliseconds(100)) } }
    /// How the last publication ended, also when the app sent it later by itself. A newer change makes it old.
    public internal(set) var outcome: Outcome?
    /// The address of the website itself, when a person gave it.
    public var page: URL?
    /// What this phone sent last, and whether the website shows it.
    var sent: Sent?
    public var live: Live? { page == nil ? nil : sent?.live }
    @ObservationIgnored var watching: Task<Void, Never>?
    /// The commit of the website that this phone asked the host about.
    @ObservationIgnored var asksAbout: String?
    /// My versions that lost in a conflict, the newest first.
    public internal(set) var kept: [Kept] = []
    /// The state of the host that the documents in conflict come from.
    @ObservationIgnored var seen: String?
    /// The saved documents with a value that is not correct: Publish waits for them.
    private var wrong: [Editor] = []
    public var incorrect: [Editor] { wrong.filter { $0.hasProblem && !$0.isRemoved } }
    func problemChanged(_ editor: Editor) {
        wrong.removeAll { $0 === editor || $0.isRemoved }
        if editor.hasProblem, editors.values.contains(where: { $0 === editor }) { wrong.append(editor) }
    }
    /// Why the last contact with the Git host failed; nil after a contact that worked.
    public internal(set) var connection: Problem?
    /// The newest first.
    public internal(set) var problems: [Problem] = []
    /// Counts the changes of the files, so that a list reads them again.
    public internal(set) var version = 0
    /// Counts the images that arrived from Git LFS.
    public private(set) var arrived = 0
    /// Counts the moments when an image that did not arrive can get another try.
    public internal(set) var tries = 0
    public var author: String

    @ObservationIgnored let engine: Engine
    /// The language of the app, for the messages.
    @ObservationIgnored var language: String
    @ObservationIgnored let repository: Repository
    /// Asks the host for news, so that a slow network does not hold the work on the files.
    @ObservationIgnored let network: Repository
    /// The project folder, for what must be ready at once.
    @ObservationIgnored private let site: Site
    @ObservationIgnored let content: URL
    @ObservationIgnored public let folder: URL
    @ObservationIgnored let root: String
    /// The model as its file has it.
    @ObservationIgnored public let schema: String
    @ObservationIgnored var editors: [String: Editor] = [:]
    @ObservationIgnored let shelf: Unfinished.Shelf
    /// New entries that were not a file yet when the app ended.
    public private(set) var unfinished: [Editor] = []
    /// Every document on a screen, also a new one that is not a file yet.
    @ObservationIgnored let open = NSHashTable<Editor>.weakObjects()
    var unsaved: [Int] { open.allObjects.filter { $0.isDirty && !$0.isRemoved }.map(\.draft) }
    /// What the screens show until the reader has the newest: the entries of each collection, and the files of the library.
    public private(set) var lists: [String: EntryList] = [:]
    public internal(set) var files: [LibraryFile] = []
    /// The library was read at least once.
    public internal(set) var knowsFiles = false
    /// The titles of the entries that a relation can point to, by the collection.
    private var titles: [String: [Choice]] = [:]
    @ObservationIgnored let reader: Reader
    @ObservationIgnored private let targets: [String]
    /// The languages of the website, the first one first; none when it has no translations.
    @ObservationIgnored public let locales: [String]
    @ObservationIgnored private var preparation: Task<Void, Never>?
    @ObservationIgnored private var pages: [String: String?] = [:]

    /// A key that can only read is no start: nobody would notice it before the first Publish.
    /// `report` hears how far it is, and ends it with false.
    public nonisolated static func clone(_ remote: Remote, to folder: URL, report: ((Step) -> Bool)? = nil) throws {
        try Site.checkWriting(remote)
        _ = try Site.clone(remote, to: folder, report: report)
    }

    /// Makes a website that stays on this device. `model` takes the place of the one in `content`, such as one in another language.
    public nonisolated static func create(from content: URL, to folder: URL, model: URL? = nil, icon: URL? = nil) throws {
        var others: [String: URL] = [:]
        others["content/.mica/schema.json"] = model
        others["public/apple-touch-icon.png"] = icon
        try Site.create(from: content, to: folder, adding: others)
    }

    /// Gets what is on the host for a website that does not open: its model can be correct there by now.
    public nonisolated static func catchUp(_ folder: URL, remote: Remote) throws {
        let site = try Site.open(folder, remote: remote)
        try site.fetch()
        try site.catchUp()
    }

    /// `language`: the one of the app, for the messages of the core.
    public init(folder: URL, remote: Remote, author: String, language: String = "en") throws {
        guard let root = Self.contentRoot(in: folder) else {
            throw EngineError(message: String(localized: "This project has no Mica model (.mica/schema.json)."))
        }
        self.root = root
        self.folder = folder
        self.author = author
        self.language = language
        content = root.isEmpty ? folder : folder.appending(path: root)
        shelf = Unfinished.Shelf(folder: folder.appending(path: ".git/mica-unfinished"))
        site = try Site.open(folder, remote: remote)
        repository = try Repository(folder: folder, remote: remote)
        network = try Repository(folder: folder, remote: remote)
        engine = try Engine(content: content)
        schema = try String(contentsOf: content.appending(path: ".mica/schema.json"), encoding: .utf8)
        let model: Model = try engine.call("open", [schema, language])
        parts = model.parts
        label = model.label
        age = model.age
        targets = model.targets
        locales = model.locales
        reader = Reader(content: content, schema: schema, language: language)
        readSent()
        preparation = Task { [weak self] in
            await self?.readTitles()
            self?.resumeUnfinished()
        }
        // The first tap on a list finds it ready.
        Task { [weak self, preparation, parts] in
            await preparation?.value
            for part in parts where part.collection { _ = try? await self?.entries(of: part) }
        }
        Task { [network] in try? await network.cleanLargeFiles() }
        Task { await readKept() }
    }

    /// Opens what a person did not finish before iOS ended the app. A document whose part or entry is gone stays on the shelf.
    private func resumeUnfinished() {
        for (name, one) in shelf.all() {
            guard let part = parts.first(where: { $0.name == one.part }), part.locked == nil else { continue }
            let key = "\(part.name)/\(one.id ?? "")"
            guard one.isNew || editors[key] == nil && (!part.collection || !documentFiles(part, one.id).isEmpty),
                let editor = try? Editor(one, name: name, part: part, workspace: self)
            else { continue }
            if one.isNew { unfinished.append(editor) } else { editors[key] = editor }
            editor.save()
        }
    }

    /// The folder with the model: the project itself, or a folder in it.
    private static func contentRoot(in folder: URL) -> String? {
        let manager = FileManager.default
        var level = [""]
        for _ in 0..<4 {
            if let found = level.first(where: { manager.fileExists(atPath: folder.appending(path: "\($0)/.mica/schema.json").path) }) { return found }
            level = level.flatMap { parent in
                ((try? manager.contentsOfDirectory(at: folder.appending(path: parent), includingPropertiesForKeys: [.isDirectoryKey])) ?? [])
                    .filter { $0.hasDirectoryPath && !$0.lastPathComponent.hasPrefix(".") && $0.lastPathComponent != "node_modules" }
                    .map { parent.isEmpty ? $0.lastPathComponent : "\(parent)/\($0.lastPathComponent)" }.sorted()
            }
        }
        return nil
    }

    // MARK: Content

    /// The entries of a collection. `lists` has the last answer.
    @discardableResult
    public func entries(of part: Part) async throws -> EntryList {
        let now = version
        let list: EntryList = try await reader.ask("entries", [part.name], at: now)
        // A newer change is on its way.
        if now == version, lists[part.name] != list { lists[part.name] = list }
        return list
    }

    /// The entries that have each of these values, by the keys of the filters.
    public func matching(_ part: Part, _ filters: [String: String]) async throws -> Set<String> {
        try await reader.ask("matching", [part.name, filters], at: version)
    }

    func often(_ editor: Editor, _ node: Node) async -> [String] {
        (try? await reader.ask("often", [editor.part.name, node.id, editor.id], at: version)) ?? []
    }

    /// The forms can open: the titles for the relations are here.
    public func prepare() async { await preparation?.value }

    /// The titles for the relations, for the engine with the open documents and for the lists of a form.
    func readTitles() async {
        let now = version
        var found: [String: [Choice]] = [:]
        for name in targets { found[name] = try? await reader.ask("choices", [name], at: now) }
        guard now == version, found != titles else { return }
        titles = found
        try? engine.run("know", [found.mapValues { $0.map { ["value": $0.value, "label": $0.label] } }])
        for editor in open.allObjects { editor.showTitles() }
    }

    /// What a field offers. For a relation: the entries of the other collection.
    public func choices(_ node: Node) -> [Choice] {
        node.options ?? node.collection.flatMap { titles[$0] ?? (try? engine.call("choices", [$0])) } ?? []
    }

    /// The open document. It stays open until the app ends, so that a value that cannot be saved is not lost.
    public func editor(_ part: Part, _ id: String?) throws -> Editor {
        let key = "\(part.name)/\(id ?? "")"
        if id != "", let open = editors[key] { return open }
        let editor = try Editor(part: part, id: id, workspace: self)
        if id != "" { editors[key] = editor }
        return editor
    }

    /// A new entry with the values of another one. It is not a file before somebody changes or saves it.
    public func copy(of id: String, in part: Part) throws -> Editor {
        saveAll()
        return try Editor(part: part, id: "", original: id, workspace: self)
    }

    /// The file of a path in the media library, such as `/media/anna.jpg`. One in Git LFS is perhaps not on this device yet.
    /// The path comes from the content, so somebody can have written anything there. A path outside the library gives an empty file.
    public func file(_ path: String) -> URL {
        guard let place = place(path) else { return URL(filePath: "/dev/null") }
        return Pointer(at: place).map(site.largeFiles.place) ?? place
    }

    /// Where the project has this file of the library; nil for a path that leaves the content, also through a link in the project.
    func place(_ path: String) -> URL? {
        guard Self.isMediaPath(path) else { return nil }
        let file = content.appending(path: String(path.dropFirst()))
        return file.resolvingSymlinksInPath().path.hasPrefix(content.resolvingSymlinksInPath().path + "/") ? file : nil
    }

    /// The rule of `isMediaPath` in the core. It compares bytes: for Swift, a slash with an accent is another letter, but not for the file system.
    public nonisolated static func isMediaPath(_ path: String) -> Bool {
        let pieces = path.utf8.split(separator: UInt8(ascii: "/"), omittingEmptySubsequences: false).map { String(decoding: $0, as: UTF8.self) }
        guard pieces.count > 2, pieces[0] == "", pieces[1] == "media" else { return false }
        return !path.unicodeScalars.contains { $0 == "\\" || $0.properties.generalCategory == .control }
            && !pieces.dropFirst().contains { ["", ".", "..", ".git"].contains($0.lowercased()) }
    }

    /// Gets the file from Git LFS when it is not on this device.
    public func load(_ path: String) async {
        guard let pointer = place(path).flatMap(Pointer.init(at:)), !site.largeFiles.has(pointer) else { return }
        do {
            try await site.largeFiles.load(pointer)
            arrived += 1
        } catch {
            // It says nothing about Git: the host perhaps has all but this image.
            note(await outcome(of: { throw error }), online: false)
        }
    }

    /// Before the folder of the website goes away.
    /// The app speaks another language: its messages in the lists, the drafts and the open forms change.
    public func speak(_ language: String) async {
        self.language = language
        try? engine.run("speak", [language])
        for editor in open.allObjects { editor.showTitles() }
        try? await reader.speak(language)
        version += 1
        await readDrafts()
    }

    /// The names of the collections and singletons in a model file.
    public static func parts(in model: String) -> Set<String> {
        let file = (try? JSONSerialization.jsonObject(with: Data(model.utf8))) as? [String: Any]
        return Set(["collections", "singletons"].flatMap { (file?[$0] as? [String: Any] ?? [:]).keys })
    }

    /// Publishes another model, such as one in another language. The website then opens again.
    public func take(model: URL, message: String) async {
        saveAll()
        guard unsaved.isEmpty, let data = try? Data(contentsOf: model) else { return }
        let path = inProject(".mica/schema.json")
        await exclusively {
            try data.write(to: folder.appending(path: path), options: .atomic)
            try await repository.commit([path], message: message, author: author)
        }
    }

    public func close() async { await site.largeFiles.close() }

    /// Puts a new file into the library.
    func add(_ data: Data, at path: String) throws {
        let path = String(path.dropFirst())
        guard try !site.isIgnored(inProject(path)) else {
            throw EngineError(
                message: String(
                    localized: "The website's project leaves out files like this one, so it would not be published. Ask the person who looks after the website."
                ))
        }
        try write([path: site.content(of: data, at: inProject(path))])
    }

    func write(_ files: [String: Data], remove: [String] = []) throws {
        touched.formUnion((files.keys + remove).map(inProject))
        for (path, data) in files {
            let file = content.appending(path: path)
            try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
            try data.write(to: file, options: .atomic)
        }
        for path in remove { try FileManager.default.removeItem(at: content.appending(path: path)) }
    }

    /// The document has changes that are not on the website.
    public func isDraft(_ part: Part, _ id: String?) -> Bool {
        justSaved.contains("\(part.name)/\(id ?? "")") || drafts.contains { $0.part == part && $0.entry == id && $0.kind == .document }
    }

    func documentSaved(_ editor: Editor) {
        if let id = editor.id { editors["\(editor.part.name)/\(id)"] = editor }
        unfinished.removeAll { $0 === editor }
        justSaved.insert("\(editor.part.name)/\(editor.id ?? "")")
        filesChanged()
    }

    /// Keeps a new entry without a title for later: the list shows it until somebody finishes it.
    public func postpone(_ editor: Editor) {
        editor.save()
        guard editor.id == nil, !editor.isRemoved, !unfinished.contains(where: { $0 === editor }) else { return }
        unfinished.append(editor)
    }

    /// What a removal of this entry touches.
    public func removal(of part: Part, _ id: String) async throws -> Removal { try await reader.ask("removal", [part.name, id], at: version) }

    /// Files that left the content, for a step back.
    public struct Removed {
        var files: [String: Data] = [:]
        fileprivate var editor: (key: String, open: Editor)?
    }
    public func putBack(_ removed: Removed) async throws {
        await settle()
        try write(removed.files)
        // A screen can still show it.
        if let (key, editor) = removed.editor, editors[key] == nil {
            editor.isRemoved = false
            editors[key] = editor
        }
        filesChanged()
    }

    /// Takes an entry away, and the files that only it uses when somebody wants that. It is a draft, as every change.
    @discardableResult
    public func remove(_ part: Part, _ id: String, _ removal: Removal, withFiles: Bool) async throws -> Removed {
        await settle()
        guard removal.folder == "\(part.name)/\(id)" else { throw EngineError(message: "This removal is for \(removal.folder).") }
        saveAll()
        let paths = [removal.folder] + (withFiles ? removal.files : [])
        var removed = Removed(files: files(in: paths))
        touched.formUnion(removed.files.keys.map(inProject))
        try write([:], remove: paths)
        lists[part.name]?.entries.removeAll { $0.id == id }
        let key = "\(part.name)/\(id)"
        if let editor = editors.removeValue(forKey: key) {
            editor.isRemoved = true
            removed.editor = (key, editor)
        }
        removed.files.merge(try await dropUnusedPhotos()) { $1 }
        filesChanged()
        await readDrafts()
        return removed
    }

    /// The files of a document, to see whether somebody else changed them.
    func documentFiles(_ part: Part, _ id: String?) -> [String: Data] { files(in: [part.collection ? "\(part.name)/\(id ?? "")" : part.name]) }

    /// The texts of a document as they are on the website.
    func publishedTexts(_ part: Part, _ id: String?) -> [String: String] {
        guard id != nil || !part.collection else { return [:] }
        let folder = part.collection ? "\(part.name)/\(id!)" : part.name
        let texts = (try? site.committedTexts(in: inProject(folder))) ?? [:]
        return Dictionary(uniqueKeysWithValues: texts.filter { $0.key == "index.json" || $0.key.hasSuffix(".mdoc") }.map { ("\(folder)/\($0.key)", $0.value) })
    }

    /// The files at these paths, and those in the folders.
    func files(in paths: [String]) -> [String: Data] {
        var found: [String: Data] = [:]
        for path in paths {
            let place = content.appending(path: path)
            let inside = (try? FileManager.default.subpathsOfDirectory(atPath: place.path)) ?? []
            for file in inside.isEmpty ? [path] : inside.map({ "\(path)/\($0)" }) { found[file] = try? Data(contentsOf: content.appending(path: file)) }
        }
        return found
    }

    /// Lets a new entry go that somebody does not want after all. False when it is still there.
    public func abandon(_ editor: Editor) async -> Bool {
        // No late save from here on.
        editor.isRemoved = true
        await settle()
        await readDrafts()
        if let id = editor.id, let draft = drafts.first(where: { $0.part == editor.part && $0.entry == id && $0.review.isNew }) {
            await settle()
            let answer = await discard(draft)
            guard answer == .published else {
                editor.isRemoved = false
                if case .failed(let text) = answer { editor.problem = text }
                return false
            }
        }
        unfinished.removeAll { $0 === editor }
        _ = try? await dropUnusedPhotos()
        filesChanged()
        return true
    }

    /// Arranges the entries of a collection.
    /// The answer takes the change back, as long as the list is the same.
    @discardableResult
    public func arrange(_ part: Part, _ ids: [String]) throws -> () -> Void {
        struct Order: Decodable { let path: String, text: String }
        let order: Order = try engine.call("order", [part.name, ids])
        let before = try? Data(contentsOf: content.appending(path: order.path))
        let old = lists[part.name]?.entries.map(\.id) ?? []
        try write([order.path: Data(order.text.utf8)])
        show(part, in: ids)
        filesChanged()
        return { [weak self] in
            guard let self, !isLocked else { return }
            // Without an order from before, the list has no file for it.
            guard (try? before.map { try self.write([order.path: $0]) } ?? write([:], remove: [order.path])) != nil else { return }
            show(part, in: old)
            filesChanged()
        }
    }

    /// The rows are in their new places at once.
    private func show(_ part: Part, in ids: [String]) {
        guard var list = lists[part.name] else { return }
        let places = Dictionary(ids.enumerated().map { ($1, $0) }) { first, _ in first }
        list.entries = list.entries.enumerated().sorted { (places[$0.element.id] ?? .max, $0.offset) < (places[$1.element.id] ?? .max, $1.offset) }.map(
            \.element)
        lists[part.name] = list
    }

    /// The path of the page of a document on the website, such as `/news/hello`; nil when the model has none for it.
    /// `language`: the one that the form shows.
    public func page(of part: Part, _ id: String?, language: String? = nil) -> String? {
        let draft = drafts.first { $0.part == part && $0.entry == id }
        guard waiting == 0, draft?.review.isNew != true else { return nil }
        let key = "\(part.name)/\(id ?? "") \(language ?? "") \(draft != nil) \(version)"
        if let page = pages[key] { return page }
        let page = (try? engine.call("page", [part.name, id, language, draft != nil]) as String?) ?? nil
        if pages.count > 50 { pages = [:] }
        pages[key] = page
        return page
    }

}
