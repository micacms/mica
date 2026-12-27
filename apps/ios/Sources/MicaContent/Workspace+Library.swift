import Foundation
import MicaGit

/// The media library.
extension Workspace {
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
        guard place(path) != nil else { return nil }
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
        guard let place = place(path) else { return nil }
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
        if let age { throw EngineError(message: age.words) }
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

    var addedList: URL { folder.appending(path: ".git/mica-added") }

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
        if let age { throw EngineError(message: age.words) }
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
    func filesChanged() {
        version += 1
        switch outcome {
        case .published, .failed: outcome = nil
        default: break
        }
        Task { await readDrafts() }
        Task { await readTitles() }
    }
}
