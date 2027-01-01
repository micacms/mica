import CLibgit2
import Foundation

/// My version of a document that lost against the one of somebody else. Its files are in a folder of their own in `.git`.
public struct Kept: Codable, Identifiable, Sendable {
    public let id: String
    /// The folder of the document in the project, or the path of a file.
    public let document: String
    public let name: Decisions.Name
    public let date: Date
    public static let days = 30
}

extension Site {
    private var shelf: URL { folder.appending(path: ".git/mica-kept") }
    private func place(_ id: String) -> URL { shelf.appending(path: id) }

    /// The newest first. One that is too old goes away.
    public func kept() -> [Kept] {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: shelf.path)) ?? []
        let all = names.compactMap { try? JSONDecoder().decode(Kept.self, from: Data(contentsOf: place($0).appending(path: "kept.json"))) }
        let limit = Date.now.addingTimeInterval(-Double(Kept.days) * 86400)
        for old in all where old.date < limit { forget(old.id) }
        return all.filter { $0.date >= limit }.sorted { $0.date > $1.date }
    }

    public func forget(_ id: String) { try? FileManager.default.removeItem(at: place(id)) }

    /// The files of a kept version, by their paths in the project, as Git has them.
    public func files(of kept: Kept) throws -> [String: Data] {
        let files = place(kept.id).appending(path: "files")
        return try FileManager.default.subpathsOfDirectory(atPath: files.path).reduce(into: [:]) { found, path in
            let file = files.appending(path: path)
            var isFolder: ObjCBool = false
            if FileManager.default.fileExists(atPath: file.path, isDirectory: &isFolder), !isFolder.boolValue { found[path] = try Data(contentsOf: file) }
        }
    }

    /// Copies my version of each document for which a person chose the other one, before it goes away. It returns the copies.
    func keep(_ decisions: Decisions) throws -> [String] {
        let upstream = try id(of: upstreamName())
        guard decisions.seen == Self.text(upstream) else { return [] }
        let mine = try lookup(join { _ in .mine }.tip)
        let theirs = try lookup(upstream)
        defer {
            git_commit_free(theirs)
            git_commit_free(mine)
        }
        var copies: [String] = []
        do {
            for (document, winner) in decisions.winners where winner == .theirs {
                let paths = file(document, in: mine) != nil ? [document] : names(in: document, of: mine).map { "\(document)/\($0)" }
                var files: [String: Data] = [:]
                for path in paths {
                    guard let data = try bytes(path, in: mine) else { continue }
                    files[path] = data
                    // The other version perhaps does not have its photos.
                    for media in mediaPaths(in: path, String(decoding: data, as: UTF8.self)) where file(media, in: theirs) == nil {
                        files[media] = try bytes(media, in: mine)
                    }
                }
                // Nothing to keep when I deleted it.
                guard files[document] != nil || files["\(document)/index.json"] != nil else { continue }
                let kept = Kept(id: UUID().uuidString, document: document, name: decisions.names[document] ?? .init(title: document, label: ""), date: .now)
                copies.append(kept.id)
                for (path, data) in files {
                    let file = place(kept.id).appending(path: "files/\(path)")
                    try FileManager.default.createDirectory(at: file.deletingLastPathComponent(), withIntermediateDirectories: true)
                    try data.write(to: file)
                }
                // Last: a copy without it is not complete.
                try JSONEncoder().encode(kept).write(to: place(kept.id).appending(path: "kept.json"))
            }
        } catch {
            copies.forEach(forget)
            throw error
        }
        return copies
    }

    /// The pointers of Git LFS in the kept versions: this device needs their files.
    func keptPointers() -> [Pointer] {
        kept().flatMap { (try? files(of: $0))?.values.compactMap { $0.count <= Pointer.longest ? Pointer(String(decoding: $0, as: UTF8.self)) : nil } ?? [] }
    }

    /// Makes the commits that the host does not have drafts again. No file changes.
    public func takeBack() throws {
        guard let oldest = try ownCommits().last else { return }
        let commit = try lookup(oldest)
        defer { git_commit_free(commit) }
        let base = try lookup(git_commit_parent_id(commit, 0).pointee)
        defer { git_commit_free(base) }
        try check(git_reset(repo, base, GIT_RESET_MIXED, nil))
    }
}
