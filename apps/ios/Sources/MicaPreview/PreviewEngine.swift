import MicaContent
import Observation
import WebKit

#if canImport(UIKit)
    import UIKit
    public typealias PreviewStage = UIView
#else
    import AppKit
    public typealias PreviewStage = NSView
#endif

/// Makes the pages of the website on this device, with its own templates. A web view that nobody sees runs them, without a network.
/// The templates can keep what they read, so each change of the content gets a renderer that has made no page yet. One is always ready.
@MainActor @Observable
public final class PreviewEngine {
    public enum State: Equatable {
        case starting
        case ready
        case failed(PreviewProblem)
    }
    /// What a person waits for. Work that nobody asked for has no step.
    public enum Step { case reading, starting, making, changing }
    public private(set) var state = State.starting
    public var step: Step?
    /// Why the pages do not show the last change. They show the content before it, and the next change tries again.
    public private(set) var trouble: PreviewProblem?
    /// The page with this path comes again without a sign.
    @ObservationIgnored public var quiet: String?
    /// Counts the changes of the content that the pages show.
    public private(set) var version = 0
    /// The templates are for another model than the one of the website.
    public private(set) var isOld = false
    /// The paths of the fields of each collection and singleton.
    public private(set) var models: [String: [String]] = [:]
    /// How long the last steps took, for a person who tests.
    public private(set) var times: [String] = []

    /// The web views must be on the screen, or iOS puts them to sleep.
    public let stage = PreviewStage()
    @ObservationIgnored public private(set) var source: PreviewSource?
    /// What `now` and `next` have.
    @ObservationIgnored private var content: PreviewContent?
    @ObservationIgnored private var now: PreviewRenderer?
    @ObservationIgnored private var next: PreviewRenderer?
    @ObservationIgnored private var preparing: Task<Void, Never>?
    @ObservationIgnored private var opening: Task<PreviewRenderer, Error>?
    @ObservationIgnored private var pages: [String: Task<PreviewPage, Error>] = [:]
    @ObservationIgnored private var refreshing: Task<Bool, Never>?
    /// Counts the starts and the ends: work from before must not come back.
    @ObservationIgnored private var run = 0

    public init() {}

    /// Starts with the templates that are on this device. When others run already, they make the pages until the new ones are ready.
    public func start(_ source: PreviewSource, schema: String) async {
        let isFirst = now == nil
        if isFirst { (self.source, state, step) = (source, .starting, .reading) }
        let mine = run
        do {
            let begin = Date.now
            let content = await Task.detached { source.read(after: nil) }.value
            if isFirst { step = .starting }
            let renderer = try await open(source, content)
            let models = try await renderer.models()
            guard run == mine else { return renderer.close() }
            stop()
            (self.source, self.content, now, self.models, isOld) = (source, content, renderer, models, !source.bundle.fits(schema))
            note("Start", begin)
            // Somebody asks for a page next.
            state = .ready
            if isFirst { step = .making }
            version += 1
        } catch { if isFirst, run == mine { (state, step) = (.failed(PreviewProblem(error)), nil) } }
    }

    public func stop() {
        run += 1
        preparing?.cancel()
        opening?.cancel()
        now?.close()
        next?.close()
        (now, next, content, preparing, opening, pages) = (nil, nil, nil, nil, nil, [:])
        (state, trouble) = (.starting, nil)
    }

    /// The device needs memory: the next change then takes longer.
    public func freeMemory() {
        preparing?.cancel()
        next?.close()
        (next, preparing) = (nil, nil)
    }

    /// Reads what changed. True when the pages are other ones now.
    /// `all`: also without a change of the content, such as after a photo came from the host.
    public func refresh(all: Bool = false) async -> Bool {
        let before = refreshing
        let task = Task { () -> Bool in
            _ = await before?.value
            return await change(all: all)
        }
        refreshing = task
        return await task.value
    }

    private func change(all: Bool) async -> Bool {
        guard let source, let old = content, state == .ready else { return false }
        let mine = run
        let fresh = await Task.detached { source.read(after: old) }.value
        guard run == mine else { return false }
        let begin = Date.now
        let hasOtherFiles = fresh.hasOtherFiles(than: old)
        guard all || hasOtherFiles || !fresh.changes(since: old).isEmpty else {
            trouble = nil
            return false
        }
        if !all { step = .changing }
        await preparing?.value
        do {
            var renderer: PreviewRenderer?
            let spare = next
            next = nil
            if let spare, !all, !hasOtherFiles, (try? await spare.change(fresh.changes(since: old))) != nil { renderer = spare } else { spare?.close() }
            let ready = if let renderer { renderer } else { try await open(source, fresh) }
            guard run == mine else {
                ready.close()
                return false
            }
            opening?.cancel()
            now?.close()
            (now, content, pages, opening, trouble) = (ready, fresh, [:], nil, nil)
            note("Change", begin)
            if !all { step = .making }
            version += 1
            return true
        } catch {
            if run == mine { (trouble, step) = (PreviewProblem(error), nil) }
            return false
        }
    }

