import CryptoKit
import Foundation

/// What the repository holds in place of a file that is in Git LFS.
public struct Pointer: Hashable, Sendable {
    private static let version = "version https://git-lfs.github.com/spec/v1"
    static let longest = 1024
    /// A terabyte. A larger number is a mistake, and the sum of some would be too large for the phone.
    private static let largest = 1 << 40
    /// The SHA-256 of the file.
    public let id: String
    public let size: Int

    public init(of data: Data) {
        id = SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
        size = data.count
    }

    /// Nil for any other text.
    init?(_ text: String) {
        let lines = text.split(separator: "\n")
        func value(_ key: String) -> Substring? { lines.first { $0.hasPrefix(key + " ") }?.dropFirst(key.count + 1) }
        // The ID becomes the name of a file: only the digits of a hash are possible.
        guard lines.first == Self.version[...], let id = value("oid"), id.hasPrefix("sha256:"), let size = value("size").flatMap({ Int($0) }),
            (0...Self.largest).contains(size)
        else {
            return nil
        }
        self.id = String(id.dropFirst(7))
        self.size = size
        guard self.id.utf8.count == 64, self.id.utf8.allSatisfy({ (48...57).contains($0) || (97...102).contains($0) }) else { return nil }
    }

    /// The pointer in this file of the project; nil when the file is there itself.
    public init?(at file: URL) {
        guard let size = try? FileManager.default.attributesOfItem(atPath: file.path)[.size] as? Int, size <= Self.longest,
            let text = try? String(contentsOf: file, encoding: .utf8)
        else { return nil }
        self.init(text)
    }

    public var text: String { "\(Self.version)\noid sha256:\(id)\nsize \(size)\n" }
}

