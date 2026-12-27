import CLibgit2
import Foundation

public enum SiteError: Error, Equatable {
    /// Somebody else changed the same part of these files. The local change is kept.
    case conflict([String])
    /// The host shows a key that is not the expected one.
    case unknownHost
    /// The host does not accept the key, or it refuses the change. The change waits on the device.
    case refused(String)
    /// The key can read, but not write.
    case readOnly(String)
    /// A rule of the project refuses the change, such as one that permits only pull requests.
    case rule(String)
    case offline(String)
    case git(code: Int32, message: String)

    /// What the host or the system says.
    public var detail: String {
        switch self {
        case .conflict(let paths): paths.joined(separator: ", ")
        case .unknownHost: "The host shows a key that is not the expected one."
        case .refused(let text), .readOnly(let text), .rule(let text), .offline(let text): text
        case .git(let code, let message): "\(message) (\(code))"
        }
    }

    /// The answer of a host that is there, but does not do it: GitLab puts lines around it.
    static func answer(_ text: String) -> SiteError {
        let line = text.split(separator: "\n").first { $0.contains("ERROR: ") }?.split(separator: "ERROR: ").last.map(String.init) ?? text
        let words = line.trimmingCharacters(in: .whitespacesAndNewlines)
        let small = words.lowercased()
        func has(_ some: [String]) -> Bool { some.contains { small.contains($0) } }
        // A host with a trouble of its own is as good as no network: the change goes later.
        if has(["internal", "unavailable", "timeout", "timed out", "try again", "maintenance"]) { return .offline(words) }
        return has(["read only", "write access", "denied to deploy key"]) ? .readOnly(words) : .refused(words)
    }
}

/// Whose version of a file wins when two people changed the same part of it.
public enum Winner: Sendable { case mine, theirs }

/// What a person decided for each document in conflict, by its folder, or by the path of a single file.
public struct Decisions: Sendable {
    /// The state of the host that the person saw. For another one the answers do not count: the other version can be a new one.
    let seen: String
    let winners: [String: Winner]
    public init(seen: String, winners: [String: Winner]) { (self.seen, self.winners) = (seen, winners) }
    func winner(of path: String) -> Winner? { winners.first { path == $0.key || path.hasPrefix("\($0.key)/") }?.value }
}

/// A document in conflict, as each of the two answers would leave it.
public struct Versions: Sendable {
    public struct Side: Sendable {
        /// The texts of the document by their paths.
        public let texts: [String: String]
        public let isThere: Bool
    }
    public let mine: Side, theirs: Side
    /// The newest publication of somebody else that changed it.
    public let other: Publication?
}

/// A file that is not published yet.
public struct FileChange: Equatable, Sendable {
    public let path: String
    public let isNew: Bool
    public let isRemoved: Bool
}

/// A commit, as the history of the website shows it.
public struct Publication: Identifiable, Equatable, Sendable {
    public let id: String, title: String, author: String
    public let date: Date
}

/// Where the website's repository is, and how the device opens it.
public struct Remote: Sendable {
    let url: String
    /// SHA-256 fingerprints of the host's SSH keys, as `ssh-keygen -l` prints them.
    let hostFingerprints: Set<String>
    let key: DeployKey

    public init(url: String, hostFingerprints: Set<String>, key: DeployKey) {
        self.url = url
        self.hostFingerprints = hostFingerprints
        self.key = key
    }

    /// For a website that is on this device only: it has its host in its own folder.
    public static let device = Remote(url: "", hostFingerprints: [], key: DeployKey())
    var isDevice: Bool { url.isEmpty }

    public var publicLine: String { key.publicLine }

    func trusts(_ hash: Data) -> Bool { hostFingerprints.contains(hash.base64EncodedString().trimmingCharacters(in: ["="])) }
}

/// A lean clone of a website: the newest state of one branch.
public final class Site {
    public let folder: URL
    public let largeFiles: LargeFiles
    private let remote: Remote
    private let repo: OpaquePointer

    private init(repo: OpaquePointer, folder: URL, remote: Remote) {
        self.repo = repo
        self.folder = folder
        self.remote = remote
        largeFiles = LargeFiles(folder: folder, remote: remote)
    }

    deinit { git_repository_free(repo) }

    /// How long a host can be silent before the app says that there is no network, in seconds. A host with much to check needs some time.
    nonisolated(unsafe) public static var patience: (connect: Double, answer: Double) = (15, 60)

