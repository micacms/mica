import CLibgit2
import Foundation

/// The commits, trees and files of the clone, for the other parts of `Site`.
extension Site {
    func head() throws -> git_oid { try id(of: "HEAD") }

    func id(of name: String) throws -> git_oid {
        var id = git_oid()
        try check(git_reference_name_to_id(&id, repo, name))
        return id
    }

    static func text(_ id: git_oid) -> String {
        var id = id
        return String(cString: git_oid_tostr_s(&id))
    }

    func log(from start: git_oid, limit: Int) throws -> [Publication] {
        var walk: OpaquePointer?
        try check(git_revwalk_new(&walk, repo))
        defer { git_revwalk_free(walk) }
        git_revwalk_sorting(walk, GIT_SORT_TOPOLOGICAL.rawValue | GIT_SORT_TIME.rawValue)
        var start = start
        var next = git_oid()
        var found: [Publication] = []
        try check(git_revwalk_push(walk, &start))
        while found.count < limit, git_revwalk_next(&next, walk) == 0 { found.append(try publication(next)) }
        return found
    }

    func publication(_ id: git_oid) throws -> Publication {
        let commit = try lookup(id)
        defer { git_commit_free(commit) }
        let author = git_commit_author(commit).pointee
        return Publication(
            id: Self.text(id), title: git_commit_summary(commit).map { String(cString: $0) } ?? "",
            author: String(cString: author.name), date: Date(timeIntervalSince1970: TimeInterval(author.when.time)))
    }

    func branchName() throws -> String {
        var ref: OpaquePointer?
        try check(git_repository_head(&ref, repo))
        defer { git_reference_free(ref) }
        return String(cString: git_reference_name(ref))
    }

    func upstreamName() throws -> String {
        try branchName().replacingOccurrences(of: "refs/heads/", with: "refs/remotes/origin/")
    }

    func lookup(_ id: git_oid) throws -> OpaquePointer {
        var id = id
        var commit: OpaquePointer?
        try check(git_commit_lookup(&commit, repo, &id))
        return commit!
    }

    func write(
        tree: git_oid, parent: git_oid, author: UnsafePointer<git_signature>,
        message: String, updating ref: String?
    ) throws -> git_oid {
        var treeId = tree
        var treeObject: OpaquePointer?
        var created = git_oid()
        try check(git_tree_lookup(&treeObject, repo, &treeId))
        defer { git_tree_free(treeObject) }
        let parentCommit = try lookup(parent)
        defer { git_commit_free(parentCommit) }
        var parents: [OpaquePointer?] = [parentCommit]
        try check(git_commit_create(&created, repo, ref, author, author, "UTF-8", message, treeObject, 1, &parents))
        return created
    }

    struct Conflict {
        let path: String
        let mine: git_index_entry?, theirs: git_index_entry?
    }

    /// "Ours" of a cherry-pick is the host's branch, and "theirs" is the local commit.
    func conflicts(in index: OpaquePointer?) -> [Conflict] {
        var iterator: OpaquePointer?
        guard git_index_conflict_iterator_new(&iterator, index) == 0 else { return [] }
        defer { git_index_conflict_iterator_free(iterator) }
        var found: [Conflict] = []
        var base: UnsafePointer<git_index_entry>?
        var host = base
        var local = base
        while git_index_conflict_next(&base, &host, &local, iterator) == 0 {
            guard let entry = host ?? local ?? base else { continue }
            found.append(Conflict(path: String(cString: entry.pointee.path), mine: local?.pointee, theirs: host?.pointee))
        }
        return found
    }

