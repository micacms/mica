import MicaContent
import WebKit

/// Answers the requests of a web view from the app. WebKit accepts no answer to a request that it stopped, so this knows the open ones.
@MainActor
open class LocalServer: NSObject, WKURLSchemeHandler {
    public struct Answer: Sendable {
        var status: Int, type: String, data: Data, header: [String: String]
        public init(status: Int = 200, type: String = "application/octet-stream", data: Data = Data(), header: [String: String] = [:]) {
            (self.status, self.type, self.data, self.header) = (status, type, data, header)
        }
        static let missing = Answer(status: 404, type: "text/plain")
    }
    private var waiting: Set<ObjectIdentifier> = []

    open func answer(_ path: String, _ query: [String: String]) async -> Answer { .missing }

    public func webView(_ webView: WKWebView, start task: any WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let id = ObjectIdentifier(task)
        waiting.insert(id)
        let parts = URLComponents(url: url, resolvingAgainstBaseURL: false)
        let query = Dictionary((parts?.queryItems ?? []).map { ($0.name, $0.value ?? "") }) { $1 }
        Task {
            let answer = await answer(url.path(percentEncoded: false), query)
            // This work holds the task, so that no later one can get its place in the memory, and its answer.
            guard waiting.remove(id) != nil else { return }
            var header = ["Content-Type": answer.type, "Content-Length": "\(answer.data.count)", "Cache-Control": "no-store"]
            header.merge(answer.header) { $1 }
            task.didReceive(HTTPURLResponse(url: url, statusCode: answer.status, httpVersion: "HTTP/1.1", headerFields: header)!)
            task.didReceive(answer.data)
            task.didFinish()
        }
    }
    public func webView(_ webView: WKWebView, stop task: any WKURLSchemeTask) { waiting.remove(ObjectIdentifier(task)) }

    public nonisolated static func type(of path: String) -> String {
        let types = [
            "html": "text/html", "js": "text/javascript", "mjs": "text/javascript", "css": "text/css", "json": "application/json", "svg": "image/svg+xml",
            "jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp", "avif": "image/avif", "gif": "image/gif",
            "ico": "image/x-icon",
            "woff2": "font/woff2", "woff": "font/woff", "ttf": "font/ttf", "txt": "text/plain", "xml": "application/xml", "mp4": "video/mp4",
            "mp3": "audio/mpeg",
            "m4a": "audio/mp4", "pdf": "application/pdf", "wasm": "application/wasm", "webmanifest": "application/manifest+json",
        ]
        return types[(path as NSString).pathExtension.lowercased()] ?? "application/octet-stream"
    }
}

extension WKWebViewConfiguration {
    /// The rules of a page do not count for WebRTC. This is no border against a template that wants to get out: a frame with `srcdoc` still has it.
    public func closeWebRTC() {
        let script = "for (const name of ['RTCPeerConnection', 'webkitRTCPeerConnection']) Object.defineProperty(globalThis, name, { value: undefined });"
        userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: false))
    }
}

/// What the renderer can ask for: its own scripts, the content, and the files that a template reads. Nothing else: it has no network, and stays on its start page.
final class RendererFiles: LocalServer {
    private let source: PreviewSource
    private var start: Data?
    static let start = PreviewAddress.url("/__start")

    init(_ source: PreviewSource, _ start: Data) { (self.source, self.start) = (source, start) }

    func forgetStart() { start = nil }

    override func answer(_ path: String, _ query: [String: String]) async -> Answer {
        let source = source
        switch path {
        case "/__start":
            // `x-user-defined` keeps each byte: a request that a template waits for can only give text.
            let page = """
                <!doctype html><title>Mica</title><script>
                globalThis.process = { cwd: () => "/site", env: {}, platform: "darwin", argv: [], versions: {} };
                globalThis.micaHost = (() => {
                  const inside = (path) => path.replace(/^\\/site\\/?/, "");
                  // A template can look for thousands of files, so the answers for the content are here.
                  const files = new Set(), folders = new Map(), missing = new Set();
                  let pointers = {}, root = "";
                  const note = (path) => {
                    files.add(path);
                    for (let at = path.lastIndexOf("/"); at > 0; path = path.slice(0, at), at = path.lastIndexOf("/")) {
                      const folder = path.slice(0, at), names = folders.get(folder) ?? new Set(), name = path.slice(at + 1);
                      folders.set(folder, names);
                      if (names.has(name)) return;
                      names.add(name);
                    }
                  };
                  const ask = (what, query) => {
                    const request = new XMLHttpRequest();
                    request.open("GET", what + "?" + new URLSearchParams(query), false);
                    request.overrideMimeType("text/plain; charset=x-user-defined");
                    request.send();
                    return request.status === 200 ? Uint8Array.from(request.responseText, (one) => one.charCodeAt(0) & 255) : null;
                  };
                  return {
                    know(content) {
                      root = content.root + "/";
                      pointers = content.pointers;
                      for (const path of content.list) note(root + path);
                      for (const path of content.beside) note(path);
                    },
                    change(changes) {
                      for (const [path, text] of Object.entries(changes)) {
                        if (text !== null) { note(root + path); continue; }
                        const at = (root + path).lastIndexOf("/");
                        files.delete(root + path);
                        folders.get((root + path).slice(0, at))?.delete((root + path).slice(at + 1));
                      }
                    },
                    takeMissing() { const all = [...missing]; missing.clear(); return all; },
                    exists(path) { const name = inside(path); return files.has(name) || folders.has(name) || (!name.startsWith(root) && ask("/__file", { path: name }) !== null); },
                    read(path) {
                      const name = inside(path), pointer = name.startsWith(root) ? pointers[name.slice(root.length)] : undefined;
                      if (pointer === undefined) return ask("/__file", { path: name });
                      missing.add(name);
                      return new TextEncoder().encode(pointer);
                    },
                    list: (path) => [...(folders.get(inside(path)) ?? [])],
                    picture: (from, change) => typeof from === "string" ? ask("/__picture", { path: inside(from), w: change.width ?? "", h: change.height ?? "", fit: change.fit ?? "" }) : null,
                  };
                })();
                </script>
                """
            return Answer(
                type: "text/html; charset=utf-8", data: Data(page.utf8),
                header: ["Content-Security-Policy": "default-src 'self' 'unsafe-inline'; form-action 'none'"])
        case "/__content": return start.map { Answer(type: "application/json", data: $0) } ?? .missing
        case "/__file":
            let name = query["path"] ?? ""
            return await Task.detached { source.read(name) }.value.map { Answer(data: $0) } ?? .missing
        case "/__picture":
            let change = PreviewPicture(width: query["w"].flatMap { Int($0) }, height: query["h"].flatMap { Int($0) }, fit: query["fit"])
            let name = query["path"] ?? ""
            return await Task.detached { await source.picture(name, change) }.value.map { Answer(type: $0.type, data: $0.data) } ?? .missing
        default:
            guard path.hasPrefix("/__server/") else { return .missing }
            let name = "server/" + path.dropFirst(10)
            return await Task.detached { source.bundle.file(name) }.value.map { Answer(type: Self.type(of: name), data: $0) } ?? .missing
        }
    }
}

