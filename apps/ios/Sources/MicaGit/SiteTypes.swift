import CLibgit2
import Foundation

public enum SiteError: Error, Equatable {
    /// Somebody else changed the same part of these files. The local change is kept.
    case conflict([String])
    /// The host shows a key that is not the expected one.
    case unknownHost
    /// The host does not accept the key, or it refuses the change. The change waits on the device.
    case refused(String)
    /// The host does not know the person any more: the sign-in was taken back.
    case signedOut(String)
    /// The key or the person can read, but not write.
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
        case .refused(let text), .signedOut(let text), .readOnly(let text), .rule(let text), .offline(let text): text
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

/// What a long action does now, and how far it is.
public enum Step: Equatable, Sendable {
    /// The host has not said anything yet.
    case asking
    /// A part of 1, and the bytes so far.
    case receiving(Double, bytes: Int)
    case writing(Double)
    /// Whether the changes of two people fit together.
    case checking
    case sending(bytes: Int, of: Int)
    /// The host has all, and looks at it.
    case answering
}

/// Whose version of a file wins when two people changed the same part of it.
public enum Winner: Sendable { case mine, theirs }

/// What a person decided for each document in conflict, by its folder, or by the path of a single file.
public struct Decisions: Sendable {
    /// The state of the host that the person saw. For another one the answers do not count: the other version can be a new one.
    let seen: String
    let winners: [String: Winner]
    /// How people know each document, for the version that loses.
    let names: [String: Name]
    public struct Name: Codable, Sendable {
        public let title: String, label: String
        public init(title: String, label: String) { (self.title, self.label) = (title, label) }
    }
    public init(seen: String, winners: [String: Winner], names: [String: Name] = [:]) { (self.seen, self.winners, self.names) = (seen, winners, names) }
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

/// Where the website's repository is, and how the device opens it: with its own key over SSH, or as a person who signed in over HTTPS.
public struct Remote: Sendable {
    let url: String
    /// Nil with a key.
    let token: String?
    /// SHA-256 fingerprints of the host's SSH keys, as `ssh-keygen -l` prints them.
    let hostFingerprints: Set<String>
    let key: DeployKey?

    public init(url: String, hostFingerprints: Set<String>, key: DeployKey) {
        self.url = url
        self.hostFingerprints = hostFingerprints
        self.key = key
        token = nil
    }

    public init(url: String, token: String) {
        self.url = url
        self.token = token
        (hostFingerprints, key) = ([], nil)
    }

    /// For a website that is on this device only: it has its host in its own folder.
    public static let device = Remote(url: "", hostFingerprints: [], key: DeployKey())
    var isDevice: Bool { url.isEmpty }

    var isWeb: Bool { token != nil }
    /// GitHub looks only at the password.
    var authorization: String? { token.map { "Basic " + Data("x-access-token:\($0)".utf8).base64EncodedString() } }

    /// Nil without a key.
    public var publicLine: String? { key?.publicLine }

    func trusts(_ hash: Data) -> Bool { hostFingerprints.contains(hash.base64EncodedString().trimmingCharacters(in: ["="])) }
}
