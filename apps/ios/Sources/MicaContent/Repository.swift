import Foundation
import MicaGit

/// Git, away from the screen. One action at a time.
actor Repository {
    private let site: Site
    /// Git waits for the host. It has a thread of its own for that: the threads that all tasks share are only a few.
    private nonisolated let queue = DispatchSerialQueue(label: "build.mica.git")
    nonisolated var unownedExecutor: UnownedSerialExecutor { queue.asUnownedSerialExecutor() }
    init(folder: URL, remote: Remote) throws { site = try Site.open(folder, remote: remote) }
    init(_ site: Site) { self.site = site }
    func fetch(_ work: Work? = nil) throws { try site.fetch(report: work?.report) }
    func fetchBundle(_ work: Work? = nil) throws -> Bool { try site.fetchBundle(report: work?.report) }
    func bundleCommit() -> String? { site.bundleCommit() }
    func offersBundle() -> Bool { site.offersBundle }
    func hasNews() throws -> Bool { try site.hasNews() }
    func news() throws -> [String] { try site.news() }
    func onHost(_ path: String) throws -> String? { try site.onHost(path) }
    func catchUp() throws { try site.catchUp() }
    func waiting() throws -> Int { try site.waiting() }
    func hostCommit() throws -> String { try site.hostCommit() }
    func lastChange(in folder: String) throws -> Date? { try site.lastChange(in: folder)?.date }
    func has(_ mine: String, in built: String) throws -> Bool? { try site.has(mine, in: built) }
    func changes(among paths: [String]?) throws -> [FileChange] { try site.changes(among: paths) }
    func committed(_ paths: [String]) throws -> [String: String] {
        try paths.reduce(into: [:]) { $0[$1] = try site.committed($1) }
    }
    func discard(_ changes: [FileChange]) throws { try site.discard(changes) }
    func commit(_ paths: [String], message: String, author: String, mail: String?) throws {
        try site.commit(paths, message: message, author: (author, mail ?? "phone@example.invalid"))
    }
    func publish(_ decisions: Decisions?, _ work: Work?, check: @escaping @Sendable ([FileChange]) async throws -> Void) async throws {
        try await site.publish(decisions, report: work?.report, check: check)
    }
    func versions(of ids: [String]) throws -> (seen: String, all: [String: Versions]) { try site.versions(of: ids) }
    func takeBack() throws { try site.takeBack() }
    func kept() -> [Kept] { site.kept() }
    func files(of kept: Kept) throws -> [String: Data] { try site.files(of: kept) }
    func forget(_ kept: Kept) { site.forget(kept.id) }
    func cleanLargeFiles() throws { try site.cleanLargeFiles() }
    func history() throws -> (branch: String, commit: String, lastSync: Date?, published: [Publication], unsent: [Publication]) {
        let (branch, commit) = try site.position()
        return (branch, commit, site.lastFetch, try site.published(10), try site.unsent(50))
    }
}
