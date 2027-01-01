import CLibgit2
import Foundation

/// What this device has and the host does not have, and the way to the host.
extension Site {
    // Somebody can take commits back on the host, or change them. The branch of this device still has them, but they are not
    // its own: the app must neither count them as waiting nor send them again. So it keeps the last state that both sides had.
    private static let common = "refs/mica/common"

    /// Before a fetch, because only then it is sure what the host had.
    func markCommonState() throws {
        var local = try head()
        var upstream = try id(of: upstreamName())
        var found = git_oid()
        if var old = try commonState() {
            // The host has another history now. `catchUp` ends that.
            guard try has(upstream, &old) else { return }
        }
        let code = git_merge_base(&found, repo, &local, &upstream)
        // A clone from before this mark, and a host that changed its history since: the newest state of the clone has no parent.
        if code == GIT_ENOTFOUND.rawValue { found = try commits(from: local, without: []).last ?? local } else { try check(code) }
        try mark(found)
    }

    func mark(_ state: git_oid) throws {
        var state = state
        var ref: OpaquePointer?
        try check(git_reference_create(&ref, repo, Self.common, &state, 1, "the last common state"))
        git_reference_free(ref)
    }

    func commonState() throws -> git_oid? {
        var id = git_oid()
        let code = git_reference_name_to_id(&id, repo, Self.common)
        if code == GIT_ENOTFOUND.rawValue { return nil }
        try check(code)
        return id
    }

    /// `commit` is `old`, or comes after it.
    private func has(_ commit: git_oid, _ old: inout git_oid) throws -> Bool {
        var commit = commit
        if git_oid_equal(&commit, &old) == 1 { return true }
        let answer = git_graph_descendant_of(repo, &commit, &old)
        try check(answer)
        return answer == 1
    }

    /// The newest commit of the host that this device knows.
    public func hostCommit() throws -> String { try Self.text(id(of: upstreamName())) }

    /// Whether the state `built` has the commit `mine`. Nil: this device does not know `built`.
    public func has(_ mine: String, in built: String) throws -> Bool? {
        var old = git_oid()
        var new = git_oid()
        try check(git_oid_fromstr(&old, mine))
        try check(git_oid_fromstr(&new, built))
        // The newest state counts too: somebody can have written the history again, without the commit.
        if try hostCommit() == built { return true }
        guard let commit = try? lookup(new) else { return nil }
        git_commit_free(commit)
        return try has(new, &old)
    }

    /// The commits of this device that the host never had, the newest first.
    func ownCommits() throws -> [git_oid] { try commits(from: head(), without: [id(of: upstreamName())] + [commonState()].compactMap { $0 }) }

    func commits(from start: git_oid, without hidden: [git_oid] = [], order: git_sort_t = GIT_SORT_TOPOLOGICAL, limit: Int = .max) throws -> [git_oid] {
        var walk: OpaquePointer?
        try check(git_revwalk_new(&walk, repo))
        defer { git_revwalk_free(walk) }
        git_revwalk_sorting(walk, order.rawValue)
        var start = start
        var next = git_oid()
        var found: [git_oid] = []
        try check(git_revwalk_push(walk, &start))
        for one in hidden {
            var one = one
            try check(git_revwalk_hide(walk, &one))
        }
        while found.count < limit, git_revwalk_next(&next, walk) == 0 { found.append(next) }
        return found
    }

    /// The branch, such as `main`, and the commit that this device has.
    public func position() throws -> (branch: String, commit: String) {
        (try branchName().replacingOccurrences(of: "refs/heads/", with: ""), try Self.text(head()))
    }

    /// The newest commits of the host's branch. A lean clone knows them from the day of the clone.
    public func published(_ limit: Int) throws -> [Publication] {
        try commits(from: id(of: upstreamName()), order: git_sort_t(GIT_SORT_TOPOLOGICAL.rawValue | GIT_SORT_TIME.rawValue), limit: limit).map(publication)
    }

    /// The newest change of the content in `folder` that the host has. Code and the model do not count: a person knows the website by its content.
    /// Nil when this device does not know it: a lean clone starts with one state.
    public func lastChange(in folder: String) throws -> Publication? {
        var id = try id(of: upstreamName())
        for _ in 0..<500 {
            let commit = try lookup(id)
            defer { git_commit_free(commit) }
            var parent: OpaquePointer?
            guard git_commit_parent(&parent, commit, 0) == 0 else { return nil }
            defer { git_commit_free(parent) }
            if try documents(of: commit, in: folder) != documents(of: parent!, in: folder) { return try publication(id) }
            id = git_commit_id(parent).pointee
        }
        return nil
    }

