import Foundation
import Observation

/// One open document. It saves by itself, as a draft on the device.
@MainActor @Observable
public final class Editor {
    public private(set) var form: Form
    /// A value that cannot be saved, such as a wrong web address. It stays in the form.
    public private(set) var hasProblem = false
    public internal(set) var problem: String?
    /// Counts the changes that move rows, so that an input does not keep the text of another row.
    public private(set) var shape = 0
    /// Counts how often the files were read again, for a text view: it holds the text itself.
    public private(set) var reloads = 0
    public private(set) var id: String?
    /// A person still writes this new entry. It is no file before that ends, because its ID comes from the whole title.
    public var isBeingWritten = false
    /// It has an ID, or a title for one.
    public private(set) var isNamed = false
    /// The places in the form that wait for a file: see `place`.
    public private(set) var loading: Set<String> = []
    /// The fields and the files (see `place`) with a text that this device suggested, until somebody changes it.
    public private(set) var suggested: Set<String> = []
    /// The fields with a value from the photo that the entry started with, until somebody changes them.
    public internal(set) var fromPhoto: Set<String> = []
    /// Why the last file did not come to its place.
    public private(set) var fileProblem: (place: String, text: String)?
    public let part: Part

    @ObservationIgnored private weak var workspace: Workspace?
    @ObservationIgnored private let engine: Engine
    @ObservationIgnored private(set) var draft: Int
    @ObservationIgnored private var saving: Task<Void, Never>?
    /// The files as this document knows them.
    @ObservationIgnored private var known: [String: Data] = [:]
    /// It has something that the file does not have; for a piece, that its text does not have.
    @ObservationIgnored private(set) var isDirty = false
    /// The entry is gone: a late save must not bring it back.
    @ObservationIgnored var isRemoved = false {
        didSet {
            saving?.cancel()
            if isRemoved { dropKept() }
        }
    }
    /// The name of what `keep` writes: a new entry has none of its own yet.
    @ObservationIgnored private let keptName: String
    @ObservationIgnored private var isKept = false

    /// For an image or a block of a formatted text: the document with the text, and where each change goes.
    @ObservationIgnored private let parent: Editor?
    @ObservationIgnored private let onChange: (JSON?) -> Void
    public var isPiece: Bool { parent != nil }
    /// The document that is a file.
    var root: Editor { parent?.root ?? self }

    /// `id` nil for a singleton, and "" for a new entry. `original`: the entry that the new one is a copy of.
    init(part: Part, id: String?, original: String? = nil, workspace: Workspace) throws {
        self.part = part
        self.id = id == "" ? nil : id
        self.workspace = workspace
        parent = nil
        onChange = { _ in }
        engine = workspace.engine
        draft = try engine.call("edit", original.map { [part.name, id, $0] } ?? [part.name, id])
        form = try engine.call("form", [draft])
        if id != "" { known = workspace.documentFiles(part, id) }
        // A copy is worth a file without another word.
        isDirty = original != nil
        keptName = Self.keptName(part, id)
        workspace.open.add(self)
    }

    /// A form that was not finished when the app ended.
    init(_ kept: Unfinished, name: String, part: Part, workspace: Workspace) throws {
        self.part = part
        id = kept.id
        self.workspace = workspace
        parent = nil
        onChange = { _ in }
        engine = workspace.engine
        draft = try engine.call("resume", [part.name, kept.id, kept.values])
        form = try engine.call("form", [draft])
        if !kept.isNew { known = workspace.documentFiles(part, kept.id) }
        (isDirty, isKept, keptName) = (true, true, name)
        workspace.open.add(self)
    }

    private static func keptName(_ part: Part, _ id: String?) -> String { id == "" ? "\(part.name)~+\(UUID().uuidString)" : "\(part.name)~\(id ?? "")" }

    /// The file cannot have the values yet, so another place keeps them.
    private func keep() {
        guard let values: String = try? engine.call("keep", [draft]) else { return }
        do {
            try workspace?.shelf.keep(Unfinished(part: part.name, id: id, isNew: part.collection && id == nil, values: values), as: keptName)
            isKept = true
        } catch { problem = error.localizedDescription }
    }

    private func dropKept() {
        guard isKept else { return }
        isKept = false
        workspace?.shelf.drop(keptName)
    }

