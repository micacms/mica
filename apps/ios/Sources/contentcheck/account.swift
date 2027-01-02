import Foundation
import MicaContent
import MicaGit

/// The sign-in with GitHub and the way of a change without a key, against the server of scripts/check-web.sh.
@MainActor func account(_ arg: [String]) async throws {
    let host = URL(string: arg[0])!
    let server = URL(filePath: arg[1])
    let folder = URL(filePath: arg[2])
    func turn(_ name: String, _ isOn: Bool) throws {
        let file = server.appending(path: name)
        if isOn { try Data().write(to: file) } else { try? FileManager.default.removeItem(at: file) }
    }
    /// The page of GitHub sends the person back at once.
    func answer(_ page: URL) async throws -> URL {
        let (_, answer) = try await URLSession(configuration: .ephemeral, delegate: Stay(), delegateQueue: nil).data(from: page)
        return URL(string: (answer as! HTTPURLResponse).value(forHTTPHeaderField: "Location")!)!
    }

    // Sign in
    let github = GitHub(id: "check-id", secret: "check-secret", slug: "check").at(host)
    let attempt = github.attempt()
    let back = try await answer(attempt.page)
    expect("GitHub sends the person back to the app", back.scheme == GitHub.scheme)
    do {
        _ = try await github.token(for: back, github.attempt())
        expect("an answer to another sign-in does not count", false)
    } catch { expect("an answer to another sign-in does not count", true) }
    let no = back.absoluteString.replacingOccurrences(of: "code=once", with: "error=access_denied")
    let nothing = try await github.token(for: URL(string: no)!, attempt)
    expect("a person can say no", nothing == nil)
    guard let token = try await github.token(for: back, attempt) else { return expect("the answer gives an access", false) }
    let person = try await github.person(token)
    expect("the app knows the person", person.login == "alex" && person.name == "Alex Example")

    // Choose
    let none = try await github.projects(token)
    expect("without a choice at GitHub there is no project", none.isEmpty)
    _ = try await answer(github.choice)
    let projects = try await github.projects(token)
    expect(
        "all projects of all pages are there, the newest first", projects.count == 111 && projects.first?.address.text == "github.com/alex/site",
        "\(projects.count) \(projects.prefix(2))")
    expect("a project that the person cannot change is not there", !projects.contains { ["reads-only", "old"].contains($0.name) })

    // Work, with images in Git LFS
    let project = projects[0].address
    let remote = github.remote(of: project, token: token)
    try Workspace.clone(remote, to: folder)
    expect(
        "the folder says that a person signed in, and not who",
        Site.isWeb(folder) && !(try! String(contentsOf: folder.appending(path: ".git/config"), encoding: .utf8)).contains(token))
    let site = try Workspace(folder: folder, remote: remote, author: "Alex Example")
    site.mail = person.mail
    // More websites at once than there are threads for tasks. When they all wait, no task goes on, also not this one.
    let many = ProcessInfo.processInfo.activeProcessorCount + 4
    let limit = DispatchWorkItem {
        print("FAIL  many questions at once all get an answer")
        exit(1)
    }
    DispatchQueue.global().asyncAfter(deadline: .now() + 20, execute: limit)
    let questions = (0..<many).map { _ in Task.detached { (try? Site.checkWriting(remote)) != nil } }
    var answers: [Bool] = []
    for one in questions { answers.append(await one.value) }
    limit.cancel()
    expect("many questions at once all get an answer", answers.allSatisfy { $0 }, "\(answers)")
    let team = site.parts.first { $0.name == "team" }!
    let anna = "/media/anna.jpg"
    expect("the clone brings the pointer and not the image", Pointer(at: folder.appending(path: "content\(anna)")) != nil)
    await site.load(anna)
    expect(
        "the image arrives", Pointer(at: folder.appending(path: "content\(anna)")) == (try? Data(contentsOf: site.file(anna))).map(Pointer.init(of:)),
        "\(site.problems)")
    let editor = try site.editor(team, "anna")
    func photo() -> Node { editor.form.nodes.first { $0.kind == "media" }! }
    await editor.setPhoto(photo(), 0, phonePhoto())
    editor.setAlt(photo(), 0, "Anna")
    editor.save()
    let sent = Pointer(of: try Data(contentsOf: site.file(photo().files![0].path!)))
    let done = await site.publish()
    expect(
        "a new photo goes to the host", done == .published && FileManager.default.fileExists(atPath: server.appending(path: "lfs/\(sent.id)").path), "\(done)")

    expect(
        "the host knows who made the change",
        git(["log", "-1", "--format=%an <%ae> %cn <%ce>", "main"], in: server.appending(path: "site.git"))
            == "Alex Example <7+alex@users.noreply.github.com> Alex Example <7+alex@users.noreply.github.com>")

    // Without the right, and without the access
    await editor.setPhoto(photo(), 0, phonePhoto(0.9))
    editor.setAlt(photo(), 0, "Anna")
    editor.save()
    try turn("readonly", true)
    let refused = await site.publish()
    if case .refused(let words, .readOnly) = refused {
        expect("a person who cannot write hears it", words.contains("denied to alex"), words)
    } else {
        expect("a person who cannot write hears it", false, "\(refused)")
    }
    try turn("readonly", false)
    try await github.signOut(token)
    await site.send()
    if case .refused(_, .signedOut) = site.outcome {
        expect("after the end of the access, the change waits and the app says why", site.waiting == 1)
    } else {
        expect("after the end of the access, the change waits and the app says why", false, "\(String(describing: site.outcome))")
    }
    do {
        _ = try await github.projects(token)
        expect("and there is no list any more", false)
    } catch {
        if case SiteError.signedOut = error {
            expect("and there is no list any more", true)
        } else {
            expect("and there is no list any more", false, "\(error)")
        }
    }

    // Sign in again
    let second = github.attempt()
    let again = try await github.token(for: answer(second.page), second)!
    let new = try Workspace(folder: folder, remote: github.remote(of: project, token: again), author: "Alex Example")
    await new.refresh()
    expect("a new sign-in sends what waits", new.waiting == 0 && new.outcome == .published, "\(String(describing: new.outcome))")
}

/// Shows where the page sends the person, and does not go there.
private final class Stay: NSObject, URLSessionTaskDelegate, Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest: URLRequest) async
        -> URLRequest?
    { nil }
}
