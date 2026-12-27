import Foundation
import MicaGit
import Observation

public typealias Remote = MicaGit.Remote
public typealias DeployKey = MicaGit.DeployKey
public typealias SiteError = MicaGit.SiteError
public typealias Winner = MicaGit.Winner
typealias Decisions = MicaGit.Decisions
typealias Versions = MicaGit.Versions
public typealias Publication = MicaGit.Publication
public typealias Pointer = MicaGit.Pointer

/// Git, away from the screen. One action at a time.
actor Repository {
    private let site: Site
    init(folder: URL, remote: Remote) throws { site = try Site.open(folder, remote: remote) }
    func fetch() throws { try site.fetch() }
    func hasNews() throws -> Bool { try site.hasNews() }
    func onHost(_ path: String) throws -> String? { try site.onHost(path) }
    func catchUp() throws { try site.catchUp() }
    func waiting() throws -> Int { try site.waiting() }
    func changes(among paths: [String]?) throws -> [FileChange] { try site.changes(among: paths) }
    func committed(_ paths: [String]) throws -> [String: String] {
        try paths.reduce(into: [:]) { $0[$1] = try site.committed($1) }
    }
    func discard(_ changes: [FileChange]) throws { try site.discard(changes) }
    func commit(_ paths: [String], message: String, author: String) throws {
        try site.commit(paths, message: message, author: (author, "phone@example.invalid"))
    }
    func publish(_ decisions: Decisions?, check: @escaping @Sendable ([FileChange]) async throws -> Void) async throws {
        try await site.publish(decisions, check: check)
    }
    func versions(of ids: [String]) throws -> (seen: String, all: [String: Versions]) { try site.versions(of: ids) }
    func cleanLargeFiles() throws { try site.cleanLargeFiles() }
    func history() throws -> (branch: String, commit: String, lastSync: Date?, published: [Publication], unsent: [Publication]) {
        let (branch, commit) = try site.position()
        return (branch, commit, site.lastFetch, try site.published(10), try site.unsent(50))
    }
}

/// A document that is not published yet, or a deleted image of the library.
public struct Draft: Identifiable, Sendable {
    public enum Kind: Sendable { case document, order, image }
    /// The names of the bridge: `team/anna`, `home/`, `team/_order.json`, or the path of an image.
    public let id: String
    public let kind: Kind
    /// Nil for an image.
    public let part: Part?
    public let entry: String?
    public let review: Review
    /// What Publish refuses.
    public internal(set) var problems: [String] = []
    let files: [FileChange]
    public var label: String { part?.label ?? String(localized: "Media") }
    static let order = "_order.json"
}

/// Why the host does not take a change, as far as a person can do something about it.
public enum Refusal: Sendable { case readOnly, rule, other }

public enum Outcome: Equatable, Sendable {
    case published
    /// The change is safe on the device, and goes to the website later.
    case waits(String)
    case refused(String, Refusal)
    /// Somebody else changed these documents too. Nothing is lost: ask for each one whose version wins.
    case conflict([Clash])
    /// With what others published since, these documents are not correct any more. The change waits until somebody corrects them.
    case broken([String])
    case failed(String)
}

/// A document that somebody else changed too.
public struct Clash: Identifiable, Equatable, Sendable {
    /// The folder of the document in the project, or the path of a file.
    public let id: String
    /// As people know it, and the part that it is in.
    public let title: String, label: String
    /// `before` is the other version, and `after` is the one of this device.
    public let changes: [Review.Change]
    /// The one who deleted it.
    public let remover: Winner?
    /// The publication with the other version; nil when it is not known.
    public let other: Publication?
}

/// Something that went wrong with the project. The app keeps the last ones until it ends.
public struct Problem: Identifiable, Equatable, Sendable {
    public let id = UUID()
    public let date: Date
    public let text: String
}

/// How the clone on this device is: for the status page and the report.
public struct Status: Sendable {
    public let branch: String, commit: String
    public let lastSync: Date?
    /// The newest publications of the website, and those that it does not have yet.
    public let published: [Publication], unsent: [Publication]
    public let entries: Int, media: Int
    /// The size of the media library, and of all that the app keeps for this website.
    public let mediaBytes: Int, bytes: Int
    /// The version of Mica's core in this app.
    public let core: String
}