    /// An image or a block of a formatted text as a document of its own. `onChange` gets the piece after each change; nil while the text cannot have it.
    public init(piece: JSON, of node: Node, in parent: Editor, onChange: @escaping (JSON?) -> Void) throws {
        part = parent.part
        id = parent.id
        workspace = parent.workspace
        engine = parent.engine
        self.parent = parent
        self.onChange = onChange
        keptName = ""
        draft = try engine.call("editPiece", [parent.draft, node.id, piece.any])
        form = try engine.call("form", [draft])
        workspace?.open.add(self)
    }

    isolated deinit { try? engine.run("close", [draft]) }

    /// What a field offers.
    public func choices(_ node: Node) -> [Choice] { workspace?.choices(node) ?? node.options ?? [] }

    /// The values that other entries have most in this field, the most frequent one first.
    public func often(_ node: Node) async -> [String] { isPiece ? [] : await workspace?.often(self, node) ?? [] }

    public func set(_ node: Node, _ value: Any?) {
        suggested.remove(node.id)
        fromPhoto.remove(node.id)
        change { try $0.run("set", [draft, node.id, value]) }
    }
    /// A formatted text as lines; nil when the app cannot give it back as it is, so that only its source can change.
    public func richText(_ node: Node) -> (text: RichText, blocks: [Choice])? {
        struct Answer: Decodable {
            let doc: JSON
            let locked: [String]
            let blocks: [Choice]
        }
        guard let answer: Answer = try? engine.call("richText", [draft, node.id]), answer.locked.isEmpty, let text = RichText(document: answer.doc),
            let old: String = try? engine.call("markdoc", [draft, node.id, answer.doc.any]),
            let new: String = try? engine.call("markdoc", [draft, node.id, text.document.any]), old == new
        else { return nil }
        return (text, answer.blocks)
    }
    public func setRichText(_ node: Node, _ text: RichText) { change { try $0.run("setRichText", [draft, node.id, text.document.any]) } }
    /// The text of the file when it is not this one: somebody else changed it.
    public func otherText(_ node: Node, than text: RichText) -> RichText? {
        guard let fresh = richText(node)?.text, let new: String = try? engine.call("markdoc", [draft, node.id, fresh.document.any]),
            let old: String = try? engine.call("markdoc", [draft, node.id, text.document.any]), new != old
        else { return nil }
        return fresh
    }
    /// A new block of the website for a formatted text.
    public func newBlock(_ node: Node, _ name: String) -> JSON? { try? engine.call("newBlock", [draft, node.id, name]) }
    /// What a text shows for an image or a block.
    public func card(_ node: Node, _ piece: JSON) -> PieceCard? { try? engine.call("card", [draft, node.id, piece.any]) }
    /// Why a text cannot be the address of a link; nil when it can.
    public func linkProblem(_ address: String) -> String? { try? engine.call("linkProblem", [address]) as String? }
    public func setPlace(_ node: Node, latitude: Double, longitude: Double) {
        fromPhoto.remove(node.id)
        change { try $0.run("setLocation", [draft, node.id, latitude, longitude]) }
    }
    public func setAlt(_ node: Node, _ index: Int, _ text: String) {
        suggested.remove(Self.place(node, index))
        change { try $0.run("setAlt", [draft, node.id, index, text]) }
    }
    public func suggestAlt(_ node: Node, _ index: Int, _ text: String) {
        setAlt(node, index, text)
        suggested.insert(Self.place(node, index))
    }
    /// Fills the fields that are still empty. Gives the way back, for the texts that nobody changed since; nil when nothing was empty.
    public func suggest(_ texts: [(field: String, text: String)]) -> (count: Int, back: () -> Void)? {
        let new = texts.filter { one in node(one.field)?.text?.isEmpty != false && !one.text.isEmpty }
        guard !new.isEmpty else { return nil }
        let write = { (editor: Editor, texts: [(String, String?)]) in editor.change { for (id, text) in texts { try $0.run("set", [editor.draft, id, text]) } }
        }
        write(self, new.map { ($0.field, $0.text) })
        suggested.formUnion(new.map(\.field))
        return (
            new.count,
            { [weak self] in
                guard let self else { return }
                write(self, new.filter { one in self.node(one.field)?.text == one.text }.map { ($0.field, nil) })
                suggested.subtract(new.map(\.field))
            }
        )
    }
    /// Adds a row at the end, and gives its path. `start` is the answer to the first choice of the list.
    @discardableResult public func addRow(_ node: Node, block: String? = nil, start: String? = nil) -> String {
        let place = "\(node.id).\(self.node(node.id)?.rows?.count ?? 0)"
        let choice = self.node(node.id)?.firstChoice
        change(moves: true) {
            try $0.run("addRow", [draft, node.id, block])
            if let start, let choice { try $0.run("set", [draft, choice.id, start]) }
        }
        return place
    }
    /// Takes a new row away again when nobody wrote anything into it.
    public func dropUntouched(_ place: String) {
        guard let (list, index, _) = Self.row(of: place + "."), node(list)?.rows.map({ $0.indices.contains(index) }) == true,
            (try? engine.call("dropUntouched", [draft, list, index])) == true
        else { return }
        change(moves: true) { _ in }
    }
    /// The innermost row that a path goes through: `route.3.waypoint` is in row 3 of `route`.
    private static func row(of path: String) -> (list: String, index: Int, field: String)? {
        let keys = path.split(separator: ".", omittingEmptySubsequences: false).map(String.init)
        guard let at = keys.dropLast().lastIndex(where: { Int($0) != nil }), at > 0 else { return nil }
        return (keys[..<at].joined(separator: "."), Int(keys[at])!, keys[(at + 1)...].joined(separator: "."))
    }

