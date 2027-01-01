import AppKit
import MicaContent
import MicaGit
import MicaPreview
import WebKit

// Checks the preview with the website of the demo and its templates: the code that runs on the phone, in the WebKit of this Mac.
// Use: previewcheck <folder of the demo> <empty folder>
// Or, for the templates of a real host: previewcheck host <address> <empty folder> [<file of a deploy key>], or with the variable MICA_TOKEN.

setvbuf(stdout, nil, _IONBF, 0)
let arguments = CommandLine.arguments
let isHost = arguments[1] == "host"
let demo = URL(filePath: arguments[1])
let work = URL(filePath: arguments[isHost ? 3 : 2])
nonisolated(unsafe) var failed = 0

@MainActor func expect(_ name: String, _ isTrue: Bool, _ detail: String = "") {
    print(isTrue ? "ok   " : "FAIL ", name, isTrue ? "" : "— \(detail.prefix(400))")
    if !isTrue { failed += 1 }
}

extension PreviewPage {
    var text: String { String(decoding: data, as: UTF8.self) }
}
@MainActor func text(_ engine: PreviewEngine, _ path: String) async -> String {
    do { return try await engine.page(path).text } catch { return "ERROR \(PreviewProblem(error).details ?? "\(error)")" }
}
/// `also`: what must be true beside the text on the page.
@MainActor func expectPage(_ name: String, _ engine: PreviewEngine, _ path: String, has part: String, also: Bool = true) async {
    let text = await text(engine, path)
    // By its code units: an invisible mark after a letter makes another letter for Swift.
    let isThere = text.range(of: part, options: .literal) != nil
    expect(name, also && isThere, also ? text : "\(engine.state) \(String(describing: engine.trouble))")
}
/// iOS ends the process of a web view when it needs the memory.
@MainActor func endRenderers(of engine: PreviewEngine) async throws {
    for web in engine.stage.subviews.compactMap({ $0 as? WKWebView }) {
        if let process = web.value(forKey: "_webProcessIdentifier") as? Int32, process > 0 { kill(process, SIGKILL) }
    }
    try await Task.sleep(for: .milliseconds(500))
}

/// The state of a process and the time that it worked, twice: a process that still works has more the second time.
func life(_ process: Int32) -> String {
    (0..<2).map { _ in
        let ps = Process()
        let pipe = Pipe()
        (ps.executableURL, ps.arguments, ps.standardOutput) = (URL(filePath: "/bin/ps"), ["-o", "pid=,stat=,time=,etime=", "-p", "\(process)"], pipe)
        try? ps.run()
        ps.waitUntilExit()
        sleep(1)
        return String(decoding: pipe.fileHandleForReading.availableData, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
    }.joined(separator: " then ")
}

/// Pictures that take long, each with the width of its page.
final class SlowPictures: LocalServer {
    override func answer(_ path: String, _ query: [String: String]) async -> Answer {
        guard path.hasPrefix("/of/") else {
            return Answer(type: "text/html", data: Data((0..<20).map { "<img src='/of\(path)/\($0).svg'>" }.joined().utf8))
        }
        try? await Task.sleep(for: .milliseconds(900))
        let width = 10 + (Int(path.split(separator: "/")[1]) ?? 0)
        return Answer(type: "image/svg+xml", data: Data("<svg xmlns='http://www.w3.org/2000/svg' width='\(width)' height='9'></svg>".utf8))
    }
}

final class Ear: NSObject, WKScriptMessageHandler {
    var heard: [String] = []
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        if let type = (message.body as? [String: Any])?["type"] as? String { heard.append(type) }
    }
}

@MainActor func pageView(_ server: LocalServer, _ ear: Ear? = nil) -> WKWebView {
    let setup = WKWebViewConfiguration()
    setup.setURLSchemeHandler(server, forURLScheme: PreviewAddress.scheme)
    setup.websiteDataStore = .nonPersistent()
    if let ear { setup.userContentController.add(ear, name: "mica") }
    return WKWebView(frame: .init(x: 0, y: 0, width: 390, height: 700), configuration: setup)
}

