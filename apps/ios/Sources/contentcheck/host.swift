import Foundation
import MicaContent
import MicaGit

/// The whole way with a real host. `reader` is a deploy key without write access. Without a `writer`, nothing on the host changes.
/// With one, the project must have the website of `Fixture`. Over HTTPS there is one access, from the variable MICA_TOKEN.
@MainActor func host(_ text: String, folder: URL, reader: URL?, writer: URL?, writes: Bool) async throws {
    guard let address = Address(text) else { return expect("the address is one of a known host", false, text) }
    guard let reader else {
        try await web(address, folder: folder, token: ProcessInfo.processInfo.environment["MICA_TOKEN"] ?? "", writes: writes)
        return
    }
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
    try await write(address.remote(key: DeployKey(rawRepresentation: Data(contentsOf: writer))), folder: folder)

    // The first copy is older now, and has a commit of its own.
    do {
        try site.fetch()
        expect("a phone gets what another one published", try site.hasNews())
    } catch { expect("a phone gets what another one published", false, "\(error)") }
}

/// With the access of a person who signed in.
@MainActor private func web(_ address: Address, folder: URL, token: String, writes: Bool) async throws {
    let github = GitHub(id: "", secret: "", slug: "")
    let remote = github.remote(of: address, token: token)
    let site = try Site.clone(remote, to: folder.appending(path: "read"))
    expect("clone over HTTPS", site.isShallow && Site.isWeb(site.folder))
    try Site.checkWriting(remote)
    expect("the person can write", true)
    try site.fetch()
    expect("a look for news", try !site.hasNews())
    do {
        try await LargeFiles(folder: folder.appending(path: "large"), remote: remote).load(Pointer(of: Data("Nobody has this file".utf8)))
        expect("the access opens Git LFS too", false, "it has the file")
    } catch {
        if case SiteError.refused = error { expect("the access opens Git LFS too", true) } else { expect("the access opens Git LFS too", false, "\(error)") }
        print("      \(error)")
    }
    let old = github.remote(of: address, token: "ghu_old")
    for (name, action) in [("an old access", { try Site.checkWriting(old) }), ("no access", { try Site.checkWriting(github.remote(of: address, token: "")) })] {
        do {
            try action()
            expect("\(name) needs a new sign-in", false)
        } catch {
            if case SiteError.signedOut = error {
                expect("\(name) needs a new sign-in", true)
            } else {
                expect("\(name) needs a new sign-in", false, "\(error)")
            }
            print("      \(error)")
        }
    }
    do {
        try Site.checkWriting(github.remote(of: Address("github.com/octocat/Hello-World")!, token: token))
        expect("a project of somebody else is refused", false)
    } catch {
        if case SiteError.readOnly = error {
            expect("a project of somebody else is refused", true)
        } else {
            expect("a project of somebody else is refused", false, "\(error)")
        }
        print("      \(error)")
    }
    if writes { try await write(remote, folder: folder) }
}

/// Publishes a text and a photo, and looks at them from another phone.
@MainActor private func write(_ remote: Remote, folder: URL) async throws {
    let clone = folder.appending(path: "write")
    try Site.checkWriting(remote)
    expect("an access that can write passes", true)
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

    let other = folder.appending(path: "other")
    try Workspace.clone(remote, to: other)
    let fresh = try Workspace(folder: other, remote: remote, author: "Somebody Else")
    expect("another phone has the text", try all(fresh.editor(home, nil).form.nodes).first { $0.id == "hero.tagline" }?.text == words)
    print("      in Git LFS: \(MicaGit.Pointer(at: other.appending(path: "content\(photo)")) != nil)")
    await fresh.load(photo)
    expect("and the same photo", (try? Data(contentsOf: fresh.file(photo))) == bytes, "\(fresh.problems)")
}