/// The files of a project that are in Git LFS. The project folder has only their pointers, so that Git sees no difference.
/// The files are where `git lfs` keeps them too.
public actor LargeFiles {
    private enum Way: String { case download, upload }
    private struct Access: Equatable {
        let address: URL, header: [String: String], end: Date
    }
    private struct Action: Decodable { let href: URL, header: [String: String]? }

    let remote: Remote
    private let store: URL
    private var access: [Way: Task<Access, Error>] = [:]
    private var loads: [String: Task<Void, Error>] = [:]
    private var isClosed = false
    /// SSH blocks its thread: one connection at a time, away from the threads of Swift.
    private static let shell = DispatchQueue(label: "mica.lfs.ssh")
    private let session = URLSession(
        configuration: {
            let all = URLSessionConfiguration.ephemeral
            all.httpMaximumConnectionsPerHost = 4
            all.timeoutIntervalForRequest = 60
            return all
        }(), delegate: Redirects(), delegateQueue: nil)

    public init(folder: URL, remote: Remote) {
        self.remote = remote
        store = folder.appending(path: ".git/lfs/objects")
    }

    deinit { session.finishTasksAndInvalidate() }

    /// Where a file is on this device, when it is here.
    public nonisolated func place(of pointer: Pointer) -> URL {
        store.appending(path: "\(pointer.id.prefix(2))/\(pointer.id.dropFirst(2).prefix(2))/\(pointer.id)")
    }
    public nonisolated func has(_ pointer: Pointer) -> Bool { FileManager.default.fileExists(atPath: place(of: pointer).path) }

    /// Keeps a new file, and gives its pointer.
    nonisolated func keep(_ data: Data) throws -> Pointer {
        let pointer = Pointer(of: data)
        let place = place(of: pointer)
        try FileManager.default.createDirectory(at: place.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: place, options: .atomic)
        return pointer
    }

    /// Deletes the files that nothing needs. A new file can wait for its pointer, so the last day stays.
    nonisolated func clean(except needed: Set<String>) {
        let files = FileManager.default.enumerator(at: store, includingPropertiesForKeys: [.isRegularFileKey, .contentModificationDateKey])
        for case let file as URL in files ?? .init() {
            guard let facts = try? file.resourceValues(forKeys: [.isRegularFileKey, .contentModificationDateKey]), facts.isRegularFile == true,
                !needed.contains(file.lastPathComponent), let date = facts.contentModificationDate, date < .now - 86400
            else { continue }
            try? FileManager.default.removeItem(at: file)
        }
    }

    /// Before the folder goes away: a download that still runs must not make it again.
    public func close() {
        isClosed = true
        for load in loads.values { load.cancel() }
    }

    // MARK: The host

    /// Gets a file, once for all screens that ask for it.
    public func load(_ pointer: Pointer) async throws {
        if has(pointer) || isClosed { return }
        let load = loads[pointer.id] ?? Task { try await download(pointer) }
        loads[pointer.id] = load
        defer { loads[pointer.id] = nil }
        try await load.value
    }

    private func download(_ pointer: Pointer) async throws {
        guard let action = try await actions(.download, [pointer])[pointer.id]?["download"] else {
            throw SiteError.refused("The host does not have this file.")
        }
        let (file, answer) = try await online { try await session.download(for: request(action)) }
        defer { try? FileManager.default.removeItem(at: file) }
        try check(answer, nil)
        let data = try Data(contentsOf: file, options: .mappedIfSafe)
        guard !isClosed else { throw CancellationError() }
        guard Pointer(of: data) == pointer else { throw SiteError.offline("The file did not arrive completely.") }
        _ = try keep(data)
    }

    /// Sends the files that the host does not have yet. `report` hears how many bytes of all files are there.
    func send(_ pointers: [Pointer], report: @escaping @Sendable (Int) -> Void) async throws {
        var done = 0
        for start in stride(from: 0, to: pointers.count, by: 100) {
            let some = Array(pointers[start..<min(start + 100, pointers.count)])
            let wanted = try await actions(.upload, some)
            for pointer in some {
                let before = done
                let hears = Upload { report(before + $0) }
                guard let actions = wanted[pointer.id] else { throw SiteError.offline("The answer of Git LFS is not complete.") }
                // Without an action, the host has the file.
                if try await !put(pointer, actions, hears) {
                    // The access ended while the files before this one were on their way.
                    access[.upload] = nil
                    guard let again = try await self.actions(.upload, [pointer])[pointer.id], try await put(pointer, again, hears) else {
                        throw SiteError.refused("Git LFS does not accept the file.")
                    }
                }
                done += pointer.size
                report(done)
            }
        }
    }

    /// False when the host does not accept the access.
    private func put(_ pointer: Pointer, _ actions: [String: Action], _ hears: Upload) async throws -> Bool {
        guard let upload = actions["upload"] else { return true }
        guard has(pointer) else { throw SiteError.refused("A file for Git LFS is neither on this device nor on the host.") }
        var put = try request(upload, "PUT")
        if put.value(forHTTPHeaderField: "Content-Type") == nil { put.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type") }
        let (text, answer) = try await online { try await session.upload(for: put, fromFile: place(of: pointer), delegate: hears) }
        if let code = (answer as? HTTPURLResponse)?.statusCode, [401, 403].contains(code) { return false }
        try check(answer, text)
        if let verify = actions["verify"] {
            let (text, answer) = try await online { try await session.data(for: json(request(verify, "POST"), ["oid": pointer.id, "size": pointer.size])) }
            try check(answer, text)
        }
        return true
    }

    /// What the host wants for each file.
    private func actions(_ way: Way, _ pointers: [Pointer], again: Bool = true) async throws -> [String: [String: Action]] {
        struct Answer: Decodable {
            struct File: Decodable { let oid: String, actions: [String: Action]?, error: Problem? }
            struct Problem: Decodable { let message: String? }
            let objects: [File]
        }
        let access = try await access(way)
        let ask = try json(
            request(Action(href: access.address.appending(path: "objects/batch"), header: access.header), "POST"),
            ["operation": way.rawValue, "transfers": ["basic"], "objects": pointers.map { ["oid": $0.id, "size": $0.size] }])
        let (text, answer) = try await online { try await session.data(for: ask) }
        // The access ended before its time.
        if again, (answer as? HTTPURLResponse)?.statusCode == 401 {
            // Another caller can have a new one already.
            if let known = self.access[way], (try? await known.value) == access, self.access[way] == known { self.access[way] = nil }
            return try await actions(way, pointers, again: false)
        }
        try check(answer, text)
        guard let files = try? JSONDecoder().decode(Answer.self, from: text).objects else { throw SiteError.offline("The answer of Git LFS cannot be read.") }
        if let problem = files.lazy.compactMap(\.error).first { throw SiteError.refused(problem.message ?? "Git LFS refused the file.") }
        return Dictionary(files.map { ($0.oid, $0.actions ?? [:]) }) { $1 }
    }

    /// The host gives an access for a short time to a device with the deploy key. A person who signed in has one already.
    private func access(_ way: Way) async throws -> Access {
        if let header = remote.authorization {
            guard let address = URL(string: remote.url + "/info/lfs") else { throw SiteError.refused("The address of the project is not a web address.") }
            return Access(address: address, header: ["Authorization": header], end: .distantFuture)
        }
        if let known = access[way] {
            // All who wait for the same answer get it, also when it is an error.
            let value = try await known.value
            if value.end > .now + 60 { return value }
            if access[way] == known { access[way] = nil }
            return try await access(way)
        }
        let new = Task { [remote] in
            try await withCheckedThrowingContinuation { done in Self.shell.async { done.resume(with: Result { try Self.askForAccess(remote, way) }) } }
        }
        access[way] = new
        do { return try await new.value } catch {
            if access[way] == new { access[way] = nil }
            throw error
        }
    }

    private static func askForAccess(_ remote: Remote, _ way: Way) throws -> Access {
        struct Answer: Decodable {
            let href: URL, header: [String: String]?
            let seconds: Double?
            enum CodingKeys: String, CodingKey {
                case href, header
                case seconds = "expires_in"
            }
        }
        let text = try SecureShell.run(on: remote) { "git-lfs-authenticate \($0) \(way.rawValue)" }
        guard let answer = try? JSONDecoder().decode(Answer.self, from: text) else {
            throw SiteError.refused("The host does not offer Git LFS for this project.")
        }
        // Without a time, one access is for the next minutes only. A very short time must not lead to an endless question.
        return Access(address: answer.href, header: answer.header ?? [:], end: .now + max(answer.seconds ?? 300, 120))
    }

    // MARK: Requests

    private func request(_ action: Action, _ method: String = "GET") throws -> URLRequest {
        // Only the host that the key trusts names an address.
        guard action.href.isSafe else {
            throw SiteError.refused("Git LFS has an address that is not safe.")
        }
        var request = URLRequest(url: action.href)
        request.httpMethod = method
        // The system sets these from the file.
        for (name, value) in action.header ?? [:] where !["transfer-encoding", "content-length", "host"].contains(name.lowercased()) {
            request.setValue(value, forHTTPHeaderField: name)
        }
        return request
    }

    private func json(_ request: URLRequest, _ body: [String: Any]) throws -> URLRequest {
        var request = request
        request.httpBody = try JSONSerialization.data(withJSONObject: body)
        for name in ["Accept", "Content-Type"] { request.setValue("application/vnd.git-lfs+json", forHTTPHeaderField: name) }
        return request
    }

    private func online<Result>(_ action: () async throws -> Result) async throws -> Result {
        do { return try await action() } catch let error as URLError { throw SiteError.offline(error.localizedDescription) }
    }

    func check(_ answer: URLResponse, _ text: Data?) throws {
        guard let code = (answer as? HTTPURLResponse)?.statusCode, !(200..<300).contains(code) else { return }
        let said = text.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] }?["message"] as? String
        let message = "Git LFS: \(said ?? HTTPURLResponse.localizedString(forStatusCode: code)) (\(code))"
        if code == 401, remote.isWeb { throw SiteError.signedOut(message) }
        // 507 and 509: the space or the traffic of the project is used up. Another try does not help.
        throw [408, 429].contains(code) || code >= 500 && ![507, 509].contains(code) ? SiteError.offline(message) : .refused(message)
    }
}

/// The access goes to the host that gave it, and not to another one.
private class Redirects: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest) async
        -> URLRequest?
    {
        guard request.url?.scheme == "https" else { return nil }
        var request = request
        if request.url?.host() != task.originalRequest?.url?.host() { request.setValue(nil, forHTTPHeaderField: "Authorization") }
        return request
    }
}

/// Hears how many bytes of one file are out.
private final class Upload: Redirects, @unchecked Sendable {
    private let report: @Sendable (Int) -> Void
    init(_ report: @escaping @Sendable (Int) -> Void) { self.report = report }

    @objc(URLSession:task:didSendBodyData:totalBytesSent:totalBytesExpectedToSend:)
    func urlSession(
        _ session: URLSession, task: URLSessionTask, didSendBodyData bytesSent: Int64, totalBytesSent: Int64, totalBytesExpectedToSend: Int64
    ) { report(Int(totalBytesSent)) }
}
