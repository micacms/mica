import Foundation

/// A place where a Git host takes SSH connections.
public struct Door: Equatable, Sendable {
    public let host: String, port: Int
    public init(host: String, port: Int) { (self.host, self.port) = (host, port) }

    /// Many public networks close the port of SSH. These hosts have another door with the same key, on the port of each website:
    /// docs.gitlab.com/user/gitlab_com and docs.github.com/authentication/troubleshooting-ssh/using-ssh-over-the-https-port.
    nonisolated(unsafe) public static var others = [
        "gitlab.com": Door(host: "altssh.gitlab.com", port: 443), "github.com": Door(host: "ssh.github.com", port: 443),
    ]
    /// How many seconds the first door has before the app also tries the other one.
    static let start = 4.0

    /// The hosts whose other door was the one that worked last.
    nonisolated(unsafe) private static var changed: Set<String> = []
    private static let lock = NSLock()

    fileprivate static func all(of url: URLComponents) -> [Door] {
        guard let host = url.host else { return [] }
        let usual = Door(host: host, port: url.port ?? 22)
        guard let other = others[host] else { return [usual] }
        return lock.withLock { changed.contains(host) } ? [other, usual] : [usual, other]
    }

    fileprivate static func remember(_ door: Door, for host: String?) {
        guard let host, let other = others[host] else { return }
        _ = lock.withLock { door == other ? changed.insert(host).inserted : changed.remove(host) != nil }
    }
}

extension SecureShell {
    /// Starts a command on the host. The first door that answers wins, and the host needs the same key at each of them.
    static func open(at address: String, _ remote: Remote, _ line: String) throws -> SecureShell {
        guard let url = URLComponents(string: address), url.scheme == "ssh", let user = url.user, url.host != nil, let key = remote.key else {
            throw SiteError.refused("The address of the project is not an SSH address.")
        }
        let doors = Door.all(of: url)
        let race = Race(doors.count)
        for (index, door) in doors.enumerated() {
            DispatchQueue.global(qos: .userInitiated).async {
                guard race.waits(for: index) else { return }
                let shell = SecureShell()
                race.add(shell)
                do {
                    try shell.start(at: door, user: user, key, remote, line)
                    if race.isWon(by: shell) { Door.remember(door, for: url.host) }
                } catch { race.loses(index, error) }
            }
        }
        return try race.end()
    }

    private final class Race: @unchecked Sendable {
        private let lock = NSCondition()
        private var runners: [SecureShell] = []
        private var winner: SecureShell?
        private var errors: [Int: Error] = [:]
        /// The host answered, and another door would say the same.
        private var answer: Error?
        private let count: Int
        init(_ count: Int) { self.count = count }

        private var isOver: Bool { winner != nil || answer != nil || errors.count == count }

        /// The second door waits a little, or until the first one is closed. False: nobody needs it.
        func waits(for index: Int) -> Bool {
            lock.lock()
            defer { lock.unlock() }
            let end = Date.now + Double(index) * Door.start
            while !isOver, errors.count < index, lock.wait(until: end) {}
            return !isOver
        }

        func add(_ shell: SecureShell) { lock.withLock { runners.append(shell) } }

        func isWon(by shell: SecureShell) -> Bool {
            lock.lock()
            defer { lock.unlock() }
            if isOver {
                shell.stop()
                return false
            }
            winner = shell
            for other in runners where other !== shell { other.stop() }
            lock.broadcast()
            return true
        }

        func loses(_ index: Int, _ error: Error) {
            lock.lock()
            defer { lock.unlock() }
            errors[index] = error
            if case SiteError.offline = error {} else if winner == nil, answer == nil { answer = error }
            if answer != nil { for other in runners { other.stop() } }
            lock.broadcast()
        }

        func end() throws -> SecureShell {
            lock.lock()
            defer { lock.unlock() }
            while !isOver { lock.wait() }
            if let winner { return winner }
            throw answer ?? errors[0]!
        }
    }
}
