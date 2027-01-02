import CryptoKit
import Foundation

/// The sign-in with GitHub. A person allows the GitHub App of Mica to open some projects, and the phone then works as this person, without a key:
/// docs.github.com/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-user-access-token-for-a-github-app.
public struct GitHub: Sendable {
    /// The registration of the app at GitHub. GitHub wants the secret of an app on a phone too. Everybody can read it there, so it protects nothing:
    /// what protects the sign-in is that GitHub sends the answer to this app only, and the verifier.
    public let id: String, secret: String, slug: String
    var web = URL(string: "https://github.com")!
    var api = URL(string: "https://api.github.com")!
    /// Where GitHub sends the person back to.
    public static let scheme = "build.mica.app"
    static let callback = "\(scheme)://github"

    public init(id: String, secret: String, slug: String) { (self.id, self.secret, self.slug) = (id, secret, slug) }

    /// Another host, for the checks on this Mac.
    public func at(_ host: URL) -> GitHub {
        var copy = self
        (copy.web, copy.api) = (host, host)
        return copy
    }

    public struct Person: Decodable, Sendable {
        public let id: Int, login: String, name: String?
        /// The private address that GitHub gives each account: docs.github.com/account-and-profile/reference/email-addresses-reference.
        /// It connects a commit with the person. Some hosts, such as Vercel, refuse to build a commit of an author that GitHub does not know.
        public var mail: String { "\(id)+\(login)@users.noreply.github.com" }
    }

    /// A project that the person can change, and that the person or an organisation opened for Mica.
    public struct Project: Identifiable, Equatable, Sendable {
        public let address: Address
        public let changed: Date
        public var id: String { address.text }
        public var name: String { String(address.path.split(separator: "/")[1]) }
        public var owner: String { String(address.path.split(separator: "/")[0]) }
    }

    /// One try to sign in.
    public struct Attempt: Sendable {
        public let page: URL
        let state: String, verifier: String
    }

    // MARK: The pages for the person

    public func attempt() -> Attempt {
        let (state, verifier) = (Self.random(), Self.random())
        let page = web.appending(path: "login/oauth/authorize").appending(queryItems: [
            .init(name: "client_id", value: id), .init(name: "redirect_uri", value: Self.callback), .init(name: "state", value: state),
            .init(name: "code_challenge", value: Data(SHA256.hash(data: Data(verifier.utf8))).forAddress), .init(name: "code_challenge_method", value: "S256"),
        ])
        return Attempt(page: page, state: state, verifier: verifier)
    }

    /// Where a person chooses the projects that Mica can open. Also for the person who looks after the project.
    public var choice: URL { web.appending(path: "apps/\(slug)/installations/new") }

    private static func random() -> String {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { fatalError("No random numbers") }
        return Data(bytes).forAddress
    }

    /// The project, as the person who signed in.
    public func remote(of address: Address, token: String) -> Remote { Remote(url: web.appending(path: "\(address.path).git").absoluteString, token: token) }

    // MARK: The questions to GitHub

    /// The access for the answer that GitHub sent to the app. Nil when the person said no.
    public func token(for answer: URL, _ attempt: Attempt) async throws -> String? {
        let facts = Dictionary((URLComponents(url: answer, resolvingAgainstBaseURL: false)?.queryItems ?? []).map { ($0.name, $0.value ?? "") }) { $1 }
        guard facts["state"] == attempt.state else { throw SiteError.refused("The answer belongs to another sign-in.") }
        guard let code = facts["code"] else {
            if facts["error"] == "access_denied" { return nil }
            throw SiteError.refused(facts["error_description"] ?? facts["error"] ?? "GitHub sent no code.")
        }
        struct Answer: Decodable { let accessToken: String?, errorDescription: String? }
        var ask = URLRequest(url: web.appending(path: "login/oauth/access_token"))
        ask.httpMethod = "POST"
        var form = URLComponents()
        form.queryItems = ["client_id": id, "client_secret": secret, "code": code, "redirect_uri": Self.callback, "code_verifier": attempt.verifier].map {
            .init(name: $0, value: $1)
        }
        // A plus means a space in a form.
        ask.httpBody = Data((form.percentEncodedQuery ?? "").replacingOccurrences(of: "+", with: "%2B").utf8)
        ask.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
        let found: Answer = try await read(ask)
        guard let token = found.accessToken else { throw SiteError.refused(found.errorDescription ?? "GitHub gave no access.") }
        return token
    }