    /// Gets a renderer ready for the next change, when the page is on the screen.
    public func prepare() {
        guard next == nil, preparing == nil, let source, let content else { return }
        preparing = Task {
            try? await Task.sleep(for: .milliseconds(400))
            guard !Task.isCancelled else { return }
            let renderer = try? await open(source, content)
            // Who cancelled it has another one by now, or none.
            if Task.isCancelled { renderer?.close() } else { (next, preparing) = (renderer, nil) }
        }
    }

    private func open(_ source: PreviewSource, _ content: PreviewContent) async throws -> PreviewRenderer {
        try await PreviewRenderer.open(source, content, on: stage) { [weak self] in self?.ended($0) }
    }

    /// iOS ends a web view when it needs the memory, mostly while the app is in the background.
    private func ended(_ renderer: PreviewRenderer) {
        renderer.close()
        if renderer === next { next = nil }
        if renderer === now { now = nil }
    }

    /// The renderer of now. When iOS ended it, the one for the next change takes its place, or a new one starts.
    private func renderer() async throws -> PreviewRenderer {
        if let now { return now }
        if let next {
            (now, self.next) = (next, nil)
            return next
        }
        if let opening { return try await opening.value }
        guard let source, let content else { throw PreviewProblem.missing }
        let task = Task {
            let renderer = try await open(source, content)
            guard !Task.isCancelled else {
                renderer.close()
                throw CancellationError()
            }
            (now, opening) = (renderer, nil)
            return renderer
        }
        opening = task
        do { return try await task.value } catch {
            if opening == task { opening = nil }
            // A change came in the meantime, with a renderer of its own.
            if let now { return now }
            throw error
        }
    }

    /// A page of the website. The same one is ready at once until the content changes.
    public func page(_ path: String) async throws -> PreviewPage {
        if let page = pages[path] { return try await page.value }
        let task = Task {
            let begin = Date.now
            // A file that a page needs, such as a picture that a template draws, is no page.
            let isPage = (path as NSString).pathExtension.isEmpty
            if isPage {
                if quiet != path { step = .making }
                quiet = nil
            }
            defer { if isPage { step = nil } }
            let page = try await make(path)
            note(path, begin)
            return page
        }
        pages[path] = task
        do { return try await task.value } catch {
            if pages[path] == task { pages[path] = nil }
            throw error
        }
    }

    /// The path itself, or the nearest one above it that is a page: a template can give an entry no page of its own, such as one without a text.
    public func nearestPage(to path: String) async -> String {
        var one = path
        while one != "/" {
            // A page with an error is a page: its message must show.
            guard let status = try? await page(one).status else { return path }
            if status != 404 { return one }
            let above = one.split(separator: "/").dropLast().joined(separator: "/")
            one = above.isEmpty ? "/" : "/\(above)" + (path.hasSuffix("/") ? "/" : "")
        }
        return one
    }

    private func make(_ path: String) async throws -> PreviewPage {
        let first = try await renderer()
        do { return try await first.page(path) } catch PreviewProblem.slow {
            // Another try takes as long. The other pages get a new renderer.
            ended(first)
            throw PreviewProblem.slow
        } catch {
            // A template with an error has it again. Only a renderer that is gone gets a second try.
            if await first.works() { throw error }
            ended(first)
            return try await renderer().page(path)
        }
    }

    /// The documents that the page of this path can belong to.
    public func documents(at path: String) async -> [PreviewRenderer.Document] { (try? await renderer().documents(at: path)) ?? [] }

    /// The photos that the templates wanted for the last page and that are only on the host.
    public func missing() async -> [String] { (try? await now?.missing()) ?? [] }

    private func note(_ what: String, _ begin: Date) {
        times.append("\(what): \(Int(Date.now.timeIntervalSince(begin) * 1000)) ms")
        times = times.suffix(30)
    }
}

public struct PreviewPage: Sendable {
    public let status: Int, type: String, data: Data
}

/// One run of the templates, with one state of the content.
@MainActor
public final class PreviewRenderer: NSObject, WKNavigationDelegate {
    public struct Document: Decodable, Equatable { public let document: String, id: String?, locale: String? }

    private let files: RendererFiles
    private let web: WKWebView
    private let gone: (PreviewRenderer) -> Void
    private var loaded: CheckedContinuation<Void, Error>?
    /// The scripts that gave no answer yet.
    private var waiting: [Int: CheckedContinuation<Answer, Error>] = [:]
    private var count = 0
    private var isClosed = false
    /// How many seconds a script can take. The slowest pages of a large website take three on a phone.
    public static var patience = 30

    static func open(
        _ source: PreviewSource, _ content: PreviewContent, on stage: PreviewStage, gone: @escaping (PreviewRenderer) -> Void
    ) async throws -> PreviewRenderer {
        let start = try await Task.detached { try source.start(content) }.value
        let renderer = PreviewRenderer(source, start, on: stage, gone)
        do { try await renderer.load(source.bundle.manifest.entry) } catch {
            renderer.close()
            throw error
        }
        return renderer
    }