    /// Takes each file in conflict from one side as a whole, so that it is always a file that somebody wrote.
    /// When one side removed a document, all its files come from the winner: a document is a folder with an `index.json`.
    func settle(_ index: OpaquePointer?, mine: OpaquePointer, theirs: OpaquePointer, _ winner: (String) -> Winner) throws {
        var documents: [String: OpaquePointer] = [:]
        for conflict in conflicts(in: index) {
            let winner = winner(conflict.path)
            let (won, lost) = winner == .mine ? (mine, theirs) : (theirs, mine)
            let document = (conflict.path as NSString).deletingLastPathComponent
            if conflict.mine == nil || conflict.theirs == nil, file("\(document)/index.json", in: won) != nil || file("\(document)/index.json", in: lost) != nil
            {
                documents[document] = won
            }
            let entry = winner == .mine ? conflict.mine : conflict.theirs
            try conflict.path.withCString { path in
                try check(git_index_conflict_remove(index, path))
                guard var entry else { return }
                entry.path = path
                entry.flags &= ~UInt16(GIT_INDEX_ENTRY_STAGEMASK)
                try check(git_index_add(index, &entry))
            }
            try restoreMedia(of: conflict.path, from: won, to: index)
        }
        for (document, won) in documents {
            try check(git_index_remove_directory(index, document, 0))
            for name in names(in: document, of: won) { try restore("\(document)/\(name)", from: won, to: index) }
        }
    }

    /// Puts a file of a document back, with its files of the media library.
    func restore(_ path: String, from commit: OpaquePointer, to index: OpaquePointer?) throws {
        guard let id = file(path, in: commit), git_index_get_bypath(index, path, 0) == nil else { return }
        try path.withCString {
            var entry = git_index_entry()
            entry.path = $0
            entry.id = id
            entry.mode = GIT_FILEMODE_BLOB.rawValue
            try check(git_index_add(index, &entry))
        }
        try restoreMedia(of: path, from: commit, to: index)
    }

    /// Puts back the files of the media library that a document uses and the other side removed.
    func restoreMedia(of path: String, from commit: OpaquePointer, to index: OpaquePointer?) throws {
        guard let text = try blob(path, in: commit) else { return }
        for media in mediaPaths(in: path, text) { try restore(media, from: commit, to: index) }
    }

    /// Where the files of the media library that a document names can be. The library is in one of the folders above the document.
    func mediaPaths(in path: String, _ text: String) -> [String] {
        guard path.hasSuffix(".json") || path.hasSuffix(".mdoc") else { return [] }
        let folders = path.split(separator: "/").dropLast().map(String.init)
        return text.matches(of: #/\/(media\/[^"\s)]+)/#).flatMap { match in
            let name = String(match.1)
            return folders.indices.map { (folders.prefix($0) + [name.removingPercentEncoding ?? name]).joined(separator: "/") }
        }
    }

    /// A text file as a commit has it.
    func blob(_ path: String, in commit: OpaquePointer) throws -> String? { try bytes(path, in: commit).map { String(decoding: $0, as: UTF8.self) } }

    func bytes(_ path: String, in commit: OpaquePointer) throws -> Data? {
        guard var id = file(path, in: commit) else { return nil }
        var blob: OpaquePointer?
        try check(git_blob_lookup(&blob, repo, &id))
        defer { git_blob_free(blob) }
        return Data(UnsafeRawBufferPointer(start: git_blob_rawcontent(blob), count: Int(git_blob_rawsize(blob))))
    }

    func file(_ path: String, in commit: OpaquePointer) -> git_oid? {
        var object: OpaquePointer?
        guard git_object_lookup_bypath(&object, commit, path, GIT_OBJECT_BLOB) == 0 else { return nil }
        defer { git_object_free(object) }
        return git_object_id(object).pointee
    }

    func names(in folder: String, of commit: OpaquePointer) -> [String] {
        var tree: OpaquePointer?
        guard git_object_lookup_bypath(&tree, commit, folder, GIT_OBJECT_TREE) == 0 else { return [] }
        defer { git_object_free(tree) }
        return (0..<git_tree_entrycount(tree)).map { String(cString: git_tree_entry_name(git_tree_entry_byindex(tree, $0))) }
    }
}