/// What a page on the screen can ask for: the pages of the renderer, their styles and scripts, and the pictures of the content.
public final class PageServer: LocalServer {
    private weak var engine: PreviewEngine?
    /// The last HTML of each page that went to the screen, and the files that a page wanted from the templates.
    public private(set) var pages: [String: Data] = [:]
    public private(set) var files: [String: Data] = [:]
    public init(_ engine: PreviewEngine) { self.engine = engine }

    /// Another page is on the screen.
    public func keepOnly(_ path: String) { pages = pages.filter { $0.key == path } }
    public func forgetFiles() { files = [:] }

    /// Makes a page again. Its place on the screen is up to the caller.
    public func again(_ path: String) async -> Data? {
        guard let page = try? await engine?.page(path), page.status == 200 else { return nil }
        return page.data
    }
    public func note(_ data: Data, for path: String) { if files[path] != nil { files[path] = data } else { pages[path] = data } }

    public override func answer(_ path: String, _ query: [String: String]) async -> Answer {
        guard let engine, let source = engine.source else { return .missing }
        if path.hasPrefix("/_media/") {
            let change = PreviewPicture(
                width: query["w"].flatMap { Int($0) }, height: query["h"].flatMap { Int($0) }, fit: query["fit"], position: query["pos"])
            let name = String(path.dropFirst(8))
            if let picture = await Task.detached(operation: { await source.picture(name, change) }).value {
                return Answer(type: picture.type, data: picture.data)
            }
            return Answer(type: "image/svg+xml", data: Data(Self.noPicture(change).utf8))
        }
        let isFile = !(path as NSString).pathExtension.isEmpty
        if isFile, let data = await Task.detached(operation: { source.bundle.file("client" + path) }).value {
            return Answer(type: Self.type(of: path), data: data)
        }
        do {
            var page = try await engine.page(path)
            if page.status == 404, !isFile, let own = try? await engine.page("/404"), own.status != 404 || !own.data.isEmpty { page = own }
            if isFile { files[path] = page.data } else { pages[path] = page.data }
            let hosts = source.bundle.manifest.openHosts.joined(separator: " ")
            let rules = "default-src 'self' 'unsafe-inline' 'unsafe-eval' data: blob: \(hosts); form-action 'none'"
            let type = page.type.contains("charset") || !page.type.hasPrefix("text/") ? page.type : page.type + "; charset=utf-8"
            return Answer(status: page.status == 404 && page.data.isEmpty ? 404 : 200, type: type, data: page.data, header: ["Content-Security-Policy": rules])
        } catch {
            return Answer(status: 500, type: "text/html; charset=utf-8", data: Data(Self.problem(PreviewProblem(error)).utf8))
        }
    }

    /// In place of a photo that is only on the host, while there is no network.
    private static func noPicture(_ size: PreviewPicture) -> String {
        "<svg xmlns='http://www.w3.org/2000/svg' width='\(size.width ?? 800)' height='\(size.height ?? 600)'><rect width='100%' height='100%' fill='#8883'/></svg>"
    }

    private static func problem(_ problem: PreviewProblem) -> String {
        let safe = (problem.details ?? problem.localizedDescription).replacing("&", with: "&amp;").replacing("<", with: "&lt;")
        return """
            <!doctype html><meta name="viewport" content="width=device-width"><style>body{font:-apple-system-body;margin:120px 24px;color:#666}summary{margin-top:24px}pre{font:.8em ui-monospace;white-space:pre-wrap}</style>
            <p>\(String(localized: "The website cannot make this page on the phone."))</p><details><summary>\(String(localized: "Details"))</summary><pre>\(safe)</pre></details>
            """
    }
}