    private init(_ source: PreviewSource, _ start: Data, on stage: PreviewStage, _ gone: @escaping (PreviewRenderer) -> Void) {
        files = RendererFiles(source, start)
        self.gone = gone
        let setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(files, forURLScheme: PreviewAddress.scheme)
        setup.websiteDataStore = .nonPersistent()
        setup.suppressesIncrementalRendering = true
        setup.closeWebRTC()
        web = WKWebView(frame: CGRect(x: 0, y: 0, width: 8, height: 8), configuration: setup)
        #if canImport(UIKit)
            web.isUserInteractionEnabled = false
            web.accessibilityElementsHidden = true
        #endif
        #if DEBUG
            web.isInspectable = true
        #endif
        super.init()
        web.navigationDelegate = self
        stage.addSubview(web)
    }

    /// Nobody waits for it any more, also not for a template that never ends. WebKit ends the process of a web view that is gone.
    func close() {
        isClosed = true
        web.stopLoading()
        web.removeFromSuperview()
        end(.failure(CancellationError()))
        for id in waiting.keys { answer(id, .failure(PreviewProblem.broken("The renderer ended"))) }
    }

    private func load(_ entry: String) async throws {
        try await withCheckedThrowingContinuation {
            loaded = $0
            web.load(URLRequest(url: RendererFiles.start))
        }
        _ = try await run(
            """
            window.pages = await import("/__server/" + entry);
            const content = await (await fetch("/__content")).json();
            micaHost.know(content);
            await pages.open(content);
            """, ["entry": entry])
        files.forgetStart()
    }

    func change(_ texts: [String: String?]) async throws {
        _ = try await run("micaHost.change(changes); await pages.change(changes)", ["changes": texts.mapValues { $0 as Any? ?? NSNull() }])
    }

    func page(_ path: String) async throws -> PreviewPage {
        let answer = try await run("const page = await pages.render(path); return [page.status, page.type, page.text, page.base64 ?? null]", ["path": path])
        guard let all = answer as? [Any], all.count == 4, let status = all[0] as? Int, let type = all[1] as? String, let text = all[2] as? String else {
            throw PreviewProblem.broken(path)
        }
        if status >= 500, text.isEmpty { throw PreviewProblem.broken(path) }
        return PreviewPage(status: status, type: type, data: (all[3] as? String).flatMap { Data(base64Encoded: $0) } ?? Data(text.utf8))
    }

    /// False when its process is gone.
    func works() async -> Bool { (try? await run("return typeof pages", [:])) as? String == "object" }

    func missing() async throws -> [String] { try await run("return micaHost.takeMissing()", [:]) as? [String] ?? [] }

    func models() async throws -> [String: [String]] { try await run("return pages.models", [:]) as? [String: [String]] ?? [:] }

    func documents(at path: String) async throws -> [Document] {
        let text = try await run("return JSON.stringify(pages.documentsAt(path))", ["path": path]) as? String ?? "[]"
        return try JSONDecoder().decode([Document].self, from: Data(text.utf8))
    }

    /// What a script gives: texts, numbers and lists that WebKit made only for this answer.
    private struct Answer: @unchecked Sendable { let value: Any? }

    private func run(_ script: String, _ values: [String: Any]) async throws -> Any? {
        guard !isClosed else { throw PreviewProblem.broken("The renderer ended") }
        count += 1
        let id = count
        let limit = Task { [weak self] in
            // Second by second: the time while the app sleeps in the background does not count.
            for _ in 0..<Self.patience { try await Task.sleep(for: .seconds(1)) }
            self?.answer(id, .failure(PreviewProblem.slow))
        }
        defer { limit.cancel() }
        let answer = try await withCheckedThrowingContinuation {
            waiting[id] = $0
            web.callAsyncJavaScript(script, arguments: values, in: nil, in: .page) { [weak self] in
                // What the template said, and not only that something went wrong.
                self?.answer(
                    id,
                    $0.map { Answer(value: $0) }.mapError {
                        PreviewProblem.broken(($0 as NSError).userInfo["WKJavaScriptExceptionMessage"] as? String ?? $0.localizedDescription)
                    })
            }
        }
        return answer.value
    }

    private func answer(_ id: Int, _ result: Result<Answer, Error>) { waiting.removeValue(forKey: id)?.resume(with: result) }

    /// The templates stay on their own page: another address could carry the content away.
    public func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        action.request.url == RendererFiles.start ? .allow : .cancel
    }
    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { end(.success(())) }
    public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) { end(.failure(error)) }
    public func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) { end(.failure(error)) }
    public func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        end(.failure(PreviewProblem.broken("iOS ended the renderer")))
        gone(self)
    }

    private func end(_ result: Result<Void, Error>) {
        loaded?.resume(with: result)
        loaded = nil
    }
}

public enum PreviewAddress {
    public static let scheme = "mica-preview"
    public static func url(_ path: String) -> URL { URL(string: "\(scheme)://site\(path)") ?? URL(string: "\(scheme)://site/")! }
}
