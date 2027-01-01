import CLibgit2
import Foundation

/// A lean clone of a website: the newest state of one branch.
public final class Site {
    public let folder: URL
    public let largeFiles: LargeFiles
    let remote: Remote
    let repo: OpaquePointer

    private init(repo: OpaquePointer, folder: URL, remote: Remote) {
        self.repo = repo
        self.folder = folder
        self.remote = remote
        largeFiles = LargeFiles(folder: folder, remote: remote)
    }

    deinit { git_repository_free(repo) }

    /// Whether a person signed in for this clone. If not, the device has a key for it.
    public static func isWeb(_ folder: URL) -> Bool {
        let config = (try? String(contentsOf: folder.appending(path: ".git/config"), encoding: .utf8)) ?? ""
        return config.contains(#/url = https?:/#)
    }

    /// How long a host can be silent before the app says that there is no network, in seconds. A host with much to check needs some time.
    nonisolated(unsafe) public static var patience: (connect: Double, answer: Double) = (15, 60)

    private static func start() {
        git_libgit2_init()
        _ = Connection.isReady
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

    /// `report` hears how far it is, and ends it with false.
    public static func clone(_ remote: Remote, to folder: URL, report: ((Step) -> Bool)? = nil) throws -> Site {
        start()
        var options = git_clone_options()
        git_clone_options_init(&options, UInt32(GIT_CLONE_OPTIONS_VERSION))
        options.fetch_opts.depth = 1
        var repo: OpaquePointer?
        let connection = Connection(remote, report: report)
        connection.watch(&options.checkout_opts)
        try connection.run { callbacks in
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

}
