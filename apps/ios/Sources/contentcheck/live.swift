import Foundation
import MicaContent

/// The website of the check: it answers each request for `https://website.example` with this.
private final class Page: URLProtocol, @unchecked Sendable {
    nonisolated(unsafe) static var answers: [String: (status: Int, text: String)]?
    override class func canInit(with request: URLRequest) -> Bool { request.url?.host() == "website.example" }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() {
        guard let answers = Self.answers else { return client!.urlProtocol(self, didFailWithError: URLError(.notConnectedToInternet)) }
        let (status, text) = answers[request.url!.path()] ?? (404, "Not found")
        client!.urlProtocol(
            self, didReceive: HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: nil, headerFields: nil)!, cacheStoragePolicy: .notAllowed)
        client!.urlProtocol(self, didLoad: Data(text.utf8))
        client!.urlProtocolDidFinishLoading(self)
    }
    override func stopLoading() {}
}

/// After Publish: whether the website shows the change.
@MainActor func live(_ open: () throws -> Workspace, bare: URL, price: (Editor) -> Node, somebodyElse: (String, String, String) throws -> Void) async throws {
    let site = try open()
    URLProtocol.registerClass(Page.self)
    defer { URLProtocol.unregisterClass(Page.self) }
    func newest() -> String { git(["rev-parse", "main"], in: bare) }
    func build(_ commit: String, at path: String = "/mica.json") { Page.answers = [path: (200, #"{"commit":"\#(commit)"}"#)] }
    let editor = try site.editor(site.parts.first { $0.name == "pricing" }!, "men")
    func publish(_ value: Double) async throws {
        editor.set(price(editor), value)
        expect("publish a price for the website", await site.publish() == .published)
    }

    let before = newest()
    site.page = URL(string: "https://website.example")
    Page.answers = [:]
    try await publish(81)
    await site.look()
    expect("a website without the file says nothing", site.live == nil && !site.isExpected)
    Page.answers = ["/mica.json": (200, "<!doctype html><title>Not found</title>")]
    await site.look()
    expect("nor does one that answers with a page", site.live == nil)
    build(before)
    await site.look()
    expect("an older build does not have the change", site.live == .building && site.isExpected, "\(String(describing: site.live))")
    Page.answers = nil
    await site.look()
    expect("without a network it stays the same", site.live == .building)
    let again = try open()
    again.page = site.page
    expect("the app still knows it after a new start", again.live == .building)
    build(newest())
    await site.look()
    if case .shown = site.live { expect("the build with the change", !site.isExpected) } else { expect("the build with the change", false) }

    // The website is in a folder of its host, and somebody else publishes at the same time.
    site.page = URL(string: "https://website.example/de/")
    build(newest(), at: "/de/mica.json")
    try await publish(82)
    await site.look()
    expect("the next change starts again", site.live == .building, "\(String(describing: site.live))")
    try somebodyElse("home/index.json", #""tagline": "[^"]*""#, #""tagline": "A later change""#)
    build(newest())
    await site.look()
    if case .shown = site.live { expect("a later build of somebody else has it too", true) } else { expect("a later build of somebody else has it too", false) }

    // A build that failed
    build(before)
    try await publish(83)
    let file = site.folder.appending(path: ".git/mica-sent.json")
    var sent = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as! [String: Any]
    sent["date"] = (sent["date"] as! Double) - 3600
    try JSONSerialization.data(withJSONObject: sent).write(to: file)
    let late = try open()
    late.page = site.page
    await late.look()
    expect("after a long wait it says so", late.live == .late && !late.isExpected, "\(String(describing: late.live))")

    // Publish again: the host gets a commit with the same content, and the wait starts again.
    func content(_ commit: String) -> String { git(["rev-parse", "\(commit)^{tree}"], in: bare) }
    let failed = newest()
    expect("a build that failed can start again", late.canPublishAgain)
    await late.publishAgain()
    expect(
        "publish again sends a commit without a change",
        late.outcome == .published && newest() != failed && git(["rev-parse", "main^"], in: bare) == failed && content(newest()) == content(failed),
        "\(String(describing: late.outcome))")
    await late.look()
    expect("and the app waits for the website again", late.live == .building && late.waiting == 0, "\(String(describing: late.live))")
    // Somebody else publishes before the next try: the host builds that, so nothing more goes out.
    try somebodyElse("home/index.json", #""tagline": "[^"]*""#, #""tagline": "Another change""#)
    let theirs = newest()
    await late.publishAgain()
    expect("a newer change of somebody else is enough", newest() == theirs && late.waiting == 0 && late.outcome == .published)
    build(newest())
    await late.look()
    if case .shown = late.live {
        expect("the website shows it, and there is nothing to publish again", !late.canPublishAgain)
    } else {
        expect("the website shows it, and there is nothing to publish again", false, "\(String(describing: late.live))")
    }
    site.page = nil
    expect("without an address the app does not know", site.live == nil)
}

/// How far a long action is, as the screens show it.
@MainActor func work() async {
    let work = Work(.publish, patience: 0.6)
    expect("a quick action has no sign of its own", !work.isLong && work.part > 0)
    let steps: [Step] = [
        .receiving(1, bytes: 10), .checking, .sending(bytes: 50, of: 100), .sending(bytes: 20, of: 100), .sending(bytes: 300, of: 100), .answering,
    ]
    var parts = [work.part]
    for step in steps {
        work.reach(step)
        parts.append(work.part)
    }
    expect("the line never goes back and never says that all is done", parts == parts.sorted() && parts.last! < 1, "\(parts)")
    try? await Task.sleep(for: .seconds(0.5))
    expect("a longer one has a sign", work.isLong && !work.isStuck)
    try? await Task.sleep(for: .seconds(1.2))
    let wasStuck = work.isStuck
    work.reach(.answering)
    expect("and it says when nothing moves", wasStuck && !work.isStuck)
}