    private static func start() {
        git_libgit2_init()
        _ = mica_set_timeouts(Int32(patience.connect * 1000), Int32(patience.answer * 1000))
    }

    /// Asks the host whether this key can write. It changes nothing there.
    public static func checkWriting(_ remote: Remote) throws {
        start()
        var host: OpaquePointer?
        try check(git_remote_create_detached(&host, remote.url))
        defer { git_remote_free(host) }
        try Connection(remote).run { callbacks in
            var callbacks = callbacks
            return git_remote_connect(host, GIT_DIRECTION_PUSH, &callbacks, nil, nil)
        }
        git_remote_disconnect(host)
    }

    public static func clone(_ remote: Remote, to folder: URL) throws -> Site {
        start()
        var options = git_clone_options()
        git_clone_options_init(&options, UInt32(GIT_CLONE_OPTIONS_VERSION))
        options.fetch_opts.depth = 1
        var repo: OpaquePointer?
        try Connection(remote).run { callbacks in
            options.fetch_opts.callbacks = callbacks
            return git_clone(&repo, remote.url, folder.path, &options)
        }
        return Site(repo: repo!, folder: folder, remote: remote)
    }

    public static func open(_ folder: URL, remote: Remote) throws -> Site {
        start()
        removeOldLocks(in: folder.appending(path: ".git"))
        var repo: OpaquePointer?
        try check(git_repository_open(&repo, folder.path))
        // The folder of an app can move with each update.
        if remote.isDevice { try check(git_remote_set_url(repo, "origin", host(in: folder))) }
        let site = Site(repo: repo!, folder: folder, remote: remote)
        try site.markCommonState()
        return site
    }

    /// iOS can stop the app while it writes the index or a branch. Nobody takes these locks away, and no write needs a minute.
    private static func removeOldLocks(in folder: URL) {
        let manager = FileManager.default
        let names =
            ((try? manager.contentsOfDirectory(atPath: folder.path)) ?? [])
            + ((try? manager.subpathsOfDirectory(atPath: folder.appending(path: "refs").path)) ?? []).map { "refs/\($0)" }
        for lock in names.filter({ $0.hasSuffix(".lock") }).map({ folder.appending(path: $0).path }) {
            guard let date = (try? manager.attributesOfItem(atPath: lock))?[.modificationDate] as? Date, date.timeIntervalSinceNow < -60 else { continue }
            try? manager.removeItem(atPath: lock)
        }
    }

    private static func host(in folder: URL) -> String { folder.appending(path: ".git/host.git").path }

    /// Makes a website that stays on this device, with a copy of `content`. It has a host as each other website, so that all steps are the same.
    public static func create(from content: URL, to folder: URL, adding others: [String: URL] = [:]) throws {
        start()
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try FileManager.default.copyItem(at: content, to: folder.appending(path: "content"))
        for (path, file) in others {
            let place = folder.appending(path: path)
            try FileManager.default.createDirectory(at: place.deletingLastPathComponent(), withIntermediateDirectories: true)
            try Data(contentsOf: file).write(to: place)
        }
        var options = git_repository_init_options()
        var repo: OpaquePointer?
        var host: OpaquePointer?
        git_repository_init_options_init(&options, UInt32(GIT_REPOSITORY_INIT_OPTIONS_VERSION))
        options.flags = GIT_REPOSITORY_INIT_MKDIR.rawValue
        try "main".withCString { name in
            options.initial_head = name
            try check(git_repository_init_ext(&repo, folder.path, &options))
        }
        defer { git_repository_free(repo) }
        try check(git_repository_init(&host, self.host(in: folder), 1))
        git_repository_free(host)

        var index: OpaquePointer?
        var treeId = git_oid()
        var tree: OpaquePointer?
        var commit = git_oid()
        var sign: UnsafeMutablePointer<git_signature>?
        var origin: OpaquePointer?
        try check(git_repository_index(&index, repo))
        defer { git_index_free(index) }
        try withStrings(["*"]) { try check(git_index_add_all(index, $0, 0, nil, nil)) }
        try check(git_index_write(index))
        try check(git_index_write_tree(&treeId, index))
        try check(git_tree_lookup(&tree, repo, &treeId))
        defer { git_tree_free(tree) }
        try check(git_signature_now(&sign, "Mica", "mica@example.invalid"))
        defer { git_signature_free(sign) }
        try check(git_commit_create(&commit, repo, "HEAD", sign, sign, "UTF-8", "First version", tree, 0, nil))
        try check(git_remote_create(&origin, repo, "origin", self.host(in: folder)))
        defer { git_remote_free(origin) }
        try withStrings(["refs/heads/main:refs/heads/main"]) { try check(git_remote_push(origin, $0, nil)) }
        try check(git_remote_fetch(origin, nil, nil, nil))
    }

