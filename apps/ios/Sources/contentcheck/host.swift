import Foundation
import MicaContent
import MicaGit

/// The whole way with a real host. `reader` is a deploy key without write access. Without a `writer`, nothing on the host changes.
/// With one, the project must have the website of `Fixture`.
@MainActor func host(_ text: String, folder: URL, reader: URL, writer: URL?) async throws {
    guard let address = Address(text) else { return expect("the address is one of a known host", false, text) }
    let read = try address.remote(key: DeployKey(rawRepresentation: Data(contentsOf: reader)))

    let site = try Site.clone(read, to: folder.appending(path: "read"))
    expect("clone, with the fingerprints of the app", true)
    try Data("check".utf8).write(to: site.folder.appending(path: "check.txt"))
    try site.commit(["check.txt"], message: "Check", author: ("Test Person", "phone@example.invalid"))
    do {
        try await site.publish()
        expect("a key without write access is refused", false, "the host took it")
    } catch {
        print("      \(error)")
        if case SiteError.readOnly = error {
            expect("a key without write access is refused", true)
        } else {
            expect("a key without write access is refused", false)
        }
    }
    do {
        try Site.checkWriting(read)
        expect("and the app sees it before the first change", false)
    } catch {
        if case SiteError.readOnly = error {
            expect("and the app sees it before the first change", true)
        } else {
            expect("and the app sees it before the first change", false, "\(error)")
        }
    }
    // Also for a project that does not use Git LFS yet: the host gives the access, and then does not know this file.
    do {
        try await LargeFiles(folder: folder.appending(path: "large"), remote: read).load(Pointer(of: Data("Nobody has this file".utf8)))
        expect("the host gives an access for Git LFS", false, "it has the file")
    } catch {
        var isAnswer = false
        if case SiteError.refused = error { isAnswer = true }
        expect("the host gives an access for Git LFS", isAnswer, "\(error)")
        print("      \(error)")
    }
    guard let writer else { return }

    let remote = try address.remote(key: DeployKey(rawRepresentation: Data(contentsOf: writer)))
    let clone = folder.appending(path: "write")
    try Site.checkWriting(remote)
    expect("a key with write access passes", true)
    try Workspace.clone(remote, to: clone)
    let work = try Workspace(folder: clone, remote: remote, author: "Test Person")
    let words = "Checked at \(Date.now.formatted(.iso8601))"
    let home = work.parts.first { $0.name == "home" }!
    let team = work.parts.first { $0.name == "team" }!
    let page = try work.editor(home, nil)
    // People change the test project too, so nobody is there for sure.
    let person = try await work.editor(team, work.entries(of: team).entries[0].id)
    page.set(all(page.form.nodes).first { $0.id == "hero.tagline" }!, words)
    // Three colours at random: the app uses a photo again that the library has, and then nothing goes to the host.
    await person.setPhoto(person.form.nodes.first { $0.kind == "media" }!, 0, phonePhoto(.random(in: 0...1), red: .random(in: 0...1), blue: .random(in: 0...1)))
    let photo = person.form.nodes.first { $0.kind == "media" }!.files![0].path!
    let bytes = try Data(contentsOf: work.file(photo))
    let answer = await work.publish()
    let details = work.drafts.flatMap { draft in draft.problems.map { "\(draft.id): \($0.text)" } } + work.problems.map(\.text)
    expect("publish a text and a photo", answer == .published, "\(answer) \(details)")

    // The first copy is older now, and has a commit of its own.
    do {
        try site.fetch()
        expect("a phone gets what another one published", try site.hasNews())
    } catch { expect("a phone gets what another one published", false, "\(error)") }

    let other = folder.appending(path: "other")
    try Workspace.clone(remote, to: other)
    let fresh = try Workspace(folder: other, remote: remote, author: "Somebody Else")
    expect("another phone has the text", try all(fresh.editor(home, nil).form.nodes).first { $0.id == "hero.tagline" }?.text == words)
    print("      in Git LFS: \(MicaGit.Pointer(at: other.appending(path: "content\(photo)")) != nil)")
    await fresh.load(photo)
    expect("and the same photo", (try? Data(contentsOf: fresh.file(photo))) == bytes, "\(fresh.problems)")
}
