import Foundation
import MicaGit

/// Whether the website shows what this phone published last. A build of the website says in its `mica.json` which commit it has.
public enum Live: Equatable, Sendable {
    /// The website still shows an older state.
    case building
    /// That takes too long: the build can have failed.
    case late
    case shown(Date)
}

/// The last thing that this phone sent, until the website shows it. In a file, because iOS can end the app before.
struct Sent: Codable, Equatable {
    enum State: String, Codable {
        /// The website does not say it: it has no file, or there was no answer yet.
        case unknown
        case building, late, shown
    }
    let commit: String, date: Date
    var state = State.unknown
    var shown: Date?

    /// A build of a large website can take a few minutes, and it can wait for others.
    static let patience: TimeInterval = 20 * 60

    var live: Live? {
        switch state {
        case .building: .building
        case .late: .late
        case .shown: shown.map(Live.shown)
        case .unknown: nil
        }
    }
}

extension Workspace {
    private var sentFile: URL { folder.appending(path: ".git/mica-sent.json") }

    func readSent() { sent = (try? Data(contentsOf: sentFile)).flatMap { try? JSONDecoder().decode(Sent.self, from: $0) } }

    func keepSent(_ new: Sent) {
        guard new != sent else { return }
        sent = new
        try? JSONEncoder().encode(new).write(to: sentFile, options: .atomic)
    }

    /// The website does not show the last change yet, and it can still come: a reason to look again while the app is not on the screen.
    public var isExpected: Bool { page != nil && sent?.state == .building }

    /// Looks at the website once. True when another look can bring news.
    @discardableResult
    public func look() async -> Bool {
        guard let page, let now = sent, now.state != .shown else { return false }
        let answer = await BuiltCommit.find(at: page)
        // A newer publish, or another address, while the answer was on its way.
        guard now == sent, page == self.page else { return true }
        let isLate = Date.now.timeIntervalSince(now.date) > Sent.patience
        var new = now
        switch answer {
        case .unreachable:
            // Nothing is sure without an answer.
            if isLate, now.state == .building { new.state = .unknown }
            keepSent(new)
            return true
        case .none: new.state = .unknown
        case .commit(let built):
            if await isShown(now.commit, in: built) {
                (new.state, new.shown) = (.shown, .now)
            } else {
                new.state = isLate ? .late : .building
            }
            guard now == sent else { return true }
        }
        keepSent(new)
        return new.state == .building || new.state == .late
    }

    private func isShown(_ mine: String, in built: String) async -> Bool {
        if let answer = try? await repository.has(mine, in: built) { return answer }
        // Somebody else published since, and this phone does not have that yet. Or the website is older than the clone: one question is enough.
        guard asksAbout != built else { return false }
        asksAbout = built
        guard (try? await network.fetch()) != nil else {
            asksAbout = nil
            return false
        }
        return (try? await repository.has(mine, in: built)) ?? false
    }

    /// Looks again and again until the website shows the change: often at first, and for an hour at most. The next look at the app starts it again.
    public func watch() {
        watching?.cancel()
        guard page != nil, let sent, sent.state != .shown else { return }
        watching = Task { [weak self] in
            let start = Date.now
            while !Task.isCancelled, await self?.look() == true {
                let time = Date.now.timeIntervalSince(start)
                guard time < 3600 else { return }
                try? await Task.sleep(for: .seconds(time < 300 ? 8 : 30))
            }
        }
    }
}

/// The file that `micaPreview()` of `@micacms/astro` adds to each build.
enum BuiltCommit: Equatable {
    case commit(String)
    /// The website has no such file: an older Mica built it, or it needs a password.
    case none
    case unreachable

    /// Beside the first page, or at the root when the address names another page.
    static func places(at page: URL) -> [URL] {
        let beside = page.appending(path: "mica.json")
        guard let root = URL(string: "/mica.json", relativeTo: page)?.absoluteURL, root != beside else { return [beside] }
        return [beside, root]
    }

    static func find(at page: URL) async -> BuiltCommit {
        for place in places(at: page) {
            let answer = await read(place)
            if answer != .none { return answer }
        }
        return .none
    }

    private static func read(_ place: URL) async -> BuiltCommit {
        // A server between the phone and the website can keep the file for a while. It does not know this address.
        var request = URLRequest(url: place.appending(queryItems: [URLQueryItem(name: "at", value: "\(Int(Date.now.timeIntervalSince1970))")]))
        request.cachePolicy = .reloadIgnoringLocalAndRemoteCacheData
        request.timeoutInterval = 15
        guard let (data, answer) = try? await URLSession.shared.data(for: request), let status = (answer as? HTTPURLResponse)?.statusCode, status < 500 else {
            return .unreachable
        }
        guard status == 200, data.count < 10_000, let file = try? JSONDecoder().decode([String: String].self, from: data), let commit = file["commit"],
            commit.wholeMatch(of: #/[0-9a-f]{40}/#) != nil
        else { return .none }
        return .commit(commit)
    }
}