    /// The files and folders directly in `folder`, each with the ID of what is in it.
    private func documents(of commit: OpaquePointer, in folder: String) throws -> [String: String] {
        var tree: OpaquePointer?
        try check(git_commit_tree(&tree, commit))
        defer { git_tree_free(tree) }
        if !folder.isEmpty {
            var entry: OpaquePointer?
            let code = git_tree_entry_bypath(&entry, tree, folder)
            if code == GIT_ENOTFOUND.rawValue { return [:] }
            try check(code)
            defer { git_tree_entry_free(entry) }
            guard git_tree_entry_type(entry) == GIT_OBJECT_TREE else { return [:] }
            var inner: OpaquePointer?
            try check(git_tree_lookup(&inner, repo, git_tree_entry_id(entry)))
            git_tree_free(tree)
            tree = inner
        }
        var found: [String: String] = [:]
        for index in 0..<git_tree_entrycount(tree) {
            guard let entry = git_tree_entry_byindex(tree, index), let name = git_tree_entry_name(entry).map({ String(cString: $0) }), name != ".mica"
            else { continue }
            found[name] = Self.text(git_tree_entry_id(entry).pointee)
        }
        return found
    }

    /// The commits that the host does not have yet, the newest first.
    public func unsent(_ limit: Int) throws -> [Publication] { try ownCommits().prefix(limit).map(publication) }

    /// The files in these commits.
    public func unsentChanges() throws -> [FileChange] {
        guard try waiting() > 0 else { return [] }
        return try differences(from: id(of: upstreamName()), to: head()).map {
            FileChange(path: $0.path, isNew: $0.status == GIT_DELTA_ADDED, isRemoved: $0.status == GIT_DELTA_DELETED)
        }
    }

    /// Whether the last fetch brought another state than the one of this device.
    public func hasNews() throws -> Bool {
        let upstream = try id(of: upstreamName())
        if try !commits(from: upstream, without: [head()]).isEmpty { return true }
        guard var common = try commonState() else { return false }
        return try !has(upstream, &common)
    }

    /// The files that others changed on the host since this device had its state.
    public func news() throws -> [String] { try differences(from: commonState() ?? head(), to: id(of: upstreamName())).map(\.path) }

    /// When this device last got the state of the host.
    public var lastFetch: Date? {
        let file = folder.appending(path: ".git/FETCH_HEAD").path
        return (try? FileManager.default.attributesOfItem(atPath: file))?[.modificationDate] as? Date
    }

    /// Records the given files. It works without a network.
    public func commit(_ paths: [String], message: String, author: (name: String, email: String)) throws {
        var index: OpaquePointer?
        try check(git_repository_index(&index, repo))
        defer { git_index_free(index) }
        for path in paths {
            let exists = FileManager.default.fileExists(atPath: folder.appending(path: path).path)
            try check(exists ? git_index_add_bypath(index, path) : git_index_remove_bypath(index, path))
        }
        try check(git_index_write(index))
        var tree = git_oid()
        try check(git_index_write_tree(&tree, index))
        var sign: UnsafeMutablePointer<git_signature>?
        try check(git_signature_now(&sign, author.name, author.email))
        defer { git_signature_free(sign) }
        _ = try write(tree: tree, parent: head(), author: sign!, message: message, updating: "HEAD")
    }

    /// The files that differ from the last commit: the drafts. With `paths`, it looks at these files only, which is much faster.
    public func changes(among paths: [String]? = nil) throws -> [FileChange] {
        var options = git_status_options()
        git_status_options_init(&options, UInt32(GIT_STATUS_OPTIONS_VERSION))
        options.flags = GIT_STATUS_OPT_INCLUDE_UNTRACKED.rawValue | GIT_STATUS_OPT_RECURSE_UNTRACKED_DIRS.rawValue | GIT_STATUS_OPT_UPDATE_INDEX.rawValue
        if paths?.isEmpty == true { return [] }
        if paths != nil { options.flags |= GIT_STATUS_OPT_DISABLE_PATHSPEC_MATCH.rawValue }
        var list: OpaquePointer?
        try withStrings(paths ?? []) { strings in
            options.pathspec = strings.pointee
            if git_status_list_new(&list, repo, &options) == 0 { return }
            // The index cannot be written at this moment. That only makes the next look slower.
            options.flags &= ~GIT_STATUS_OPT_UPDATE_INDEX.rawValue
            try check(git_status_list_new(&list, repo, &options))
        }
        defer { git_status_list_free(list) }
        return (0..<git_status_list_entrycount(list)).compactMap { index in
            guard let entry = git_status_byindex(list, index)?.pointee, let delta = entry.index_to_workdir ?? entry.head_to_index else { return nil }
            return FileChange(
                path: String(cString: delta.pointee.new_file.path), isNew: entry.status.rawValue & GIT_STATUS_WT_NEW.rawValue != 0,
                isRemoved: entry.status.rawValue & GIT_STATUS_WT_DELETED.rawValue != 0)
        }
    }

    /// A text file as the last commit has it; nil when it is not there.
    public func committed(_ path: String) throws -> String? { try text(path, at: "HEAD") }

