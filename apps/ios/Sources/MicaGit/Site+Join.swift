import CLibgit2
import Foundation

/// Gets the work of others, and joins it with the commits of this device.
extension Site {
    /// Gets what others published. It changes no file. `report` hears how far it is.
    public func fetch(report: ((Step) -> Void)? = nil) throws {
        try markCommonState()
        var origin: OpaquePointer?
        try check(git_remote_lookup(&origin, repo, "origin"))
        defer { git_remote_free(origin) }
        var options = git_fetch_options()
        git_fetch_options_init(&options, UInt32(GIT_FETCH_OPTIONS_VERSION))
        let connection = Connection(remote) {
            report?($0)
            return true
        }
        try connection.run { callbacks in
            options.callbacks = callbacks
            return git_remote_fetch(origin, nil, &options, nil)
        }
        noteOffer(of: origin)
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
    func join(_ winner: (String) -> Winner?) throws -> (tip: git_oid, open: [String]) {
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
}