    /// Where the entries that a field links to are probably: at the entry before it in the same list, or where this entry is itself. Nil when the entries have no place.
    public func center(for node: Node) -> (place: Place, name: String?)? {
        guard let name = node.collection, let entries = workspace?.lists[name]?.entries, entries.contains(where: { $0.place != nil }) else { return nil }
        var others: [String] = node.multiple == true ? (node.chosen ?? []).reversed() : []
        if let (list, index, field) = Self.row(of: node.id), let rows = self.node(list)?.rows {
            let before = rows.indices.filter { $0 < index }.reversed()
            let after = rows.indices.filter { $0 > index }
            others += (before + after).flatMap { self.node("\(list).\($0).\(field)")?.chosen ?? [] }
        }
        let chosen = Set(others)
        let places = Dictionary(entries.filter { chosen.contains($0.id) }.map { ($0.id, $0) }) { first, _ in first }
        if let near = others.lazy.compactMap({ places[$0] }).first(where: { $0.place != nil }) { return (near.place!, near.title) }
        guard !isPiece, let own = part.place.flatMap(self.node), let latitude = own.latitude, let longitude = own.longitude else { return nil }
        return (Place(latitude: latitude, longitude: longitude), nil)
    }
    public func copyRow(_ node: Node, _ index: Int) { change(moves: true) { try $0.run("copyRow", [draft, node.id, index]) } }
    /// Gives the way back: it puts the row where it was.
    @discardableResult public func removeRow(_ node: Node, _ index: Int) -> () -> Void {
        var row: JSON?
        change(moves: true) { row = try $0.call("removeRow", [draft, node.id, index]) }
        return { [weak self] in
            guard let self, let row else { return }
            change(moves: true) { try $0.run("putRow", [self.draft, node.id, index, row.any]) }
        }
    }
    /// Gives the way back: it puts the file where it was.
    @discardableResult public func removeFile(_ node: Node, _ index: Int) -> () -> Void {
        var file: JSON?
        change(moves: true) { file = try $0.call("takeFile", [draft, node.id, index]) }
        return { [weak self] in
            guard let self, let file else { return }
            change(moves: true) { try $0.run("putFile", [self.draft, node.id, index, file.any]) }
            workspace?.filesUsed()
        }
    }

    /// The field as it is now, for a screen that stays open while the form changes.
    public func node(_ id: String) -> Node? {
        func find(_ nodes: [Node]) -> Node? {
            for node in nodes where id == node.id || id.hasPrefix(node.id + ".") {
                if id == node.id { return node }
                if let found = find(node.nodes ?? []) ?? node.rows.flatMap({ $0.lazy.compactMap { find($0.nodes) }.first }) { return found }
            }
            return nil
        }
        return find(form.nodes)
    }

    /// `to` counts as SwiftUI does: the place before the row is taken out.
    /// The answer takes the change back, as long as `shape` is the same.
    @discardableResult public func moveRow(_ node: Node, from: Int, to: Int) -> () -> Void {
        let end = to > from ? to - 1 : to
        change(moves: true) { try $0.run("moveRow", [draft, node.id, from, end]) }
        return { [weak self] in
            guard let self else { return }
            change(moves: true) { try $0.run("moveRow", [self.draft, node.id, end, from]) }
        }
    }

    /// The name of a place for a file, in `loading` and `fileProblem`.
    public static func place(_ node: Node, _ index: Int) -> String { "\(node.id)/\(index)" }