    /// The same as the host had it at the last fetch.
    public func onHost(_ path: String) throws -> String? { try text(path, at: upstreamName()) }

    func text(_ path: String, at commit: String) throws -> String? {
        var object: OpaquePointer?
        let code = git_revparse_single(&object, repo, "\(commit):\(path)")
        if code == GIT_ENOTFOUND.rawValue { return nil }
        try check(code)
        defer { git_object_free(object) }
        guard git_object_type(object) == GIT_OBJECT_BLOB, let bytes = git_blob_rawcontent(object) else { return nil }
        return String(decoding: UnsafeRawBufferPointer(start: bytes, count: Int(git_blob_rawsize(object))), as: UTF8.self)
    }

    /// The text files in a folder, by their names, as the last commit has them.
    public func committedTexts(in folder: String) throws -> [String: String] {
        var object: OpaquePointer?
        let code = git_revparse_single(&object, repo, "HEAD:\(folder)")
        if code == GIT_ENOTFOUND.rawValue { return [:] }
        try check(code)
        defer { git_object_free(object) }
        guard git_object_type(object) == GIT_OBJECT_TREE else { return [:] }
        var found: [String: String] = [:]
        for index in 0..<git_tree_entrycount(object) {
            guard let entry = git_tree_entry_byindex(object, index), git_tree_entry_type(entry) == GIT_OBJECT_BLOB,
                let name = git_tree_entry_name(entry).map({ String(cString: $0) })
            else { continue }
            found[name] = try committed("\(folder)/\(name)")
        }
        return found
    }

    /// Puts the files back to the last commit. A new file goes away.
    public func discard(_ changes: [FileChange]) throws {
        for change in changes where change.isNew { try FileManager.default.removeItem(at: folder.appending(path: change.path)) }
        let paths = changes.filter { !$0.isNew }.map(\.path)
        guard !paths.isEmpty else { return }
        var options = git_checkout_options()
        git_checkout_options_init(&options, UInt32(GIT_CHECKOUT_OPTIONS_VERSION))
        options.checkout_strategy = GIT_CHECKOUT_FORCE.rawValue | GIT_CHECKOUT_DISABLE_PATHSPEC_MATCH.rawValue
        try withStrings(paths) { list in
            options.paths = list.pointee
            try check(git_checkout_head(repo, &options))
        }
    }

    /// Sends the waiting commits, on top of what others published since.
    /// The same change by two people stops with `conflict`, until `decisions` has an answer for each document.
    /// The files for Git LFS go first: a commit on the host never points to a file that is not there.
    /// `check` gets the files that go out, and can stop them: what two people changed does not always fit together.
    /// `report` hears how far it is.
    public func publish(
        _ decisions: Decisions? = nil, isolation: isolated (any Actor)? = #isolation, report: (@Sendable (Step) -> Void)? = nil,
        check: (@Sendable ([FileChange]) async throws -> Void)? = nil
    ) async throws {
        try fetch(report: report)
        let copies = try decisions.map(keep) ?? []
        do { try catchUp(decisions) } catch {
            copies.forEach(forget)
            throw error
        }
        guard try waiting() > 0 else { return }
        report?(.checking)
        let changes = try unsentChanges()
        try await check?(changes)
        // Git compresses the texts, so this is a little more than what goes out.
        let texts = changes.reduce(0) { $0 + (size(of: $1.path) ?? 0) }
        let pointers = try newPointers()
        let files = pointers.reduce(0) { $0 + $1.size }
        report?(.sending(bytes: 0, of: texts + files))
        try await largeFiles.send(pointers) { report?(.sending(bytes: $0, of: texts + files)) }
        try push(texts) {
            if case .sending(let bytes, _) = $0 { report?(.sending(bytes: files + bytes, of: texts + files)) } else { report?($0) }
        }
    }

    private func size(of path: String) -> Int? {
        try? FileManager.default.attributesOfItem(atPath: folder.appending(path: path).path)[.size] as? Int
    }

    private func push(_ load: Int, report: @escaping (Step) -> Void) throws {
        var origin: OpaquePointer?
        try check(git_remote_lookup(&origin, repo, "origin"))
        defer { git_remote_free(origin) }
        var options = git_push_options()
        git_push_options_init(&options, UInt32(GIT_PUSH_OPTIONS_VERSION))
        let branch = try branchName()
        let connection = Connection(remote, load: max(load, 1)) {
            report($0)
            return true
        }
        try connection.run { callbacks in
            options.callbacks = callbacks
            return withStrings(["\(branch):\(branch)"]) { git_remote_push(origin, $0, &options) }
        }
    }

    /// `.gitignore` leaves this new file out, so it would never reach the website.
    public func isIgnored(_ path: String) throws -> Bool {
        var ignored: Int32 = 0
        try check(git_ignore_path_is_ignored(&ignored, repo, path))
        return ignored != 0
    }
}
