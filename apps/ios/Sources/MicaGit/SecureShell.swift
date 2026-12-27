import CLibssh2
import Foundation

/// One command on the Git host, with the key and the fingerprints that Git uses too. It blocks the thread.
enum SecureShell {
    private static let seconds = 20
    private static let isReady = libssh2_init(0) == 0

    /// What the command prints. `command` gets the path of the repository on the host.
    static func run(on remote: Remote, _ command: (String) -> String) throws -> Data {
        guard isReady, let url = URLComponents(string: remote.url), url.scheme == "ssh", let host = url.host, let user = url.user else {
            throw SiteError.refused("The address of the project is not an SSH address.")
        }
        // The host reads the command as a shell does.
        let path = String(url.path.drop { $0 == "/" })
        guard !path.isEmpty, path.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || "-_./".contains($0)) }), !path.hasPrefix("-") else {
            throw SiteError.refused("The path of the project has a character that is not possible: \(path)")
        }

        let socket = try connect(to: host, port: url.port ?? 22)
        defer { close(socket) }
        guard let session = libssh2_session_init_ex(nil, nil, nil, nil) else { throw SiteError.offline("SSH does not start.") }
        defer { libssh2_session_free(session) }
        libssh2_session_set_timeout(session, seconds * 1000)
        guard libssh2_session_handshake(session, socket) == 0 else { throw SiteError.offline(problem(session)) }
        defer { libssh2_session_disconnect_ex(session, SSH_DISCONNECT_BY_APPLICATION, "", "") }

        guard let hash = libssh2_hostkey_hash(session, LIBSSH2_HOSTKEY_HASH_SHA256),
            remote.trusts(Data(bytes: hash, count: 32))
        else { throw SiteError.unknownHost }

        let publicLine = remote.key.publicLine
        let privatePEM = remote.key.privatePEM
        let code = libssh2_userauth_publickey_frommemory(
            session, user, user.utf8.count, publicLine, publicLine.utf8.count, privatePEM, privatePEM.utf8.count, nil)
        guard code == 0 else {
            let refusals = [LIBSSH2_ERROR_AUTHENTICATION_FAILED, LIBSSH2_ERROR_PUBLICKEY_UNVERIFIED]
            throw refusals.contains(code) ? SiteError.refused(problem(session)) : .offline(problem(session))
        }

        guard let channel = libssh2_channel_open_ex(session, "session", 7, 2 * 1024 * 1024, 32768, nil, 0) else { throw SiteError.offline(problem(session)) }
        defer { libssh2_channel_free(channel) }
        let line = command(path)
        guard libssh2_channel_process_startup(channel, "exec", 4, line, UInt32(line.utf8.count)) == 0 else { throw SiteError.offline(problem(session)) }
        let out = try read(channel, 0, session)
        let complaint = try read(channel, SSH_EXTENDED_DATA_STDERR, session)
        guard libssh2_channel_close(channel) == 0, libssh2_channel_wait_closed(channel) == 0 else { throw SiteError.offline(problem(session)) }
        guard libssh2_channel_get_exit_status(channel) == 0 else {
            throw SiteError.answer(String(decoding: complaint, as: UTF8.self))
        }
        return out
    }

    private static func read(_ channel: OpaquePointer, _ stream: Int32, _ session: OpaquePointer) throws -> Data {
        var all = Data()
        var part = [CChar](repeating: 0, count: 8192)
        while true {
            let count = libssh2_channel_read_ex(channel, stream, &part, part.count)
            if count < 0 { throw SiteError.offline(problem(session)) }
            // An answer is small: a host that sends without end gets no answer.
            if count == 0 || all.count > 1 << 20 { return all }
            all.append(contentsOf: part.prefix(count).map { UInt8(bitPattern: $0) })
        }
    }

    private static func problem(_ session: OpaquePointer) -> String {
        var text: UnsafeMutablePointer<CChar>?
        libssh2_session_last_error(session, &text, nil, 0)
        return text.map { String(cString: $0) } ?? "SSH failed."
    }

    /// A connection that gives up after some seconds.
    private static func connect(to host: String, port: Int) throws -> Int32 {
        var hints = addrinfo()
        var found: UnsafeMutablePointer<addrinfo>?
        hints.ai_socktype = SOCK_STREAM
        let code = getaddrinfo(host, String(port), &hints, &found)
        guard code == 0 else { throw SiteError.offline(String(cString: gai_strerror(code))) }
        defer { freeaddrinfo(found) }
        var last = ETIMEDOUT
        for address in sequence(first: found, next: { $0?.pointee.ai_next }).compactMap({ $0?.pointee }) {
            let socket = Darwin.socket(address.ai_family, address.ai_socktype, address.ai_protocol)
            guard socket >= 0 else {
                last = errno
                continue
            }
            // A host that goes away must not end the app with a signal.
            var on: Int32 = 1
            setsockopt(socket, SOL_SOCKET, SO_NOSIGPIPE, &on, socklen_t(MemoryLayout<Int32>.size))
            let flags = fcntl(socket, F_GETFL)
            _ = fcntl(socket, F_SETFL, flags | O_NONBLOCK)
            var state: Int32 = 0
            var size = socklen_t(MemoryLayout<Int32>.size)
            if Darwin.connect(socket, address.ai_addr, address.ai_addrlen) != 0 {
                state = errno
                var wait = pollfd(fd: socket, events: Int16(POLLOUT), revents: 0)
                if state == EINPROGRESS {
                    state = ETIMEDOUT
                    if poll(&wait, 1, Int32(seconds * 1000)) == 1 { getsockopt(socket, SOL_SOCKET, SO_ERROR, &state, &size) }
                }
            }
            if state == 0 {
                _ = fcntl(socket, F_SETFL, flags)
                return socket
            }
            last = state
            close(socket)
        }
        throw SiteError.offline(String(cString: strerror(last)))
    }
}
