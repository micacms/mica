import CLibgit2
import Foundation

/// One network action: gives the key to the host, and checks that the host is the expected one.
final class Connection {
    let remote: Remote
    private var refusedHost = false
    private var refusedPush: String?
    private var askedForKey = false
    /// Hears how far a clone is, and ends it with false.
    private let report: ((CloneStep) -> Bool)?
    private var last = -1

    init(_ remote: Remote, report: ((CloneStep) -> Bool)? = nil) { (self.remote, self.report) = (remote, report) }

    /// Tells each percent once: Git counts each object. False: a person does not want it any more.
    private func tell(_ done: Int, of all: Int, _ step: (Double) -> CloneStep) -> Bool {
        guard let report, all > 0 else { return true }
        let percent = done * 100 / all
        if percent == last { return true }
        last = percent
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