    public func person(_ token: String) async throws -> Person { try await read(request("user", token)) }

    /// The newest first.
    public func projects(_ token: String) async throws -> [Project] {
        struct Installations: Decodable {
            struct One: Decodable { let id: Int }
            let installations: [One]
        }
        struct Repositories: Decodable {
            struct One: Decodable {
                struct Rights: Decodable { let push: Bool }
                let fullName: String, pushedAt: Date?, archived: Bool?, permissions: Rights?
            }
            let repositories: [One]
        }
        let places = try await all { page in try await (read(request("user/installations", token, page)) as Installations).installations }
        let found = try await withThrowingTaskGroup(of: [Repositories.One].self) { group in
            for place in places {
                group.addTask {
                    try await all { page in
                        try await (read(request("user/installations/\(place.id)/repositories", token, page)) as Repositories).repositories
                    }
                }
            }
            return try await group.reduce(into: []) { $0 += $1 }
        }
        return found.filter { $0.permissions?.push == true && $0.archived != true }
            .compactMap { one in Address("github.com/\(one.fullName)").map { Project(address: $0, changed: one.pushedAt ?? .distantPast) } }
            .sorted { ($1.changed, $0.id) < ($0.changed, $1.id) }
    }

    /// Takes the access of this phone back.
    public func signOut(_ token: String) async throws {
        var ask = URLRequest(url: api.appending(path: "applications/\(id)/token"))
        ask.httpMethod = "DELETE"
        ask.httpBody = try JSONEncoder().encode(["access_token": token])
        ask.setValue("Basic " + Data("\(id):\(secret)".utf8).base64EncodedString(), forHTTPHeaderField: "Authorization")
        _ = try await data(ask)
    }

    private static let size = 100
    private func all<One>(_ page: (Int) async throws -> [One]) async throws -> [One] {
        var found: [One] = []
        // Nobody chooses from more than some thousand projects.
        for number in 1...50 {
            let some = try await page(number)
            found += some
            if some.count < Self.size { break }
        }
        return found
    }

    private func request(_ path: String, _ token: String, _ page: Int? = nil) -> URLRequest {
        var url = api.appending(path: path)
        if let page { url.append(queryItems: [.init(name: "per_page", value: "\(Self.size)"), .init(name: "page", value: "\(page)")]) }
        var ask = URLRequest(url: url)
        ask.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        ask.setValue("2022-11-28", forHTTPHeaderField: "X-GitHub-Api-Version")
        return ask
    }

    private func read<Answer: Decodable>(_ ask: URLRequest) async throws -> Answer {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        let text = try await data(ask)
        do { return try decoder.decode(Answer.self, from: text) } catch { throw SiteError.offline("The answer of GitHub cannot be read.") }
    }

    private static let session = URLSession(configuration: .ephemeral)
    private func data(_ ask: URLRequest) async throws -> Data {
        var ask = ask
        ask.setValue("application/json", forHTTPHeaderField: "Accept")
        ask.setValue("Mica", forHTTPHeaderField: "User-Agent")
        let (text, answer): (Data, URLResponse)
        do { (text, answer) = try await Self.session.data(for: ask) } catch let error as URLError where error.code != .cancelled {
            throw SiteError.offline(error.localizedDescription)
        }
        let code = (answer as? HTTPURLResponse)?.statusCode ?? 0
        guard !(200..<300).contains(code) else { return text }
        let said = (try? JSONSerialization.jsonObject(with: text) as? [String: Any])?["message"] as? String
        let words = "\(said ?? HTTPURLResponse.localizedString(forStatusCode: code)) (\(code))"
        throw code == 401 ? SiteError.signedOut(words) : code == 429 || code >= 500 ? .offline(words) : .refused(words)
    }
}

extension Data {
    /// Base64 that an address can have: RFC 4648, part 5.
    fileprivate var forAddress: String {
        base64EncodedString().replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_").trimmingCharacters(in: ["="])
    }
}
