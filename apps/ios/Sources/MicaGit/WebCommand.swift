import Foundation

/// One command on the Git host, whichever way it takes. Each call waits for the host, so it blocks the thread.
protocol HostCommand: AnyObject {
    /// Puts what is there into `buffer`. Gives 0 at the end.
    func read(into buffer: UnsafeMutableRawBufferPointer) throws -> Int
    func write(_ bytes: UnsafeRawBufferPointer) throws
    /// What the command said about an error so far.
    var complaint: String { get }
    func stop()
}

extension SecureShell: HostCommand {}

/// One command on the Git host over HTTPS, for a person who signed in: git-scm.com/docs/http-protocol.
/// The host gets all of the question in one request, and then answers.
final class WebCommand: NSObject, HostCommand, URLSessionDataDelegate, @unchecked Sendable {
    /// So much waits here for a reader. Then the host waits.
    private static let most = 4 << 20
    /// One session for all commands, so that the second one uses the connection of the first.
    private static let session = URLSession(
        configuration: {
            let all = URLSessionConfiguration.ephemeral
            all.httpShouldSetCookies = false
            all.requestCachePolicy = .reloadIgnoringLocalCacheData
            return all
        }())

    private let lock = NSCondition()
    private var data = Data()
    /// What the host says about an error.
    private var words = Data()
    private var status: Int?
    private var isPaused = false
    private var isOver = false
    private var problem: SiteError?
    private var out = 0
    private var told = 0

    private var request: URLRequest
    private let service: String
    /// The kind of an answer from Git. A page for people, such as the one of a public network, has another one.
    private let kind: String
    private var task: URLSessionTask?
    /// The question can be a whole photo, so it is a file.
    private let question = FileManager.default.temporaryDirectory.appending(path: "mica-\(UUID().uuidString)")
    private var pen: FileHandle?
    private var size = 0
    /// Hears how much of the question is out, on the thread that reads.
    private let report: (_ sent: Int, _ all: Int) -> Void

    /// `asks`: Git wants to know which branches there are. Each other command has a question.
    init(at address: String, _ remote: Remote, _ service: String, asks: Bool, report: @escaping (Int, Int) -> Void) throws {
        guard let url = URL(string: "\(address)/\(asks ? "info/refs?service=" : "")\(service)"), let access = remote.authorization, url.isSafe else {
            throw SiteError.refused("The address of the project is not a safe web address.")
        }
        self.service = service
        self.report = report
        kind = "application/x-\(service)-\(asks ? "advertisement" : "result")"
        request = URLRequest(url: url, timeoutInterval: Site.patience.answer)
        super.init()
        request.setValue(access, forHTTPHeaderField: "Authorization")
        // GitHub sends another program to its page for people.
        request.setValue("git/2.0 (Mica)", forHTTPHeaderField: "User-Agent")
        request.setValue(kind, forHTTPHeaderField: "Accept")
        guard !asks else { return }
        request.httpMethod = "POST"
        request.setValue("application/x-\(service)-request", forHTTPHeaderField: "Content-Type")
        FileManager.default.createFile(atPath: question.path, contents: nil)
        pen = try FileHandle(forWritingTo: question)
    }

    deinit { try? FileManager.default.removeItem(at: question) }

    // MARK: Calls that wait

    func write(_ bytes: UnsafeRawBufferPointer) throws {
        guard let pen else { throw SiteError.offline("The question is complete.") }
        try pen.write(contentsOf: Data(bytes))
        size += bytes.count
    }

    func read(into buffer: UnsafeMutableRawBufferPointer) throws -> Int {
        try start()
        lock.lock()
        defer { lock.unlock() }
        // The session has the time limit.
        while data.isEmpty, !isOver {
            if out > told {
                let sent = out
                told = sent
                lock.unlock()
                report(sent, size)
                lock.lock()
            } else {
                lock.wait()
            }
        }
        if data.isEmpty, let problem { throw problem }
        let count = min(data.count, buffer.count)
        data.copyBytes(to: buffer, count: count)
        data = data.count == count ? Data() : data.dropFirst(count)
        if isPaused, data.count < Self.most / 2 {
            isPaused = false
            task?.resume()
        }
        return count
    }

    /// Nothing: a problem has all words of the host.
    var complaint: String { "" }

    func stop() { task?.cancel() }

    private func start() throws {
        guard task == nil else { return }
        try pen?.close()
        let new = pen == nil ? Self.session.dataTask(with: request) : Self.session.uploadTask(with: request, fromFile: question)
        pen = nil
        task = new
        new.delegate = self
        new.resume()
    }

    // MARK: News from the host, on the thread of the session

    @discardableResult
    private func change<Result>(_ action: () -> Result) -> Result {
        lock.lock()
        defer {
            lock.broadcast()
            lock.unlock()
        }
        return action()
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didSendBodyData: Int64, totalBytesSent: Int64, totalBytesExpectedToSend: Int64) {
        change { out = Int(totalBytesSent) }
    }

    // Without `async`: that needs a thread of the tasks, and they can all wait in `read`.
    func urlSession(
        _ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
        completionHandler: @escaping (URLSession.ResponseDisposition) -> Void
    ) {
        let answer = response as? HTTPURLResponse
        change { status = answer?.statusCode == 200 && answer?.mimeType != kind ? -1 : answer?.statusCode }
        completionHandler(.allow)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive part: Data) {
        change {
            guard status == 200 else { return words.append(part.prefix(max(0, 1 << 16 - words.count))) }
            data.append(part)
            if data.count >= Self.most, !isPaused {
                isPaused = true
                dataTask.suspend()
            }
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        change {
            problem = error.map { .offline($0.localizedDescription) } ?? (status == 200 ? nil : refusal)
            isOver = true
        }
    }

    /// The access goes to the host that a person signed in to, and not to another one.
    func urlSession(
        _ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest: URLRequest
    ) async -> URLRequest? { newRequest.url?.host() == request.url?.host() && newRequest.url?.isSafe == true ? newRequest : nil }

    private var refusal: SiteError {
        let code = status ?? 0
        let text = code == -1 ? "The network shows a page of its own." : String(decoding: words, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
        // A page for people says nothing here.
        let words = "\(text.isEmpty || text.hasPrefix("<") ? HTTPURLResponse.localizedString(forStatusCode: code) : text) (\(code))"
        switch code {
        case 401: return .signedOut(words)
        case 403: return service == "git-receive-pack" ? .readOnly(words) : .refused(words)
        case -1, 0, 408, 429, 500...: return .offline(code == -1 ? text : words)
        default: return .refused(words)
        }
    }
}

extension URL {
    /// An address without encryption is for the check on this Mac.
    var isSafe: Bool { scheme == "https" || scheme == "http" && host() == "127.0.0.1" }
}
