import MicaContent
import Observation
import SwiftUI
import WebKit

/// Makes the pages of the website on this phone, with its own templates. A web view that nobody sees runs them, without a network.
/// The templates can keep what they read, so each change of the content gets a renderer that has made no page yet. One is always ready.
@MainActor @Observable
final class PreviewEngine {
    enum State: Equatable {
        case starting
        case ready
        case failed(String)
    }
    /// What a person waits for. Work that nobody asked for has no step.
    enum Step { case reading, starting, making, changing }
    private(set) var state = State.starting
    var step: Step?
    /// The page with this path comes again without a sign.
    @ObservationIgnored var quiet: String?
    /// Counts the changes of the content that the pages show.
    private(set) var version = 0
    /// The templates are for another model than the one of the website.
    private(set) var isOld = false
    /// The paths of the fields of each collection and singleton.
    private(set) var models: [String: [String]] = [:]
    /// How long the last steps took, for a person who tests.
    private(set) var times: [String] = []

    /// The web views must be on the screen, or iOS puts them to sleep.
    let stage = UIView()
    @ObservationIgnored private(set) var source: PreviewSource?
    @ObservationIgnored private var content: PreviewContent?
    @ObservationIgnored private var now: PreviewRenderer?
    @ObservationIgnored private var next: PreviewRenderer?
    @ObservationIgnored private var nextContent: PreviewContent?
    @ObservationIgnored private var preparing: Task<Void, Never>?
    @ObservationIgnored private var pages: [String: Task<PreviewPage, Error>] = [:]
    @ObservationIgnored private var refreshing: Task<Bool, Never>?

    /// Starts with the templates that are on this phone. When others run already, they make the pages until the new ones are ready.
    func start(_ source: PreviewSource, schema: String) async {
        let isFirst = now == nil
        if isFirst { (self.source, state, step) = (source, .starting, .reading) }
        do {
            let begin = Date.now
            let content = await Task.detached { source.read(after: nil) }.value
            if isFirst { step = .starting }
            let renderer = try await PreviewRenderer.open(source, content, on: stage)
            models = try await renderer.models()
            stop()
            (self.source, self.content, now, isOld) = (source, content, renderer, !source.bundle.fits(schema))
            note("Start", begin)
            // Somebody asks for a page next.
            state = .ready
            if isFirst { step = .making }
            version += 1
        } catch { if isFirst { (state, step) = (.failed(error.localizedDescription), nil) } }
    }

    func stop() {
        preparing?.cancel()
        now?.close()
        next?.close()
        (now, next, nextContent, preparing, pages) = (nil, nil, nil, nil, [:])
    }

    /// Reads what changed. True when the pages are other ones now.
    /// `all`: also without a change of the content, such as after a photo came from the host.
    func refresh(all: Bool = false) async -> Bool {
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
        let fresh = await Task.detached { source.read(after: old) }.value
        let begin = Date.now
        guard all || !fresh.changes(since: old).isEmpty || fresh.hasOtherFiles(than: old) else { return false }
        if !all { step = .changing }
        await preparing?.value
        do {
            var renderer: PreviewRenderer
            if let next, let known = nextContent, !fresh.hasOtherFiles(than: known) {
                renderer = next
                self.next = nil
                try await renderer.change(fresh.changes(since: known))
            } else {
                next?.close()
                next = nil
                renderer = try await PreviewRenderer.open(source, fresh, on: stage)
            }
            let last = now
            (now, content, pages) = (renderer, fresh, [:])
            last?.close()
            note("Change", begin)
            if !all { step = .making }
            version += 1
            return true
        } catch {
            (state, step) = (.failed(error.localizedDescription), nil)
            return false
        }
    }

    /// Gets a renderer ready for the next change, when the page is on the screen.
    func prepare() {
        guard next == nil, preparing == nil, let source, let content else { return }
        preparing = Task { [stage] in
            defer { preparing = nil }
            try? await Task.sleep(for: .milliseconds(400))
            guard !Task.isCancelled, let renderer = try? await PreviewRenderer.open(source, content, on: stage) else { return }
            if Task.isCancelled { renderer.close() } else { (next, nextContent) = (renderer, content) }
        }
    }

