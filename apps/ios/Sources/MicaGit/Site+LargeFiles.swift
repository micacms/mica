import CLibgit2
import Foundation

/// The files that Git LFS keeps.
extension Site {
    /// What the project folder gets for a new file: the file, or its pointer when `.gitattributes` gives this path to Git LFS.
    public func content(of data: Data, at path: String) throws -> Data {
        var filter: UnsafePointer<CChar>?
        try check(git_attr_get(&filter, repo, UInt32(GIT_ATTR_CHECK_FILE_THEN_INDEX), path, "filter"))
        guard let filter, String(cString: filter) == "lfs" else { return data }
        return try Data(largeFiles.keep(data).text.utf8)
    }

    /// The pointers in the commits that the host does not have yet, also those that a later commit replaced.
    func newPointers() throws -> [Pointer] {
        var found: Set<Pointer> = []
        for one in try ownCommits() {
            let commit = try lookup(one)
            defer { git_commit_free(commit) }
            for delta in try differences(from: git_commit_parent_id(commit, 0).pointee, to: one) where delta.status != GIT_DELTA_DELETED {
                var id = delta.id
                var blob: OpaquePointer?
                guard git_blob_lookup(&blob, repo, &id) == 0 else { continue }
                defer { git_blob_free(blob) }
                let size = Int(git_blob_rawsize(blob))
                guard size <= Pointer.longest, let bytes = git_blob_rawcontent(blob) else { continue }
                if let pointer = Pointer(String(decoding: UnsafeRawBufferPointer(start: bytes, count: size), as: UTF8.self)) { found.insert(pointer) }
            }
        }
        return Array(found)
    }

    /// The files that differ between two commits.
    func differences(from old: git_oid, to new: git_oid) throws -> [Difference] {
        let (before, after) = try (lookup(old), lookup(new))
        var from: OpaquePointer?
        var to: OpaquePointer?
        var diff: OpaquePointer?
        defer {
            git_diff_free(diff)
            git_tree_free(to)
            git_tree_free(from)
            git_commit_free(after)
            git_commit_free(before)
        }
        try check(git_commit_tree(&from, before))
        try check(git_commit_tree(&to, after))
        try check(git_diff_tree_to_tree(&diff, repo, from, to, nil))
        return (0..<git_diff_num_deltas(diff)).compactMap { git_diff_get_delta(diff, $0)?.pointee }.map {
            Difference(path: String(cString: $0.new_file.path), id: $0.new_file.id, status: $0.status)
        }
    }

    struct Difference { let path: String, id: git_oid, status: git_delta_t }

    /// Deletes the files of Git LFS that neither the project folder, a waiting commit nor a kept version needs. The host has them, or nobody wants them.
    public func cleanLargeFiles() throws {
        guard FileManager.default.fileExists(atPath: folder.appending(path: ".git/lfs").path) else { return }
        var needed = Set((try newPointers() + keptPointers()).map(\.id))
        for case let file as URL in FileManager.default.enumerator(at: folder, includingPropertiesForKeys: nil, options: .skipsHiddenFiles) ?? .init() {
            if let pointer = Pointer(at: file) { needed.insert(pointer.id) }
        }
        largeFiles.clean(except: needed)
    }
}
