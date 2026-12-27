import Foundation

/// The Git hosts that the app knows.
public enum Host: String, CaseIterable, Sendable {
    case gitlab = "gitlab.com"
    case github = "github.com"

    public var name: String { self == .gitlab ? "GitLab" : "GitHub" }

    /// From docs.gitlab.com/user/gitlab_com and api.github.com/meta: ED25519, RSA and ECDSA.
    public var fingerprints: Set<String> {
        switch self {
        case .gitlab:
            ["eUXGGm1YGsMAS7vkcx6JOJdOGHPem5gQp4taiCfCLB8", "ROQFvPThGrW4RuWLoL9tq9I9zJ42fK4XywyRtbOz/EQ", "HbW3g8zUjNSksFbqTiUWPWg2Bq1x8xdGUrliXFzSnUw"]
        case .github:
            ["+DiY3wvvV6TuJJhbpZisF/zLDA0zPMSvHdkr4UvCOqU", "uNiVztksCsDhcc0u9e8BujQXVUpKZIDTMczCvj3tD2s", "p2QAMXNIC1TJYWeIOttrVc98/R1BUFWu3/LiyKgUfQM"]
        }
    }

    /// The name of the option that lets a deploy key write, as the page of the host shows it.
    public var writeOption: String { self == .gitlab ? "Grant write permissions to this key" : "Allow write access" }
}

/// Where a project is: `github.com/owner/website`.
public struct Address: Equatable, Sendable {
    public let host: Host
    public let path: String

    /// Reads what a person copies from the browser or from the clone button of the host.
    public init?(_ text: String) {
        var rest = text.trimmingCharacters(in: .whitespacesAndNewlines)[...]
        let scheme = rest.range(of: "://")
        if let scheme { rest = rest[scheme.upperBound...] }
        if rest.lowercased().hasPrefix("git@") { rest = rest.dropFirst(4) }
        rest = rest.prefix { !"?#".contains($0) }
        // `git@github.com:owner/website.git`
        let end = rest.firstIndex { "/:".contains($0) } ?? rest.endIndex
        var name = rest[..<end].lowercased()
        if name.hasPrefix("www.") { name.removeFirst(4) }
        guard let host = Host(rawValue: name) else { return nil }
        var parts = rest[end...].dropFirst().split(separator: "/").map(String.init)
        // `ssh://git@github.com:22/owner/website`
        if scheme != nil, end < rest.endIndex, rest[end] == ":", let port = parts.first, Int(port) != nil { parts.removeFirst() }
        // The pages in a project: GitLab has groups in groups, and `-` before each page.
        parts = host == .github ? Array(parts.prefix(2)) : Array(parts.prefix { $0 != "-" })
        if let last = parts.last, last.hasSuffix(".git") { parts[parts.count - 1] = String(last.dropLast(4)) }
        guard parts.count >= 2,
            parts.allSatisfy({ part in
                !part.isEmpty && !part.hasPrefix("-") && !part.hasPrefix(".")
                    && part.allSatisfy { $0.isASCII && ($0.isLetter || $0.isNumber || "-_.".contains($0)) }
            })
        else { return nil }
        self.host = host
        path = parts.joined(separator: "/")
    }

    public var text: String { "\(host.rawValue)/\(path)" }

    /// The page of the host for the deploy keys of this project.
    public var keysPage: URL { URL(string: "https://\(text)" + (host == .gitlab ? "/-/settings/repository#js-deploy-keys-settings" : "/settings/keys"))! }

    public func remote(key: DeployKey) -> Remote { Remote(url: "ssh://git@\(text).git", hostFingerprints: host.fingerprints, key: key) }
}