    /// Puts a photo into the media library, and uses it at this place. The old file stays in the library.
    public func setPhoto(_ node: Node, _ index: Int, _ data: Data) async {
        await bring(node, index) { _ in try await self.photo(data) }
    }

    /// The paths of the fields that still stop a publish, in the order to ask for them.
    public func missing() -> [String] {
        _ = form
        return (try? engine.call("missing", [draft])) ?? []
    }

    /// A file is on its way to one of the fields.
    public var isLoading: Bool { !loading.isEmpty }

    /// Starts a new entry with a title, in the first language of the website. The answer is the field; nil when a title is no text here.
    public func start(named title: String) -> String? {
        guard id == nil, let path = missing().first, let field = node(path), let text = field.localized == true ? field.nodes?.first : field,
            text.kind == "text"
        else { return nil }
        set(text, title)
        return path
    }

    /// Starts a new entry with a photo, and with what the photo says. `load` can need a long time, such as for a photo in iCloud.
    public func start(with load: @escaping () async throws -> (data: Data, facts: Photo.Facts)) async {
        guard let node = part.photo.flatMap(node) else { return }
        await bring(node, 0) { stay in
            let (data, facts) = try await load()
            try stay()
            self.fill(from: facts)
            return try await self.photo(data)
        }
    }

    /// The most bytes of a file, as in the Mica editor.
    public nonisolated static let largest = 25 * 1024 * 1024

    /// Puts a file of this device into the media library, and uses it at this place. A photo becomes one as from the camera.
    public func addFile(_ node: Node, _ index: Int, from url: URL) async {
        await bring(node, index) { stay in
            let data = try await Task.detached { try Self.read(url) }.value
            try stay()
            guard !data.isEmpty else { throw EngineError(message: String(localized: "The file is empty.")) }
            let ask = { (removed: [String]) throws -> NewFileAnswer in
                try self.engine.call("newFile", [self.draft, node.id, url.lastPathComponent, data.prefix(4096).map(Int.init), removed])
            }
            let answer = try ask([])
            if let problem = answer.problem { throw Self.refusal(problem) }
            guard let type = answer.type else { return try await self.photo(data) }
            return NewFile(data: data, type: type) { try ask($0).path ?? "" }
        }
    }

    /// Why the library does not take a file, in words.
    static func refusal(_ problem: String) -> EngineError {
        let text =
            switch problem {
            case "video": String(localized: "Mica does not keep videos: they make the website's files large. Put the video on a video service, and link to it.")
            case "accept": String(localized: "This field does not take this type of file.")
            default: String(localized: "Mica cannot keep this type of file.")
            }
        return EngineError(message: text)
    }

    /// A file for the library. `path` gets the deleted files that are not published yet.
    private struct NewFile {
        let data: Data, type: String
        let path: ([String]) throws -> String
    }

    private func photo(_ data: Data) async throws -> NewFile {
        let jpeg = try await Task.detached { try Photo.jpeg(from: data) }.value
        return NewFile(data: jpeg, type: "image") { try self.engine.call("newPhotoPath", [self.root.draft, $0]) }
    }

    /// A file can need a long time, such as one in iCloud. It comes only when its place is still the same: `stay` throws when it is not.
    private func bring(_ node: Node, _ index: Int, _ load: (_ stay: @MainActor () throws -> Void) async throws -> NewFile) async {
        let place = Self.place(node, index)
        let before = (shape, reloads)
        guard let workspace, !loading.contains(place) else { return }
        let stay: @MainActor () throws -> Void = {
            guard (self.shape, self.reloads) == before, !self.root.isRemoved, !workspace.isOutdated else {
                throw EngineError(message: String(localized: "The form changed while the file was on its way. Choose the file again."))
            }
        }
        loading.insert(place)
        fileProblem = nil
        defer { loading.remove(place) }
        do {
            let file = try await load(stay)
            var removed: [String] = []
            var same: String?
            var version: Int
            // Publish puts away the files that no document uses. From here to the end nothing can come between.
            repeat {
                await workspace.settle()
                version = workspace.version
                removed = try await workspace.removedFiles()
                same = await workspace.sameFile(file.data, type: file.type)
            } while workspace.isBusy || workspace.isPublishing || workspace.version != version
            try stay()
            let path = try same ?? file.path(removed)
            if let files = node.files, files.indices.contains(where: { $0 != index && files[$0].path == path }) {
                throw EngineError(message: String(localized: "This field has the file already."))
            }
            if same == nil { try workspace.add(file.data, at: path) }
            setFile(node, index, path)
        } catch { fileProblem = (place, error.localizedDescription) }
    }

