import CLibgit2
import CMicaTransport
import Foundation

/// One network action: gives the key to the host, and checks that the host is the expected one.
final class Connection {
    let remote: Remote
    private var refusedPush: String?
    private var command: HostCommand?
    private var problem: Error?
    /// Hears how far the action is, and ends it with false.
    private let report: ((Step) -> Bool)?
    private var last = -1
    private var told = Date.distantPast
    /// About how many bytes a push sends, and how many it has sent.
    private let load: Int?
    private var sent = 0

    init(_ remote: Remote, load: Int? = nil, report: ((Step) -> Bool)? = nil) { (self.remote, self.load, self.report) = (remote, load, report) }

    /// Tells each percent once, because Git counts each object. One large object has no percent, so the time counts too.
    /// False: a person does not want it any more.
    private func tell(_ done: Int, of all: Int, _ step: (Double) -> Step) -> Bool {
        guard let report, all > 0 else { return true }
        let percent = min(done, all) * 100 / all
        if percent == last, Date.now.timeIntervalSince(told) < 0.2 { return true }
        (last, told) = (percent, .now)
        return report(step(Double(done) / Double(all)))
    }

    /// For the files of a clone, which Git writes after the network is done.
    func watch(_ options: inout git_checkout_options) {
        options.progress_payload = Unmanaged.passUnretained(self).toOpaque()
        options.progress_cb = { _, done, all, payload in
            _ = Unmanaged<Connection>.fromOpaque(payload!).takeUnretainedValue().tell(done, of: all) { .writing($0) }
        }
    }

    func run(_ action: (git_remote_callbacks) -> Int32) throws {
        var callbacks = git_remote_callbacks()
        git_remote_init_callbacks(&callbacks, UInt32(GIT_REMOTE_CALLBACKS_VERSION))
        callbacks.payload = Unmanaged.passUnretained(self).toOpaque()
        // A website that is on this device only has its host in its own folder.
        if !remote.isDevice { callbacks.transport = mica_transport }
        callbacks.push_update_reference = { _, status, payload in
            if let status {
                Unmanaged<Connection>.fromOpaque(payload!).takeUnretainedValue().refusedPush = String(cString: status)
            }
            return 0
        }
        if report != nil {
            callbacks.transfer_progress = { state, payload in
                guard let state = state?.pointee else { return 0 }
                let me = Unmanaged<Connection>.fromOpaque(payload!).takeUnretainedValue()
                let goesOn = me.tell(Int(state.received_objects), of: Int(state.total_objects)) { .receiving($0, bytes: state.received_bytes) }
                return goesOn ? 0 : GIT_EUSER.rawValue
            }
        }
        let code = withExtendedLifetime(self) { action(callbacks) }
        if code == GIT_EUSER.rawValue { throw CancellationError() }
        if code < 0, let problem { throw problem }
        try check(code, isOnline: true)
        if let refusedPush {
            let isRule = ["hook declined", "protected", "rule"].contains { refusedPush.lowercased().contains($0) }
            throw isRule ? SiteError.rule(refusedPush) : .refused(refusedPush)
        }
    }

    // MARK: What Git asks of the connection

    /// Git calls these with the payload of `run`.
    static let isReady: Bool = {
        mica_use_commands(
            mica_commands(
                start: { payload, url, service, asks in
                    Connection.at(payload).attempt { try $0.start(String(cString: service!), at: String(cString: url!), asks: asks != 0) } < 0 ? -1 : 0
                },
                read: { payload, buffer, size in Connection.at(payload).attempt { try $0.read(.init(start: buffer, count: size)) } },
                write: { payload, data, size in
                    Connection.at(payload).attempt {
                        try $0.write(.init(start: data, count: size))
                        return 0
                    } < 0 ? -1 : 0
                },
                stop: { payload in
                    let me = Connection.at(payload)
                    me.command?.stop()
                    me.command = nil
                },
                keep: { _ = Unmanaged<Connection>.fromOpaque($0!).retain() },
                drop: { Unmanaged<Connection>.fromOpaque($0!).release() }))
        return true
    }()

    private static func at(_ payload: UnsafeMutableRawPointer?) -> Connection { Unmanaged<Connection>.fromOpaque(payload!).takeUnretainedValue() }

    /// The first problem is the reason that a person sees: Git has only its number.
    private func attempt(_ action: (Connection) throws -> Int) -> Int {
        do { return try action(self) } catch {
            problem = problem ?? error
            return -1
        }
    }

    private func start(_ service: String, at url: String, asks: Bool) throws -> Int {
        if remote.isWeb {
            command = try WebCommand(at: url, remote, service, asks: asks) { [weak self] sent, all in
                guard let self, let load else { return }
                _ = tell(sent, of: load) { _ in .sending(bytes: min(sent, load), of: load) }
                if sent >= all { _ = report?(.answering) }
            }
            return 0
        }
        let path = URLComponents(string: url)?.path ?? ""
        command = try SecureShell.open(at: url, remote, "\(service) '\(path.replacingOccurrences(of: "'", with: "'\\''"))'")
        return 0
    }

    private func write(_ data: UnsafeRawBufferPointer) throws {
        try command?.write(data)
        // Over HTTPS, all of it goes out later. Git also writes a last word after the answer.
        guard let load, !remote.isWeb, sent < load else { return }
        sent += data.count
        _ = tell(sent, of: load) { _ in .sending(bytes: min(sent, load), of: load) }
    }

    private func read(_ buffer: UnsafeMutableRawBufferPointer) throws -> Int {
        guard let command else { return 0 }
        // Git listens again when all of a push is on its way.
        if sent > 0 { _ = report?(.answering) }
        let count = try command.read(into: buffer)
        // An end without an answer: the host says why in its other stream.
        let words = count == 0 ? command.complaint : ""
        if !words.isEmpty { throw words.contains("ERROR: ") ? SiteError.answer(words) : .offline(words) }
        return count
    }
}

/// `isOnline`: an error of the system is one of the network. Elsewhere it is one of this device, such as no space.
func check(_ code: Int32, isOnline: Bool = false) throws {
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

func withStrings<Result>(_ strings: [String], _ body: (UnsafePointer<git_strarray>) throws -> Result) rethrows -> Result {
    var pointers = strings.map { strdup($0) }
    defer { for pointer in pointers { free(pointer) } }
    return try pointers.withUnsafeMutableBufferPointer { buffer in
        var array = git_strarray(strings: buffer.baseAddress, count: buffer.count)
        return try body(&array)
    }
}