@MainActor func wait(_ most: Double = 8, until isTrue: () async -> Bool) async throws {
    let end = Date.now + most
    while Date.now < end, await !isTrue() { try await Task.sleep(for: .milliseconds(50)) }
}

@MainActor func check() async throws {
    let files = FileManager.default
    let place = work.appending(path: "website")
    let templates = work.appending(path: "preview")
    try files.copyItem(at: demo.appending(path: "preview"), to: templates)
    try Workspace.create(from: demo.appending(path: "content"), to: place)
    let site = try Workspace(folder: place, remote: .device, author: "You")
    site.ownPreview = templates
    let window = NSWindow(contentRect: .init(x: 0, y: 0, width: 400, height: 700), styleMask: [.titled], backing: .buffered, defer: false)
    let engine = PreviewEngine()
    var loops: [Int32] = []
    window.contentView!.addSubview(engine.stage)
    engine.stage.frame = window.contentView!.bounds
    window.orderBack(nil)

    // The start, and a change
    let path = "/projects/bird-atlas/"
    let entry = place.appending(path: "content/projects/bird-atlas/index.json")
    let good = try String(contentsOf: entry, encoding: .utf8)
    let title = "Bird atlas"
    expect("the demo has a title to change", good.contains("\"\(title)\""))
    func write(_ new: String) throws { try good.replacing("\"\(title)\"", with: "\"\(new)\"").write(to: entry, atomically: true, encoding: .utf8) }
    guard let source = try site.preview() else { return expect("the demo has its templates", false) }
    await engine.start(source, schema: site.schema)
    expect("the templates start", engine.state == .ready, "\(engine.state)")
    await expectPage("they make a page", engine, path, has: title)
    let documents = await engine.documents(at: path)
    expect("and know its document", documents.first?.id == "bird-atlas", "\(documents)")
    try write("First change")
    let isNew = await engine.refresh()
    await expectPage("a change shows on the page", engine, path, has: "First change", also: isNew)

    // iOS ends the renderers
    engine.prepare()
    try await Task.sleep(for: .seconds(2))
    try await endRenderers(of: engine)
    await expectPage("another page comes after iOS ended the renderers", engine, "/", has: "<html")
    try await endRenderers(of: engine)
    try write("Second change")
    let isSecond = await engine.refresh()
    await expectPage("and a change shows", engine, path, has: "Second change", also: isSecond)

    // An entry that the templates do not take
    try good.replacing("\"title\":", with: "\"other\":").write(to: entry, atomically: true, encoding: .utf8)
    _ = await engine.refresh()
    await expectPage("an entry with an error stops no other page", engine, "/", has: "<html", also: engine.trouble == nil)
    try write("Third change")
    _ = await engine.refresh()
    await expectPage("and comes back when it is right", engine, path, has: "Third change")

    // A change that fails
    let sizes = templates.appending(path: "sizes.json")
    let away = work.appending(path: "sizes.json")
    engine.freeMemory()
    try files.moveItem(at: sizes, to: away)
    try write("Fourth change")
    let isFailed = await !engine.refresh()
    await expectPage("a change that fails says so, and the last pages stay", engine, path, has: "Third change", also: isFailed && engine.trouble != nil)
    try files.moveItem(at: away, to: sizes)
    let isBack = await engine.refresh()
    await expectPage("the next look tries it again", engine, path, has: "Fourth change", also: isBack && engine.trouble == nil)

    // The renderer stays on its page
    if let hidden = engine.stage.subviews.compactMap({ $0 as? WKWebView }).first {
        let form = "const f = document.createElement('form'); f.action = 'http://127.0.0.1:9/'; document.body.append(f); f.submit(); return 1"
        for script in ["location.href = 'http://127.0.0.1:9/?text=' + document.title; return 1", form] {
            _ = try? await hidden.callAsyncJavaScript(script, arguments: [:], contentWorld: .page)
            try await Task.sleep(for: .milliseconds(400))
        }
        let frames = """
            const one = document.createElement("iframe");
            document.body.append(one);
            return [globalThis, one.contentWindow].map((one) => typeof one.RTCPeerConnection + " " + typeof one.webkitRTCPeerConnection).join()
            """
        let calls = try? await hidden.callAsyncJavaScript(frames, arguments: [:], contentWorld: .page) as? String
        expect("a template finds no WebRTC", calls.map { Set($0.split(separator: ",")) == ["undefined undefined"] } == true, calls ?? "-")
        expect("the templates cannot leave with the content", hidden.url?.path() == "/__start", hidden.url?.absoluteString ?? "-")
        await expectPage("and still make pages", engine, "/projects/", has: "<html")
    }

    // Templates that never end
    let patience = PreviewRenderer.patience
    for (name, script, other) in [
        ("a loop", "window.pages = { ...pages, render() { for (;;); } }; return 1", "/projects/herbs/"),
        ("a wait", "window.pages = { ...pages, render: () => new Promise((done) => { window.done = done; }) }; return 1", "/projects/lighthouse/"),
    ] {
        guard let hidden = engine.stage.subviews.compactMap({ $0 as? WKWebView }).first else { break }
        let process = hidden.value(forKey: "_webProcessIdentifier") as? Int32 ?? 0
        _ = try? await hidden.callAsyncJavaScript(script, arguments: [:], contentWorld: .page)
        PreviewRenderer.patience = 2
        let begin = Date.now
        var problem: PreviewProblem?
        do { _ = try await engine.page("/posts/\(name.count)") } catch { problem = PreviewProblem(error) }
        PreviewRenderer.patience = patience
        expect("\(name) in a template ends after its time", problem == .slow && Date.now.timeIntervalSince(begin) < 4, "\(String(describing: problem))")
        await expectPage("and the other pages still come", engine, other, has: "<html")
        loops.append(process)
    }

    // The page on the screen, and its change in place
    let server = PageServer(engine)
    let ear = Ear()
    let web = pageView(server, ear)
    window.contentView!.addSubview(web)
    func ask(_ script: String, _ values: [String: Any] = [:]) async -> Any? {
        try? await web.callAsyncJavaScript(script, arguments: values, contentWorld: .page)
    }
    web.load(URLRequest(url: PreviewAddress.url(path)))
    try await wait { ear.heard.contains("ready") }
    expect("the page tells that it is ready", ear.heard == ["ready"], "\(ear.heard)")
    _ = await ask("document.body.dataset.same = 'yes'; return 1")
    let before = server.pages[path].map { String(decoding: $0, as: UTF8.self) } ?? ""
    try write("Fifth change")
    _ = await engine.refresh()
    let after = await text(engine, path)
    let isDone = await ask("return micaPage.update(before, after)", ["before": before, "after": after]) as? Bool
    let shown = await ask("return document.body.dataset.same + ' ' + document.body.innerText.includes('Fifth change')") as? String
    expect("a change shows on the open page without a load", isDone == true && shown == "yes true", "\(isDone.debugDescription) \(shown ?? "-")")
    let data = { (type: String, value: Int) in "<html><head></head><body><script type=\"\(type)\">{\"a\":\(value)}</script></body></html>" }
    for (type, isInPlace) in [("application/ld+json", true), ("application/json", false)] {
        web.loadHTMLString(data(type, 1), baseURL: nil)
        web.load(URLRequest(url: PreviewAddress.url(path)))
        try await wait { await ask("return !!window.micaPage") as? Bool == true }
        let script =
            "document.documentElement.innerHTML = new DOMParser().parseFromString(before, 'text/html').documentElement.innerHTML; return micaPage.update(before, after)"
        let result = await ask(script, ["before": data(type, 1), "after": data(type, 2)]) as? Bool
        expect(
            "data in \(type) \(isInPlace ? "changes in its place" : "needs a load: a script can have read it")", result == isInPlace,
            "\(result.debugDescription)")
    }

    // Back to a page from before a change
    web.load(URLRequest(url: PreviewAddress.url(path)))
    // To its end: a page that is left before has no place in the history.
    try await wait { await ask("return document.body.innerText.includes('Fifth change')") as? Bool == true && !web.isLoading }
    web.load(URLRequest(url: PreviewAddress.url("/")))
    try await wait { web.url?.path() == "/" && !web.isLoading }
    try write("Sixth change")
    _ = await engine.refresh()
    web.goBack()
    try await wait { await ask("return document.body.innerText.includes('Sixth change')") as? Bool == true }
    let isShown = await ask("return document.body.innerText.includes('Sixth change')") as? Bool
    expect("back shows the page with the change", isShown == true, "\(isShown.debugDescription)")

    // Slow answers for pages that a person left
    let pictures = pageView(SlowPictures())
    for page in 1...6 {
        pictures.load(URLRequest(url: PreviewAddress.url("/\(page)")))
        try await Task.sleep(for: .milliseconds(page == 6 ? 3000 : 300))
    }
    let widths = try await pictures.evaluateJavaScript("[...new Set([...document.images].map((one) => one.naturalWidth))].join(' ')") as? String
    expect("each picture is the one of its page", widths == "16", widths ?? "-")

    // WebKit ends such a process soon, and an older WebKit needs longer
    try await wait(90) { loops.allSatisfy { kill($0, 0) != 0 } }
    expect("nothing of the templates that never end stays", loops.count == 2 && loops.allSatisfy { kill($0, 0) != 0 }, loops.map(life).joined(separator: ", "))

    // Templates of another version
    for manifest in [#"{"format":1}"#, #"{"format":99,"entry":{}}"#] {
        try manifest.write(to: templates.appending(path: "manifest.json"), atomically: true, encoding: .utf8)
        var problem: PreviewProblem?
        do { _ = try site.preview() } catch { problem = PreviewProblem(error) }
        expect("templates of another version have their own message", problem == .otherVersion, "\(String(describing: problem))")
    }
    engine.stop()
    await expectPage("a stopped preview makes no page", engine, "/", has: "ERROR")
}