    public var isShallow: Bool { git_repository_is_shallow(repo) == 1 }

    /// Commits of this device that the host never had.
    public func waiting() throws -> Int { try ownCommits().count }

    // MARK: The state that this device and the host had in common

    // Somebody can take commits back on the host, or change them. The branch of this device still has them, but they are not
    // its own: the app must neither count them as waiting nor send them again. So it keeps the last state that both sides had.
    private static let common = "refs/mica/common"

    /// Before a fetch, because only then it is sure what the host had.
    private func markCommonState() throws {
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

    private func mark(_ state: git_oid) throws {
        var state = state
        var ref: OpaquePointer?
        try check(git_reference_create(&ref, repo, Self.common, &state, 1, "the last common state"))
        git_reference_free(ref)
    }

    private func commonState() throws -> git_oid? {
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

    /// The commits of this device that the host never had, the newest first.
    private func ownCommits() throws -> [git_oid] { try commits(from: head(), without: [id(of: upstreamName())] + [commonState()].compactMap { $0 }) }

    private func commits(from start: git_oid, without hidden: [git_oid]) throws -> [git_oid] {
        var walk: OpaquePointer?
        try check(git_revwalk_new(&walk, repo))
        defer { git_revwalk_free(walk) }
        git_revwalk_sorting(walk, GIT_SORT_TOPOLOGICAL.rawValue)
        var start = start
        var next = git_oid()
        var found: [git_oid] = []
        try check(git_revwalk_push(walk, &start))
        for one in hidden {
            var one = one
            try check(git_revwalk_hide(walk, &one))
        }
        while git_revwalk_next(&next, walk) == 0 { found.append(next) }
        return found
    }

    /// The branch, such as `main`, and the commit that this device has.
    public func position() throws -> (branch: String, commit: String) {
        (try branchName().replacingOccurrences(of: "refs/heads/", with: ""), try Self.text(head()))
    }

    /// The newest commits of the host's branch. A lean clone knows them from the day of the clone.
    public func published(_ limit: Int) throws -> [Publication] { try log(from: id(of: upstreamName()), limit: limit) }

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

    private func text(_ path: String, at commit: String) throws -> String? {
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
    public func publish(
        _ decisions: Decisions? = nil, isolation: isolated (any Actor)? = #isolation, check: (@Sendable ([FileChange]) async throws -> Void)? = nil
    ) async throws {
        try fetch()
        try catchUp(decisions)
        guard try waiting() > 0 else { return }
        try await check?(unsentChanges())
        try await largeFiles.send(newPointers())
        try push()
    }

    private func push() throws {
        var origin: OpaquePointer?
        try check(git_remote_lookup(&origin, repo, "origin"))
        defer { git_remote_free(origin) }
        var options = git_push_options()
        git_push_options_init(&options, UInt32(GIT_PUSH_OPTIONS_VERSION))
        let branch = try branchName()
        try Connection(remote).run { callbacks in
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

    // MARK: Git LFS

    /// What the project folder gets for a new file: the file, or its pointer when `.gitattributes` gives this path to Git LFS.
    public func content(of data: Data, at path: String) throws -> Data {
        var filter: UnsafePointer<CChar>?
        try check(git_attr_get(&filter, repo, UInt32(GIT_ATTR_CHECK_FILE_THEN_INDEX), path, "filter"))
        guard let filter, String(cString: filter) == "lfs" else { return data }
        return try Data(largeFiles.keep(data).text.utf8)
    }

    /// The pointers in the commits that the host does not have yet, also those that a later commit replaced.
    private func newPointers() throws -> [Pointer] {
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
    private func differences(from old: git_oid, to new: git_oid) throws -> [Difference] {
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

    private struct Difference { let path: String, id: git_oid, status: git_delta_t }

    /// Deletes the files of Git LFS that neither the project folder nor a waiting commit needs. The host has them, or nobody wants them.
    public func cleanLargeFiles() throws {
        guard FileManager.default.fileExists(atPath: folder.appending(path: ".git/lfs").path) else { return }
        var needed = Set(try newPointers().map(\.id))
        for case let file as URL in FileManager.default.enumerator(at: folder, includingPropertiesForKeys: nil, options: .skipsHiddenFiles) ?? .init() {
            if let pointer = Pointer(at: file) { needed.insert(pointer.id) }
        }
        largeFiles.clean(except: needed)
    }

    // MARK: Steps

    /// Gets what others published. It changes no file.
    public func fetch() throws {
        try markCommonState()
        var origin: OpaquePointer?
        try check(git_remote_lookup(&origin, repo, "origin"))
        defer { git_remote_free(origin) }
        var options = git_fetch_options()
        git_fetch_options_init(&options, UInt32(GIT_FETCH_OPTIONS_VERSION))
        try Connection(remote).run { callbacks in
            options.callbacks = callbacks
            return git_remote_fetch(origin, nil, &options, nil)
        }
    }

    /// Puts the local commits on top of the host's branch, in memory: a conflict changes nothing.
    /// A draft of a file that somebody else changed stops it too: publish the draft first.
    public func catchUp(_ decisions: Decisions? = nil) throws {
        let start = try head()
        let upstream = try id(of: upstreamName())
        let valid = decisions?.seen == Self.text(upstream) ? decisions : nil
        var (tip, open) = try join { valid?.winner(of: $0) }
        guard open.isEmpty else { throw SiteError.conflict(open) }
        if withUnsafePointer(to: start, { git_oid_equal($0, &tip) }) == 1 { return try mark(upstream) }
        // Safe checkout first: it stops when a file has a change that is not committed.
        let commit = try lookup(tip)
        defer { git_commit_free(commit) }
        var options = git_checkout_options()
        git_checkout_options_init(&options, UInt32(GIT_CHECKOUT_OPTIONS_VERSION))
        options.checkout_strategy = GIT_CHECKOUT_SAFE.rawValue
        try check(git_checkout_tree(repo, commit, &options))
        var ref: OpaquePointer?
        try check(git_reference_create(&ref, repo, branchName(), &tip, 1, "publish: on top of the host"))
        git_reference_free(ref)
        try mark(upstream)
    }

    /// The local commits on top of the host's branch, and the paths in conflict that have no answer yet. It changes no file and no branch.
    private func join(_ winner: (String) -> Winner?) throws -> (tip: git_oid, open: [String]) {
        var tip = try id(of: upstreamName())
        var open: [String] = []
        for next in try ownCommits().reversed() {
            let commit = try lookup(next)
            let onto = try lookup(tip)
            defer {
                git_commit_free(commit)
                git_commit_free(onto)
            }
            if git_oid_equal(git_commit_parent_id(commit, 0), &tip) == 1 {
                tip = next
                continue
            }
            var index: OpaquePointer?
            try check(git_cherrypick_commit(&index, repo, commit, onto, 0, nil))
            defer { git_index_free(index) }
            if git_index_has_conflicts(index) == 1 {
                // It goes on without an answer, so that a person sees all conflicts at once.
                for conflict in conflicts(in: index) where winner(conflict.path) == nil && !open.contains(conflict.path) { open.append(conflict.path) }
                try settle(index, mine: commit, theirs: onto) { winner($0) ?? .mine }
            }
            var tree = git_oid()
            try check(git_index_write_tree_to(&tree, index, repo))
            // Their version won everywhere: nothing of this commit is left.
            if git_oid_equal(&tree, git_commit_tree_id(onto)) == 1 { continue }
            tip = try write(
                tree: tree, parent: tip, author: git_commit_author(commit),
                message: String(cString: git_commit_message(commit)), updating: nil)
        }
        return (tip, open)
    }

    /// Both versions of each document in conflict, by its folder or its path, and the state of the host that they come from.
    public func versions(of ids: [String]) throws -> (seen: String, all: [String: Versions]) {
        let upstream = try id(of: upstreamName())
        let mine = try lookup(join { _ in .mine }.tip)
        let theirs = try lookup(join { _ in .theirs }.tip)
        defer {
            git_commit_free(theirs)
            git_commit_free(mine)
        }
        // The newest first. The oldest commit of a lean clone has no parent here.
        let others = try commits(from: upstream, without: [head()] + [commonState()].compactMap { $0 }).prefix(50).compactMap {
            one -> (id: git_oid, paths: [String])? in
            let commit = try lookup(one)
            defer { git_commit_free(commit) }
            guard git_commit_parentcount(commit) > 0, let changes = try? differences(from: git_commit_parent_id(commit, 0).pointee, to: one) else { return nil }
            return (one, changes.map(\.path))
        }
        return (
            Self.text(upstream),
            try ids.reduce(into: [:]) { found, id in
                let last = others.first { $0.paths.contains { $0 == id || $0.hasPrefix("\(id)/") } }
                found[id] = try Versions(mine: side(id, in: mine), theirs: side(id, in: theirs), other: last.map { try publication($0.id) })
            }
        )
    }

    private func side(_ id: String, in commit: OpaquePointer) throws -> Versions.Side {
        let isText = { (path: String) in path.hasSuffix(".json") || path.hasSuffix(".mdoc") }
        if file(id, in: commit) != nil { return .init(texts: isText(id) ? [id: try blob(id, in: commit) ?? ""] : [:], isThere: true) }
        let paths = names(in: id, of: commit).map { "\(id)/\($0)" }
        return .init(texts: try paths.filter(isText).reduce(into: [:]) { $0[$1] = try blob($1, in: commit) }, isThere: paths.contains("\(id)/index.json"))
    }

    // MARK: Small reads

    private func head() throws -> git_oid { try id(of: "HEAD") }

    private func id(of name: String) throws -> git_oid {
        var id = git_oid()
        try check(git_reference_name_to_id(&id, repo, name))
        return id
    }

    private static func text(_ id: git_oid) -> String {
        var id = id
        return String(cString: git_oid_tostr_s(&id))
    }

    private func log(from start: git_oid, limit: Int) throws -> [Publication] {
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

    private func publication(_ id: git_oid) throws -> Publication {
        let commit = try lookup(id)
        defer { git_commit_free(commit) }
        let author = git_commit_author(commit).pointee
        return Publication(
            id: Self.text(id), title: git_commit_summary(commit).map { String(cString: $0) } ?? "",
            author: String(cString: author.name), date: Date(timeIntervalSince1970: TimeInterval(author.when.time)))
    }

    private func branchName() throws -> String {
        var ref: OpaquePointer?
        try check(git_repository_head(&ref, repo))
        defer { git_reference_free(ref) }
        return String(cString: git_reference_name(ref))
    }

    private func upstreamName() throws -> String {
        try branchName().replacingOccurrences(of: "refs/heads/", with: "refs/remotes/origin/")
    }

    private func lookup(_ id: git_oid) throws -> OpaquePointer {
        var id = id
        var commit: OpaquePointer?
        try check(git_commit_lookup(&commit, repo, &id))
        return commit!
    }

    private func write(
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

    private struct Conflict {
        let path: String
        let mine: git_index_entry?, theirs: git_index_entry?
    }

    /// "Ours" of a cherry-pick is the host's branch, and "theirs" is the local commit.
    private func conflicts(in index: OpaquePointer?) -> [Conflict] {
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
    private func settle(_ index: OpaquePointer?, mine: OpaquePointer, theirs: OpaquePointer, _ winner: (String) -> Winner) throws {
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
    private func restore(_ path: String, from commit: OpaquePointer, to index: OpaquePointer?) throws {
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
    private func restoreMedia(of path: String, from commit: OpaquePointer, to index: OpaquePointer?) throws {
        guard path.hasSuffix(".json") || path.hasSuffix(".mdoc"), let text = try blob(path, in: commit) else { return }
        for match in text.matches(of: #/\/(media\/[^"\s)]+)/#) {
            let name = String(match.1)
            let folders = path.split(separator: "/").dropLast()
            for depth in 0..<folders.count {
                try restore((folders.prefix(depth).map(String.init) + [name.removingPercentEncoding ?? name]).joined(separator: "/"), from: commit, to: index)
            }
        }
    }

    /// A text file as a commit has it.
    private func blob(_ path: String, in commit: OpaquePointer) throws -> String? {
        guard var id = file(path, in: commit) else { return nil }
        var blob: OpaquePointer?
        try check(git_blob_lookup(&blob, repo, &id))
        defer { git_blob_free(blob) }
        return String(decoding: UnsafeRawBufferPointer(start: git_blob_rawcontent(blob), count: Int(git_blob_rawsize(blob))), as: UTF8.self)
    }

    private func file(_ path: String, in commit: OpaquePointer) -> git_oid? {
        var object: OpaquePointer?
        guard git_object_lookup_bypath(&object, commit, path, GIT_OBJECT_BLOB) == 0 else { return nil }
        defer { git_object_free(object) }
        return git_object_id(object).pointee
    }

    private func names(in folder: String, of commit: OpaquePointer) -> [String] {
        var tree: OpaquePointer?
        guard git_object_lookup_bypath(&tree, commit, folder, GIT_OBJECT_TREE) == 0 else { return [] }
        defer { git_object_free(tree) }
        return (0..<git_tree_entrycount(tree)).map { String(cString: git_tree_entry_name(git_tree_entry_byindex(tree, $0))) }
    }
}

/// One network action: gives the key to the host, and checks that the host is the expected one.
private final class Connection {
    private let remote: Remote
    private var refusedHost = false
    private var refusedPush: String?
    private var askedForKey = false

    init(_ remote: Remote) { self.remote = remote }

    func run(_ action: (git_remote_callbacks) -> Int32) throws {
        var callbacks = git_remote_callbacks()
        git_remote_init_callbacks(&callbacks, UInt32(GIT_REMOTE_CALLBACKS_VERSION))
        callbacks.payload = Unmanaged.passUnretained(self).toOpaque()
        callbacks.credentials = { out, _, user, _, payload in
            let me = Unmanaged<Connection>.fromOpaque(payload!).takeUnretainedValue()
            // The host asks again when it refuses the key.
            if me.askedForKey { return GIT_EAUTH.rawValue }
            me.askedForKey = true
            return git_credential_ssh_key_memory_new(out, user, me.remote.key.publicLine, me.remote.key.privatePEM, nil)
        }
        callbacks.certificate_check = { cert, _, _, payload in
            let me = Unmanaged<Connection>.fromOpaque(payload!).takeUnretainedValue()
            guard let cert, cert.pointee.cert_type == GIT_CERT_HOSTKEY_LIBSSH2 else { return me.refuse() }
            let host = UnsafeRawPointer(cert).assumingMemoryBound(to: git_cert_hostkey.self).pointee
            guard host.type.rawValue & GIT_CERT_SSH_SHA256.rawValue != 0 else { return me.refuse() }
            return me.remote.trusts(withUnsafeBytes(of: host.hash_sha256) { Data($0) }) ? 0 : me.refuse()
        }
        callbacks.push_update_reference = { _, status, payload in
            if let status {
                Unmanaged<Connection>.fromOpaque(payload!).takeUnretainedValue().refusedPush = String(cString: status)
            }
            return 0
        }
        let code = withExtendedLifetime(self) { action(callbacks) }
        if refusedHost { throw SiteError.unknownHost }
        try check(code, isOnline: true)
        if let refusedPush {
            let isRule = ["hook declined", "protected", "rule"].contains { refusedPush.lowercased().contains($0) }
            throw isRule ? SiteError.rule(refusedPush) : .refused(refusedPush)
        }
    }

    private func refuse() -> Int32 {
        refusedHost = true
        return GIT_ECERTIFICATE.rawValue
    }
}

/// `isOnline`: an error of the system is one of the network. Elsewhere it is one of this device, such as no space.
private func check(_ code: Int32, isOnline: Bool = false) throws {
    guard code < 0 else { return }
    let last = git_error_last()?.pointee
    let message = last.map { String(cString: $0.message) } ?? ""
    if code == GIT_EAUTH.rawValue { throw SiteError.refused(message) }
    // The host closes the connection after its answer, which looks like a lost network.
    if message.contains("ERROR: ") { throw SiteError.answer(message) }
    let network = [GIT_ERROR_NET, GIT_ERROR_SSH, GIT_ERROR_OS].map { Int32($0.rawValue) }
    if isOnline, let last, network.contains(last.klass) { throw SiteError.offline(message) }
    throw SiteError.git(code: code, message: message)
}

private func withStrings<Result>(_ strings: [String], _ body: (UnsafePointer<git_strarray>) throws -> Result) rethrows -> Result {
    var pointers = strings.map { strdup($0) }
    defer { pointers.forEach { free($0) } }
    return try pointers.withUnsafeMutableBufferPointer { buffer in
        var array = git_strarray(strings: buffer.baseAddress, count: buffer.count)
        return try body(&array)
    }
}
