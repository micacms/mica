import Foundation
import MicaGit

/// The ways back: a publication that the host does not take, and a version that lost in a conflict.
extension Workspace {
    /// Makes what the website did not take drafts again, so that a person can change or discard it.
    @discardableResult
    public func takeBack() async -> Outcome {
        let end = await exclusively {
            try await repository.takeBack()
            forgetChanges()
            // A photo that somebody put into the library by hand is a change of its own again.
            added.formUnion(lonePhotos(try await changes()).map { "/" + inContent($0.path) })
        }
        if end == .published { outcome = nil }
        return end
    }

    func readKept() async { kept = await repository.kept() }

    public func forget(_ one: Kept) async {
        await repository.forget(one)
        await readKept()
    }

    /// The document has another change now, which would be lost.
    public func isBlocked(_ one: Kept) -> Bool {
        let document = inContent(one.document)
        return drafts.contains { $0.files.contains { $0.path == one.document || $0.path.hasPrefix("\(one.document)/") } }
            || editors.values.contains { $0.isDirty && ($0.part.collection ? "\($0.part.name)/\($0.id ?? "")" : $0.part.name) == document }
    }

    /// Makes a version that lost a draft again.
    @discardableResult
    public func bringBack(_ one: Kept) async -> Outcome {
        saveAll()
        await readDrafts()
        guard !isBlocked(one) else { return .failed(String(localized: "Publish or discard the open change first.")) }
        let end = await exclusively {
            let files = try await repository.files(of: one)
            let isThere = { (path: String) in FileManager.default.fileExists(atPath: self.folder.appending(path: path).path) }
            // The library can have the photo again.
            let mine = files.filter { !$0.key.hasPrefix(inProject("media/")) || $0.key == one.document || !isThere($0.key) }
            // A text that only the other version has.
            let folder = folder.appending(path: one.document)
            let others = ((try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []).filter { $0.hasSuffix(".mdoc") }
                .map { "\(one.document)/\($0)" }.filter { files[$0] == nil }
            try write(Dictionary(uniqueKeysWithValues: mine.map { (inContent($0.key), $0.value) }), remove: others.map(inContent))
            await repository.forget(one)
        }
        await readKept()
        return end
    }
}