/// The way of the app with a website on GitHub or GitLab: the templates come from there, and make the first page.
@MainActor func checkHost() async throws {
    let address = Address(arguments[2])!
    let token = ProcessInfo.processInfo.environment["MICA_TOKEN"]
    let remote =
        if let token { GitHub(id: "", secret: "", slug: "").remote(of: address, token: token) } else {
            try address.remote(key: DeployKey(rawRepresentation: Data(contentsOf: URL(filePath: arguments[4]))))
        }
    let folder = work.appending(path: "website")
    _ = try Site.clone(remote, to: folder)
    let site = try Workspace(folder: folder, remote: remote, author: "Test Person")
    expect("a clone does not bring the templates", try site.preview() == nil)
    let answer = await site.update()
    guard site.offersPreview else { return print("      This website has no templates for the preview.") }
    expect("the usual question says that there are templates", answer == .published, "\(answer)")
    let begin = Date.now
    let isNew = try await site.updatePreview()
    print("      \(Int(Date.now.timeIntervalSince(begin) * 1000)) ms")
    expect("they come from the host", isNew)
    let isSame = try await !site.updatePreview()
    expect("and only once", isSame)
    let window = NSWindow(contentRect: .init(x: 0, y: 0, width: 400, height: 700), styleMask: [.titled], backing: .buffered, defer: false)
    let engine = PreviewEngine()
    window.contentView!.addSubview(engine.stage)
    window.orderBack(nil)
    await engine.start(try site.preview()!, schema: site.schema)
    expect("they start", engine.state == .ready, "\(engine.state)")
    let page = try await engine.page("/")
    expect("and make the first page", page.status == 200 && page.text.contains("<html") && page.text.contains("data-mica"), page.text)
    engine.stop()
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
Task { @MainActor in
    do { try await isHost ? checkHost() : check() } catch { expect("the check runs to its end", false, "\(error)") }
    print(failed == 0 ? "The preview works." : "\(failed) failed.")
    exit(failed == 0 ? 0 : 1)
}
app.run()