    /// A page of the website. The same one is ready at once until the content changes.
    func page(_ path: String) async throws -> PreviewPage {
        if let page = pages[path] { return try await page.value }
        guard let now else { throw PreviewProblem.missing }
        let task = Task {
            let begin = Date.now
            // A file that a page needs, such as a picture that a template draws, is no page.
            let isPage = (path as NSString).pathExtension.isEmpty
            if isPage {
                if quiet != path { step = .making }
                quiet = nil
            }
            defer { if isPage { step = nil } }
            let page = try await now.page(path)
            note(path, begin)
            return page
        }
        pages[path] = task
        do { return try await task.value } catch {
            pages[path] = nil
            throw error
        }
    }

    /// The documents that the page of this path can belong to.
    func documents(at path: String) async -> [PreviewRenderer.Document] { (try? await now?.documents(at: path)) ?? [] }

    /// The photos that the templates wanted for the last page and that are only on the host.
    func missing() async -> [String] { (try? await now?.missing()) ?? [] }

    private func note(_ what: String, _ begin: Date) {
        times.append("\(what): \(Int(Date.now.timeIntervalSince(begin) * 1000)) ms")
        times = times.suffix(30)
        #if DEBUG
            print("PREVIEW", times.last!)
        #endif
    }
}

struct PreviewPage: Sendable {
    let status: Int, type: String, data: Data
}

/// One run of the templates, with one state of the content.
@MainActor
final class PreviewRenderer: NSObject, WKNavigationDelegate {
    struct Document: Decodable, Equatable { let document: String, id: String?, locale: String? }

    private let files: RendererFiles
    private let web: WKWebView
    private var loaded: CheckedContinuation<Void, Error>?

    static func open(_ source: PreviewSource, _ content: PreviewContent, on stage: UIView) async throws -> PreviewRenderer {
        let start = try await Task.detached { try source.start(content) }.value
        let renderer = PreviewRenderer(source, start, on: stage)
        try await renderer.load(source.bundle.manifest.entry)
        return renderer
    }

    private init(_ source: PreviewSource, _ start: Data, on stage: UIView) {
        files = RendererFiles(source, start)
        let setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(files, forURLScheme: PreviewAddress.scheme)
        setup.websiteDataStore = .nonPersistent()
        setup.suppressesIncrementalRendering = true
        web = WKWebView(frame: CGRect(x: 0, y: 0, width: 8, height: 8), configuration: setup)
        web.isUserInteractionEnabled = false
        web.accessibilityElementsHidden = true
        #if DEBUG
            web.isInspectable = true
        #endif
        super.init()
        web.navigationDelegate = self
        stage.addSubview(web)
    }

    func close() {
        web.stopLoading()
        web.removeFromSuperview()
    }

    private func load(_ entry: String) async throws {
        try await withCheckedThrowingContinuation {
            loaded = $0
            web.load(URLRequest(url: PreviewAddress.url("/__start")))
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

    func missing() async throws -> [String] { try await run("return micaHost.takeMissing()", [:]) as? [String] ?? [] }

    func models() async throws -> [String: [String]] { try await run("return pages.models", [:]) as? [String: [String]] ?? [:] }

    func documents(at path: String) async throws -> [Document] {
        let text = try await run("return JSON.stringify(pages.documentsAt(path))", ["path": path]) as? String ?? "[]"
        return try JSONDecoder().decode([Document].self, from: Data(text.utf8))
    }

    private func run(_ script: String, _ values: [String: Any]) async throws -> Any? {
        do { return try await web.callAsyncJavaScript(script, arguments: values, contentWorld: .page) } catch let error as NSError {
            // What the template said, and not only that something went wrong.
            throw PreviewProblem.broken(error.userInfo["WKJavaScriptExceptionMessage"] as? String ?? error.localizedDescription)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { end(.success(())) }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: any Error) { end(.failure(error)) }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) { end(.failure(error)) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { end(.failure(PreviewProblem.broken("iOS ended the renderer"))) }

    private func end(_ result: Result<Void, Error>) {
        loaded?.resume(with: result)
        loaded = nil
    }
}

enum PreviewAddress {
    static let scheme = "mica-preview"
    static func url(_ path: String) -> URL { URL(string: "\(scheme)://site\(path)") ?? URL(string: "\(scheme)://site/")! }
}
