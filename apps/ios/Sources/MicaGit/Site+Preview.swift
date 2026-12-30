import CLibgit2
import Foundation

/// The bundle with the website's templates, which the build of the website puts beside the content. It is one commit
/// at a ref that is no branch, so that nobody gets it who does not ask for it.
extension Site {
    /// Each branch of the content has its own: `refOf` in `contract.ts` of `@micacms/astro`.
    private func bundleRef() throws -> String { try "refs/mica/previews/" + position().branch }

    /// Gets the newest bundle. It changes no file of the website. False when the host has none.
    public func fetchBundle(report: ((Step) -> Void)? = nil) throws -> Bool {
        var origin: OpaquePointer?
        try check(git_remote_lookup(&origin, repo, "origin"))
        defer { git_remote_free(origin) }
        var options = git_fetch_options()
        git_fetch_options_init(&options, UInt32(GIT_FETCH_OPTIONS_VERSION))
        // The note of the last fetch says how fresh the content is, so this one leaves none.
        options.update_fetchhead = 0
        options.download_tags = GIT_REMOTE_DOWNLOAD_TAGS_NONE
        let connection = Connection(remote) {
            report?($0)
            return true
        }
        let ref = try bundleRef()
        try connection.run { callbacks in
            options.callbacks = callbacks
            return withStrings(["+\(ref):\(ref)"]) { git_remote_fetch(origin, $0, &options, nil) }
        }
        return bundleCommit() != nil
    }

    /// The same clone once more, for another thread.
    public func reopened() throws -> Site { try Site.open(folder, remote: remote) }

    /// The commit of the bundle that is on this device.
    public func bundleCommit() -> String? { (try? id(of: bundleRef())).map(Self.text) }

    /// A file of the bundle, straight from the store of Git: nothing is unpacked.
    public func bundleFile(_ path: String, of commit: String) -> Data? {
        var id = git_oid()
        guard git_oid_fromstr(&id, commit) == 0, let found = try? lookup(id) else { return nil }
        defer { git_commit_free(found) }
        return try? bytes(path, in: found)
    }
}