/// The website on this device: its content, the drafts, and the way to publish them.
@MainActor @Observable
public final class Workspace {
    public let parts: [Part]
    public let label: String?
    public private(set) var drafts: [Draft] = []
    /// The drafts were read at least once.
    public private(set) var knowsDrafts = false
    /// Publications that the website does not have yet.
    public private(set) var waiting = 0
    /// The files of the project change at this moment.
    public private(set) var isBusy = false
    public private(set) var isPublishing = false
    /// The app asks the website for news. A person can go on.
    public private(set) var isUpdating = false
    /// The documents that were saved since the drafts were read.
    private var justSaved: Set<String> = []
    /// Nobody can change a document at this moment.
    public var isLocked: Bool { isBusy || isPublishing || isOutdated }
    /// The model of the website is another one now. Only a new workspace can work with it: this one does not know all fields.
    public private(set) var isOutdated = false
    /// Waits for the end of an action that changes the files.
    public func settle() async { while isBusy || isPublishing { try? await Task.sleep(for: .milliseconds(100)) } }
    /// How the last publication ended, also when the app sent it later by itself. A newer change makes it old.
    public private(set) var outcome: Outcome?
    /// The state of the host that the documents in conflict come from.
    @ObservationIgnored private var seen: String?
    /// The saved documents with a value that is not correct: Publish waits for them.
    private var wrong: [Editor] = []
    public var incorrect: [Editor] { wrong.filter { $0.hasProblem && !$0.isRemoved } }
    func problemChanged(_ editor: Editor) {
        wrong.removeAll { $0 === editor || $0.isRemoved }
        if editor.hasProblem, editors.values.contains(where: { $0 === editor }) { wrong.append(editor) }
    }
    /// Why the last contact with the Git host failed; nil after a contact that worked.
    public private(set) var connection: Problem?
    /// The newest first.
    public private(set) var problems: [Problem] = []
    /// Counts the changes of the files, so that a list reads them again.
    public private(set) var version = 0
    /// Counts the images that arrived from Git LFS.
    public private(set) var arrived = 0
    /// Counts the moments when an image that did not arrive can get another try.
    public private(set) var tries = 0
    public var author: String

    @ObservationIgnored let engine: Engine
    /// The language of the app, for the messages.
    @ObservationIgnored private var language: String
    @ObservationIgnored private let repository: Repository
    /// Asks the host for news, so that a slow network does not hold the work on the files.
    @ObservationIgnored private let network: Repository
    /// The project folder, for what must be ready at once.
    @ObservationIgnored private let site: Site
    @ObservationIgnored private let content: URL
    @ObservationIgnored public let folder: URL
    @ObservationIgnored private let root: String
    /// The model as its file has it.
    @ObservationIgnored public let schema: String
    @ObservationIgnored private var editors: [String: Editor] = [:]
    @ObservationIgnored let shelf: Unfinished.Shelf
    /// New entries that were not a file yet when the app ended.
    public private(set) var unfinished: [Editor] = []
    /// Every document on a screen, also a new one that is not a file yet.
    @ObservationIgnored let open = NSHashTable<Editor>.weakObjects()
    private var unsaved: [Int] { open.allObjects.filter { $0.isDirty && !$0.isRemoved }.map(\.draft) }
    /// What the screens show until the reader has the newest: the entries of each collection, and the files of the library.
    public private(set) var lists: [String: EntryList] = [:]
    public private(set) var files: [LibraryFile] = []
    /// The library was read at least once.
    public private(set) var knowsFiles = false
    /// The titles of the entries that a relation can point to, by the collection.
    private var titles: [String: [Choice]] = [:]
    @ObservationIgnored private let reader: Reader
    @ObservationIgnored private let targets: [String]
    /// The languages of the website, the first one first; none when it has no translations.
    @ObservationIgnored public let locales: [String]
    @ObservationIgnored private var preparation: Task<Void, Never>?
    @ObservationIgnored private var pages: [String: String?] = [:]