    /// Another app can own the file, and it can be in iCloud only.
    nonisolated static func read(_ url: URL) throws -> Data {
        let isOpen = url.startAccessingSecurityScopedResource()
        defer { if isOpen { url.stopAccessingSecurityScopedResource() } }
        let check = { (place: URL) in
            guard let size = try place.resourceValues(forKeys: [.fileSizeKey]).fileSize, size > largest else { return }
            throw EngineError(
                message: String(
                    localized:
                        "The file is larger than \(largest.formatted(.byteCount(style: .memory).locale(Speech.shared.locale))). Make it smaller, then try again."
                ))
        }
        // Before iCloud sends it, too.
        try check(url)
        var problem: NSError?
        var result: Result<Data, Error>?
        NSFileCoordinator().coordinate(readingItemAt: url, options: .withoutChanges, error: &problem) { place in
            result = Result {
                try check(place)
                return try Data(contentsOf: place)
            }
        }
        if let problem { throw problem }
        return try result?.get() ?? Data()
    }

    /// Uses a file of the media library at this place.
    public func setFile(_ node: Node, _ index: Int, _ path: String) {
        change(moves: true) { try $0.run("setFile", [draft, node.id, index, path]) }
        workspace?.filesUsed()
    }
    /// The folder in the library for the files of this document, such as `/media/team/anna/`.
    public var ownFolder: String { (try? engine.call("ownFolder", [root.draft])) ?? "" }

    private func change(moves: Bool = false, _ action: (Engine) throws -> Void) {
        do {
            try action(engine)
            let piece = isPiece ? try engine.call("piece", [draft]) as JSON? : nil
            form = try engine.call("form", [draft])
            if moves {
                shape += 1
                fileProblem = nil
            }
            isDirty = !isPiece || piece == nil
            if isPiece { onChange(piece) }
        } catch { problem = error.localizedDescription }
        if !isPiece { saveSoon() }
    }

    private func saveSoon() {
        saving?.cancel()
        saving = Task { [weak self] in
            try? await Task.sleep(for: .seconds(0.8))
            if !Task.isCancelled { self?.save() }
        }
    }

    /// Writes the draft now.
    public func save() {
        if let parent { return parent.save() }
        saving?.cancel()
        guard isDirty, !isRemoved, workspace?.isOutdated != true else { return }
        // The files change under the document at this moment.
        if workspace?.isBusy == true { return saveSoon() }
        do {
            let saved: Saved = try engine.call("save", [draft, workspace?.publishedTexts(part, id) ?? [:], isBeingWritten])
            hasProblem = !saved.ok
            isNamed = saved.isNamed
            workspace?.problemChanged(self)
            form = try engine.call("form", [draft])
            guard saved.ok else { return keep() }
            try workspace?.write(saved.files.mapValues { Data($0.utf8) }, remove: saved.remove)
            id = saved.id
            // A new entry without a title is not a file yet, and neither is one that a person still writes.
            isDirty = part.collection && saved.id == nil
            problem = nil
            if isDirty { return keep() }
            known = workspace?.documentFiles(part, id) ?? [:]
            dropKept()
            workspace?.documentSaved(self)
        } catch {
            problem = error.localizedDescription
            keep()
        }
    }

    /// A new entry that nobody typed into can go without a question.
    public var isUntouched: Bool { id == nil && !isDirty }

    /// Lets go what is not saved: somebody discarded the change.
    func forget() {
        saving?.cancel()
        isDirty = false
        hasProblem = false
        workspace?.problemChanged(self)
        dropKept()
    }

    /// The names of other entries or the language are new.
    func showTitles() { if let same: Form = try? engine.call("form", [draft]) { form = same } }

    /// Reads the files again when somebody else changed them, and nothing here waits to be saved.
    func reload() {
        guard !isDirty, id != nil || !part.collection else { return }
        let files = workspace?.documentFiles(part, id) ?? [:]
        guard files != known else { return }
        guard let fresh: Int = try? engine.call("edit", [part.name, part.collection ? id : nil]),
            let newForm: Form = try? engine.call("form", [fresh])
        else { return }
        try? engine.run("close", [draft])
        draft = fresh
        known = files
        form = newForm
        suggested = []
        fromPhoto = []
        shape += 1
        reloads += 1
    }
}