    /// A key that can only read is no start: nobody would notice it before the first Publish.
    public nonisolated static func clone(_ remote: Remote, to folder: URL) throws {
        try Site.checkWriting(remote)
        _ = try Site.clone(remote, to: folder)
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
        targets = model.targets
        locales = model.locales
        reader = Reader(content: content, schema: schema, language: language)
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
    private func readTitles() async {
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
    public func file(_ path: String) -> URL {
        let file = content.appending(path: String(path.drop { $0 == "/" }))
        return Pointer(at: file).map(site.largeFiles.place) ?? file
    }

    /// Gets the file from Git LFS when it is not on this device.
    public func load(_ path: String) async {
        guard let pointer = Pointer(at: content.appending(path: String(path.drop { $0 == "/" }))), !site.largeFiles.has(pointer) else { return }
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
        fileprivate var files: [String: Data] = [:]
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
    private func files(in paths: [String]) -> [String: Data] {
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

    // MARK: Media library

    /// The files of the library, folder by folder. `files` has the last answer.
    @discardableResult
    public func library() async -> [LibraryFile] {
        let now = version
        guard let found: [LibraryFile] = try? await reader.ask("library", at: now) else { return files }
        if now == version {
            if files != found { files = found }
            knowsFiles = true
        }
        return found
    }

    /// A copy of a file with its own name, for a look at it: a file in Git LFS has another name on this device. Nil when it did not arrive.
    public func preview(_ path: String) async -> URL? {
        await load(path)
        let source = file(path)
        let copy = FileManager.default.temporaryDirectory.appending(path: "preview\(path)")
        guard Pointer(at: source) == nil else { return nil }
        try? FileManager.default.removeItem(at: copy)
        do {
            try FileManager.default.createDirectory(at: copy.deletingLastPathComponent(), withIntermediateDirectories: true)
            try FileManager.default.copyItem(at: source, to: copy)
        } catch { return nil }
        return copy
    }

    /// The size of a file of the library, also when it is not on this device yet.
    public func size(_ path: String) -> Int? {
        let place = content.appending(path: String(path.drop { $0 == "/" }))
        return Pointer(at: place)?.size ?? (try? place.resourceValues(forKeys: [.fileSizeKey]))?.fileSize
    }

    /// Where the files are used, also in open documents that are not saved.
    public func uses() async throws -> Uses {
        struct Use: Decodable { let path: String, by: Uses.Place }
        var uses: Uses = try await reader.ask("uses", at: version)
        let open: [Use] = try engine.call("usesOf", [unsaved])
        for one in open where uses.files[one.path]?.by.contains(where: { $0.part == one.by.part && $0.id == one.by.id }) != true {
            uses.files[one.path, default: .init(by: [], alts: [])].by.append(one.by)
        }
        return uses
    }

    /// Deletes a file that nothing uses. It is a draft, as every change.
    @discardableResult
    public func remove(_ file: LibraryFile) async throws -> Removed {
        saveAll()
        var now: Int
        var uses: Uses
        repeat {
            await settle()
            now = version
            uses = try await self.uses()
        } while isBusy || isPublishing || now != version
        guard uses.isUnused(file.path) else { throw EngineError(message: String(localized: "Something uses this file now. Remove it there first.")) }
        let path = String(file.path.dropFirst())
        let removed = Removed(files: files(in: [path]))
        try write([:], remove: [path])
        files.removeAll { $0.path == file.path }
        filesChanged()
        return removed
    }

    /// A document uses another file, and is perhaps not saved yet.
    func filesUsed() { version += 1 }

    /// The files that somebody put into the library before anything uses them. Other new files go away when no document uses them.
    /// Git cannot say that, so a file in its folder does.
    @ObservationIgnored private lazy var added: Set<String> = Set(
        ((try? String(contentsOf: addedList, encoding: .utf8)) ?? "").split(separator: "\n").map(String.init))
    {
        didSet { try? added.sorted().joined(separator: "\n").write(to: addedList, atomically: true, encoding: .utf8) }
    }
    private var addedList: URL { folder.appending(path: ".git/mica-added") }

    /// Puts a photo into the library. Gives its path, and false for one that the library had already: it has each file once.
    public func addToLibrary(photo data: Data, name: String) async throws -> (path: String, isNew: Bool) {
        let jpeg = try await Task.detached { try Photo.jpeg(from: data) }.value
        return try await addToLibrary(jpeg, type: "image") { try self.engine.call("newLibraryPhoto", [name, $0]) }
    }

    /// The same for a file of this device.
    public func addToLibrary(file url: URL) async throws -> (path: String, isNew: Bool) {
        let data = try await Task.detached { try Editor.read(url) }.value
        let name = url.lastPathComponent
        guard !data.isEmpty else { throw EngineError(message: String(localized: "The file is empty.")) }
        let ask = { (removed: [String]) throws -> NewFileAnswer in try self.engine.call("newLibraryFile", [name, data.prefix(4096).map(Int.init), removed]) }
        let answer = try ask([])
        if let problem = answer.problem { throw Editor.refusal(problem) }
        guard let type = answer.type else { return try await addToLibrary(photo: data, name: name) }
        return try await addToLibrary(data, type: type) { try ask($0).path ?? "" }
    }

    private func addToLibrary(_ data: Data, type: String, _ place: ([String]) throws -> String) async throws -> (path: String, isNew: Bool) {
        var removed: [String] = []
        var same: String?
        var now: Int
        repeat {
            await settle()
            now = version
            removed = try await removedFiles()
            same = await sameFile(data, type: type)
        } while isBusy || isPublishing || version != now
        guard !isOutdated else { throw EngineError(message: String(localized: "The app is still busy.")) }
        if let same { return (same, false) }
        let path = try place(removed)
        // First the note: without it, the file can go away again.
        added.insert(path)
        try add(data, at: path)
        filesChanged()
        return (path, true)
    }

    /// The deleted files that are not published yet.
    func removedFiles() async throws -> [String] {
        try await changes().filter { $0.isRemoved && $0.path.hasPrefix(inProject("media/")) }.map { "/" + inContent($0.path) }
    }

    /// The file of the library with the same type and bytes, so that the library has each one once.
    func sameFile(_ data: Data, type: String) async -> String? {
        let files = await library()
        let content = content
        return await Task.detached {
            let pointer = Pointer(of: data)
            return files.first { one in
                guard one.type == type else { return false }
                let file = content.appending(path: String(one.path.dropFirst()))
                if let known = Pointer(at: file) { return known == pointer }
                return (try? file.resourceValues(forKeys: [.fileSizeKey]))?.fileSize == data.count && (try? Data(contentsOf: file)) == data
            }?.path
        }.value
    }

    /// The lists show the change at once, and the drafts follow.
    private func filesChanged() {
        version += 1
        switch outcome {
        case .published, .failed: outcome = nil
        default: break
        }
        Task { await readDrafts() }
        Task { await readTitles() }
    }

    // MARK: Drafts

    /// The changes as Git knows them, and the files that the app wrote since. Nil: Git must look at all files.
    @ObservationIgnored private var seenChanges: [String: FileChange]?
    @ObservationIgnored private var touched: Set<String> = []
    /// Counts how often Git changed the files: an answer from before is not a start for the next one.
    @ObservationIgnored private var resets = 0
    @ObservationIgnored private var looking: Task<[FileChange], Error>?

    private func forgetChanges() {
        seenChanges = nil
        resets += 1
    }

    /// The files that differ from the last commit. Only the app writes here, so Git looks at all files once, and then at what the app wrote.
    private func changes() async throws -> [FileChange] {
        let before = looking
        let task = Task {
            _ = try? await before?.value
            let paths = touched
            let known = seenChanges
            let now = resets
            touched = []
            do {
                let fresh = try await repository.changes(among: known == nil ? nil : Array(paths))
                var all = known ?? [:]
                for path in paths { all[path] = nil }
                for change in fresh { all[change.path] = change }
                if now == resets { seenChanges = all }
                return all.values.sorted { $0.path < $1.path }
            } catch {
                seenChanges = nil
                throw error
            }
        }
        looking = task
        return try await task.value
    }

    private func putBackFiles(_ changes: [FileChange]) async throws {
        defer { touched.formUnion(changes.map(\.path)) }
        try await repository.discard(changes)
    }

    @ObservationIgnored private var asked = 0
    @ObservationIgnored private var answered = 0
    @ObservationIgnored private var reading: Task<Void, Never>?

    /// Lists what is not published yet. One run answers all who asked before it began.
    public func readDrafts() async {
        asked += 1
        let mine = asked
        while answered < mine {
            if let reading {
                await reading.value
                continue
            }
            let now = asked
            let task = Task {
                await listDrafts()
                answered = now
                reading = nil
            }
            reading = task
            await task.value
        }
    }

    private func listDrafts() async {
        // A new workspace has the folder now.
        guard !isOutdated else { return }
        let seen = justSaved
        guard let changes = try? await changes() else { return }
        defer {
            justSaved.subtract(seen)
            knowsDrafts = true
        }
        waiting = (try? await repository.waiting()) ?? 0
        var files: [String: [FileChange]] = [:]
        var order: [String] = []
        for change in changes {
            guard let key = document(of: change.path) else { continue }
            if files[key] == nil { order.append(key) }
            files[key, default: []].append(change)
        }
        var found: [Draft] = []
        var removed: [String: String] = [:]
        for key in order {
            let pieces = key.split(separator: "/", maxSplits: 1).map(String.init)
            guard let part = parts.first(where: { $0.name == pieces[0] }) else { continue }
            let entry = pieces.count > 1 ? pieces[1] : nil
            if entry == Draft.order {
                let path = files[key]![0].path
                guard let before = try? await repository.committed([path]),
                    let review: Review = try? await reader.ask("reviewOrder", [part.name, before[path]], at: version)
                else { continue }
                found.append(Draft(id: key, kind: .order, part: part, entry: nil, review: review, files: files[key]!))
                continue
            }
            // All files of the entry: an unchanged text belongs to the published version too.
            let folder = content.appending(path: key)
            let names = Set(
                ((try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []) + files[key]!.map { ($0.path as NSString).lastPathComponent })
            let paths = names.filter { $0 == "index.json" || $0.hasSuffix(".mdoc") }.map { inProject("\(key)/\($0)") }
            let now = version
            let before = (try? await repository.committed(paths)) ?? [:]
            let published = Dictionary(uniqueKeysWithValues: before.map { (inContent($0.key), $0.value) })
            guard let review: Review = try? await reader.ask("review", [part.name, entry, published], at: version) else { continue }
            let id = "\(part.name)/\(entry ?? "")"
            // Nothing to publish: the files get their old form back.
            if review.isSame == true, now == version, !isBusy, editors[id]?.isDirty != true, (try? write(published.mapValues { Data($0.utf8) })) != nil {
                editors[id]?.reload()
                continue
            }
            if review.isRemoved { removed[id] = before.values.joined(separator: "\n") }
            found.append(Draft(id: id, kind: .document, part: part, entry: entry, review: review, files: files[key]!))
        }
        // A deleted image belongs to the deleted entry that used it, or it is a change of its own.
        for change in changes where !change.isNew && change.path.hasPrefix(inProject("media/")) {
            let path = inContent(change.path)
            if let owner = found.firstIndex(where: { removed[$0.id]?.contains("/" + path) == true }) {
                let draft = found[owner]
                found[owner] = Draft(id: draft.id, kind: draft.kind, part: draft.part, entry: draft.entry, review: draft.review, files: draft.files + [change])
            } else {
                let review = Review(title: (path as NSString).lastPathComponent, isNew: false, isRemoved: change.isRemoved, changes: [])
                found.append(Draft(id: path, kind: .image, part: nil, entry: nil, review: review, files: [change]))
            }
        }
        for change in added.isEmpty ? [] : lonePhotos(changes) where added.contains("/" + inContent(change.path)) {
            let path = inContent(change.path)
            found.append(
                Draft(
                    id: path, kind: .image, part: nil, entry: nil,
                    review: Review(title: (path as NSString).lastPathComponent, isNew: true, isRemoved: false, changes: []), files: [change]))
        }
        let all = found.flatMap(\.files).map { ["path": inContent($0.path), "kind": $0.isNew ? "create" : $0.isRemoved ? "delete" : "update"] }
        let problems: [String: [String]]? = all.isEmpty ? [:] : try? await reader.ask("check", [all], at: version)
        drafts = found.map { draft in
            var draft = draft
            guard let problems else {
                draft.problems = [String(localized: "Mica could not check this change.")]
                return draft
            }
            draft.problems = Set([draft.id] + draft.files.map { inContent($0.path) }).sorted().flatMap { problems[$0] ?? [] }
            return draft
        }
    }

    private func inContent(_ path: String) -> String { String(path.dropFirst(root.isEmpty ? 0 : root.count + 1)) }
    private func inProject(_ path: String) -> String { root.isEmpty ? path : "\(root)/\(path)" }

    /// `pricing/herren` for `content/pricing/herren/index.json`; nil for a file that is not a document of the model.
    private func document(of path: String) -> String? {
        guard root.isEmpty || path.hasPrefix("\(root)/") else { return nil }
        let pieces = path.dropFirst(root.isEmpty ? 0 : root.count + 1).split(separator: "/").map(String.init)
        guard let part = parts.first(where: { $0.name == pieces.first }) else { return nil }
        if part.collection { return pieces.count == 3 || pieces.count == 2 && pieces[1] == Draft.order ? "\(pieces[0])/\(pieces[1])" : nil }
        return pieces.count == 2 ? pieces[0] : nil
    }

    @discardableResult
    public func discard(_ draft: Draft) async -> Outcome {
        await exclusively {
            try await putBackFiles(draft.files)
            if draft.kind == .image { added.remove("/" + draft.id) }
            if draft.kind == .document {
                editors[draft.id]?.forget()
                if draft.review.isNew { editors[draft.id] = nil }
            }
            try await dropUnusedPhotos()
            // An entry that comes back needs its photos.
            let texts = draft.files.compactMap { try? String(contentsOf: content.appending(path: inContent($0.path)), encoding: .utf8) }
            try await putBackFiles(
                changes().filter { change in
                    change.isRemoved && document(of: change.path) == nil && texts.contains { $0.contains("/" + inContent(change.path)) }
                })
        }
    }

    /// A photo that was chosen and then replaced again is not part of the change. One in a form that is not saved stays.
    @discardableResult
    private func dropUnusedPhotos() async throws -> [String: Data] {
        struct Use: Decodable { let path: String }
        let open: [Use] = try engine.call("filesOf", [unsaved])
        let inForms = Set(open.map(\.path))
        let unused = try await unusedPhotos(changes()).filter { !inForms.contains("/" + inContent($0.path)) }
        let dropped = files(in: unused.map { inContent($0.path) })
        try await putBackFiles(unused)
        return dropped
    }

    /// The new photos that no changed document uses, and that nobody put into the library by hand.
    private func unusedPhotos(_ changes: [FileChange]) -> [FileChange] { lonePhotos(changes).filter { !added.contains("/" + inContent($0.path)) } }

    private func lonePhotos(_ changes: [FileChange]) -> [FileChange] {
        let texts = changes.filter { document(of: $0.path) != nil }.compactMap {
            try? String(contentsOf: content.appending(path: inContent($0.path)), encoding: .utf8)
        }
        return changes.filter { change in
            change.isNew && change.path.hasPrefix(inProject("media/")) && !texts.contains { $0.contains("/" + inContent(change.path)) }
        }
    }

    // MARK: Website

    /// The app is on the screen again.
    public func refresh() async {
        forgetChanges()
        await readDrafts()
        if waiting > 0 { await networkReturned() } else { _ = await update() }
    }

    /// Gets what others published.
    public func update() async -> Outcome {
        guard !isBusy, !isUpdating, !isOutdated else { return .failed(String(localized: "The app is still busy.")) }
        isUpdating = true
        defer { isUpdating = false }
        let answer = await outcome(of: { try await network.fetch() })
        note(answer, online: true)
        if answer == .published { tries += 1 }
        // Publish gets the news itself. And without news nothing changes, so nobody has to wait.
        guard answer == .published, !isLocked, (try? await repository.hasNews()) != false, !isLocked else {
            await readDrafts()
            return answer
        }
        saveAll()
        // A new model closes all forms. What is not a file yet would be lost, such as an entry without a title: the model waits for the next time.
        if !unsaved.isEmpty, (try? await repository.onHost(inProject(".mica/schema.json"))) != schema { return answer }
        return await exclusively {
            // A draft of a document that somebody else changed: Publish asks whose version wins.
            do { try await repository.catchUp() } catch SiteError.conflict {} catch SiteError.git(code: -13, _) {}
        }
    }

    /// Sends all drafts to the website. `answers`: whose version wins, for each document in conflict.
    @discardableResult
    public func publish(_ answers: [Clash.ID: Winner] = [:]) async -> Outcome {
        guard !isPublishing, !isOutdated else { return .failed(String(localized: "The app is still busy.")) }
        isPublishing = true
        defer { isPublishing = false }
        let end = await publishDrafts(answers.isEmpty ? nil : seen.map { Decisions(seen: $0, winners: answers) })
        outcome = end
        return end
    }

    private func publishDrafts(_ decisions: Decisions?) async -> Outcome {
        while isBusy || isUpdating { try? await Task.sleep(for: .milliseconds(100)) }
        saveAll()
        if editors.values.contains(where: \.hasProblem) { return .failed(String(localized: "A document has a value that is not correct yet.")) }
        await readDrafts()
        let ready = drafts
        guard ready.allSatisfy(\.problems.isEmpty) else { return .failed(String(localized: "A document is not complete yet.")) }
        return await exclusively(online: true) {
            if !ready.isEmpty {
                try await dropUnusedPhotos()
                let changes = try await changes()
                let unused = unusedPhotos(changes)
                let photos = changes.filter { $0.path.hasPrefix(inProject("media/")) && !unused.contains($0) }
                let removed = String(localized: "removed")
                let title = ready.map {
                    $0.review.isRemoved
                        ? "\($0.label): \($0.review.title) (\(removed))" : $0.review.title == $0.label ? $0.label : "\($0.label): \($0.review.title)"
                }.joined(separator: ", ")
                try await repository.commit(
                    Set((ready.flatMap(\.files) + photos).map(\.path)).sorted(), message: "\(title.prefix(120))\n\nPublished-with: Mica\n", author: author)
                added.subtract(photos.map { "/" + inContent($0.path) })
            }
            try await send(decisions)
        }
    }

    private func send(_ decisions: Decisions?) async throws {
        try await repository.publish(decisions) { [weak self] in try await self?.checkTogether($0) }
    }

    private struct Broken: Error { let documents: [String] }

    /// Two changes that are correct each can be wrong together, such as a link to an entry that somebody deleted. Here the files have both.
    private func checkTogether(_ changes: [FileChange]) async throws {
        version += 1
        let now = try String(contentsOf: content.appending(path: ".mica/schema.json"), encoding: .utf8)
        // The others can have brought another model, and that is the one of the website now.
        let reader = now == schema ? reader : Reader(content: content, schema: now, language: language)
        let all = changes.filter { root.isEmpty || $0.path.hasPrefix("\(root)/") }.map {
            ["path": inContent($0.path), "kind": $0.isNew ? "create" : $0.isRemoved ? "delete" : "update"]
        }
        let problems: [String: [String]] = try await reader.ask("check", [all], at: version)
        // A draft that nobody published can be unfinished. It does not go out.
        let drafts = Set(try await repository.changes(among: nil).compactMap { document(of: $0.path) })
        var found: [String] = []
        for (key, texts) in problems.sorted(by: { $0.key < $1.key }) where !drafts.contains(key.hasSuffix("/") ? String(key.dropLast()) : key) {
            let name = await name(
                of: inProject(key.hasSuffix("/") ? "\(key)index.json" : key.hasSuffix(".json") || key.hasPrefix("media/") ? key : "\(key)/index.json"))
            found += Set(texts).sorted().map { "\(name): \($0)" }
        }
        if !found.isEmpty { throw Broken(documents: found) }
    }

    /// Sends what waits for a network. Drafts stay drafts.
    public func send() async {
        guard waiting > 0, !isLocked, !isUpdating else { return }
        isPublishing = true
        defer { isPublishing = false }
        saveAll()
        if !unsaved.isEmpty {
            // The way to the host can bring a new model, which closes the open forms: see `update`.
            let answer = await self.outcome(of: { try await network.fetch() })
            note(answer, online: true)
            guard answer == .published else {
                outcome = answer
                return
            }
            guard (try? await repository.onHost(inProject(".mica/schema.json"))) == schema else { return }
        }
        outcome = await exclusively(online: true) { try await send(nil) }
    }

    /// The network is back. The first try can come too early, so there are a few.
    public func networkReturned() async {
        tries += 1
        if waiting == 0, connection != nil { _ = await update() }
        for pause in [0, 2, 5, 10] {
            guard waiting > 0 else { return }
            try? await Task.sleep(for: .seconds(pause))
            await send()
            if case .waits = outcome { continue }
            if !isLocked, !isUpdating { return }
        }
    }

    /// Something waits, and the app can send it without a person.
    public var canSend: Bool {
        switch outcome {
        case .conflict, .refused, .broken: false
        default: waiting > 0 && !isOutdated
        }
    }

    /// Finishes what a person published, before the app stops.
    public func finish() async {
        await settle()
        await readDrafts()
        if waiting > 0 { await networkReturned() }
        // Another try can still run.
        await settle()
    }

    public func saveAll() { for editor in open.allObjects where !editor.isPiece { editor.save() } }

    /// One action on the project at a time. After it, the screens show the files as they are now.
    @discardableResult
    private func exclusively(online: Bool = false, _ action: () async throws -> Void) async -> Outcome {
        guard !isBusy else { return .failed(String(localized: "The app is still busy.")) }
        isBusy = true
        defer { isBusy = false }
        let outcome = await outcome(of: action)
        note(outcome, online: online)
        // Git changed the files.
        forgetChanges()
        guard (try? String(contentsOf: content.appending(path: ".mica/schema.json"), encoding: .utf8)) == schema else {
            isOutdated = true
            return outcome
        }
        version += 1
        for editor in editors.values { editor.reload() }
        Task { await readTitles() }
        await readDrafts()
        return outcome
    }

    private func outcome(of action: () async throws -> Void) async -> Outcome {
        var outcome = Outcome.published
        do { try await action() } catch let error as SiteError {
            switch error {
            case .conflict(let paths):
                outcome = .conflict(await clashes(paths))
            case .offline(let detail): outcome = .waits(detail)
            case .refused(let detail): outcome = .refused(detail, .other)
            case .readOnly(let detail): outcome = .refused(detail, .readOnly)
            case .rule(let detail): outcome = .refused(detail, .rule)
            case .unknownHost: outcome = .refused(String(localized: "The Git host has an unknown key."), .other)
            case .git(let code, let message): outcome = .failed("\(message) (\(code))")
            }
        } catch let broken as Broken { outcome = .broken(broken.documents) } catch { outcome = .failed(error.localizedDescription) }
        return outcome
    }

    /// The documents of these paths, with what differs between the two versions.
    private func clashes(_ paths: [String]) async -> [Clash] {
        // The order of a list is one file, and each other document is a folder.
        let keys = paths.map { path in document(of: path).flatMap { $0.hasSuffix("/\(Draft.order)") ? nil : $0 } }
        let ids = zip(paths, keys).map { $1.map(inProject) ?? $0 }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        let versions = try? await repository.versions(of: ids)
        seen = versions?.seen
        var found: [Clash] = []
        for id in ids {
            let one = versions?.all[id]
            let path = inContent(id)
            let pieces = path.split(separator: "/", maxSplits: 1).map(String.init)
            let part = parts.first { $0.name == pieces.first }
            let texts = { (side: Versions.Side?) in Dictionary(uniqueKeysWithValues: (side?.texts ?? [:]).map { (self.inContent($0.key), $0.value) }) }
            var review: Review?
            if let part, one != nil {
                let theirs = texts(one?.theirs)
                let mine = texts(one?.mine)
                review =
                    pieces.last == Draft.order
                    ? try? await reader.ask("reviewOrder", [part.name, theirs[path], mine[path] as Any? ?? NSNull()], at: version)
                    : try? await reader.ask("versions", [part.name, part.collection ? pieces.last : nil, theirs, mine], at: version)
            }
            found.append(
                Clash(
                    id: id, title: review?.title ?? (path as NSString).lastPathComponent, label: part?.label ?? String(localized: "Media"),
                    changes: review?.changes ?? [],
                    remover: one.flatMap { !$0.mine.isThere ? .mine : !$0.theirs.isThere ? .theirs : nil }, other: one?.other))
        }
        return found
    }

    private func note(_ outcome: Outcome, online: Bool) {
        let isAnswer: Bool
        let text: String
        switch outcome {
        case .published, .conflict, .broken:
            if online { connection = nil }
            return
        case .waits(let detail), .refused(let detail, _): (isAnswer, text) = (true, detail)
        case .failed(let detail): (isAnswer, text) = (false, detail)
        }
        if online, isAnswer { connection = Problem(date: connection?.date ?? .now, text: text) }
        // The same problem again, as on each try without a network, is one line.
        if problems.first?.text == text { problems.removeFirst() }
        problems = Array(([Problem(date: .now, text: text)] + problems).prefix(20))
    }

    // MARK: Status

    public func status() async -> Status? {
        guard let history = try? await repository.history(), let core: String = try? engine.call("version", []) else { return nil }
        let content = content
        let folder = folder
        let collections = parts.filter(\.collection).map(\.name)
        let (entries, media, bytes) = await Task.detached {
            let manager = FileManager.default
            let entries = collections.reduce(0) { sum, name in
                let folders = (try? manager.contentsOfDirectory(atPath: content.appending(path: name).path)) ?? []
                return sum + folders.count { manager.fileExists(atPath: content.appending(path: "\(name)/\($0)/index.json").path) }
            }
            return (entries, Self.files(in: content.appending(path: "media"), isLibrary: true), Self.files(in: folder).bytes)
        }.value
        return Status(
            branch: history.branch, commit: history.commit, lastSync: history.lastSync, published: history.published, unsent: history.unsent,
            entries: entries, media: media.count, mediaBytes: media.bytes, bytes: bytes, core: core)
    }

    private nonisolated static func files(in folder: URL, isLibrary: Bool = false) -> (count: Int, bytes: Int) {
        let keys: Set<URLResourceKey> = [.isRegularFileKey, .fileSizeKey]
        var count = 0
        var bytes = 0
        for case let file as URL in FileManager.default.enumerator(at: folder, includingPropertiesForKeys: Array(keys)) ?? .init() {
            guard let facts = try? file.resourceValues(forKeys: keys), facts.isRegularFile == true else { continue }
            if !file.lastPathComponent.hasPrefix(".") { count += 1 }
            // Of a file in Git LFS, the library has the pointer only.
            bytes += isLibrary ? Pointer(at: file)?.size ?? facts.fileSize ?? 0 : facts.fileSize ?? 0
        }
        return (count, bytes)
    }

    /// A file as people know it: "Preise: herren".
    private func name(of path: String) async -> String {
        guard let pieces = document(of: path)?.split(separator: "/").map(String.init), let part = parts.first(where: { $0.name == pieces[0] }) else {
            return path
        }
        guard pieces.count > 1, pieces[1] != Draft.order else { return part.label }
        let title = (try? await entries(of: part))?.entries.first { $0.id == pieces[1] }?.title
        return "\(part.label): \(title ?? pieces[1])"
    }
}
