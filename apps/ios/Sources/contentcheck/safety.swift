import Foundation
import MicaContent
import MicaGit

/// Nothing that somebody wrote gets lost, and nothing goes to the website that does not fit.
@MainActor func safety(_ demo: URL, in place: URL) async throws {
    // A text of a field that the model does not have any more
    let source = place.appending(path: "source")
    try FileManager.default.createDirectory(at: place, withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: demo.appending(path: "content"), to: source)
    try "Old notes.\n".write(to: source.appending(path: "projects/herbs/notes.mdoc"), atomically: true, encoding: .utf8)
    let folder = place.appending(path: "site")
    let herbs = folder.appending(path: "content/projects/herbs")
    try Workspace.create(from: source, to: folder)
    func open() async throws -> Workspace {
        let site = try Workspace(folder: folder, remote: .device, author: "You")
        await site.prepare()
        return site
    }
    var site: Workspace! = try await open()
    func part(_ name: String) -> Part { site.parts.first { $0.name == name }! }
    do {
        let editor = try site.editor(part("projects"), "herbs")
        let story = all(editor.form.nodes).first { $0.kind == "richText" && $0.text?.isEmpty == false }!
        let file = herbs.appending(path: "\(story.id).mdoc")
        expect("the text has its own file", FileManager.default.fileExists(atPath: file.path), file.lastPathComponent)
        editor.set(story, nil)
        editor.save()
        expect(
            "an empty text loses its file, and a text that the model does not know stays",
            !FileManager.default.fileExists(atPath: file.path) && FileManager.default.fileExists(atPath: herbs.appending(path: "notes.mdoc").path))
        await site.readDrafts()
        await site.discard(site.drafts[0])
    }

    // A moment
    let moment = Moment.date("2027-04-24T18:00:00+02:00")
    expect(
        "each way to write a moment",
        moment != nil && ["2027-04-24T16:00:00.000Z", "2027-04-24T16:00:00Z", "2027-04-24T18:00+02:00"].allSatisfy { Moment.date($0) == moment }
            && Moment.date("2027-04-24") == nil)
    expect("and back", moment.flatMap { Moment.date(Moment.text($0)) } == moment)

    // iOS ends the app while a form is not finished
    let shelf = folder.appending(path: ".git/mica-unfinished")
    func kept() -> Int { ((try? FileManager.default.contentsOfDirectory(atPath: shelf.path)) ?? []).count }
    do {
        let talk = try site.editor(part("talks"), "posters-for-small-stages")
        let new = try site.editor(part("people"), "")
        talk.set(talk.node("venue")!, "A new venue")
        talk.set(talk.node("tickets")!, "not an address")
        new.set(new.node("website")!, "https://a.example/")
        site.saveAll()
        expect("the app knows which document stops Publish", site.incorrect.map(\.id) == ["posters-for-small-stages"])
        expect("a wrong address and an entry without a title are no files", talk.hasProblem && new.id == nil && kept() == 2, "\(kept())")
    }
    site = nil
    site = try await open()
    do {
        let talk = try site.editor(part("talks"), "posters-for-small-stages")
        expect(
            "the form has all of it after another start",
            talk.hasProblem && talk.node("venue")?.text == "A new venue" && talk.node("tickets")?.text == "not an address")
        await site.readDrafts()
        expect("it is no draft yet", site.drafts.isEmpty)
        talk.set(talk.node("tickets")!, "https://a.example/tickets")
        talk.save()
        expect("with a right address it is a file", !talk.hasProblem && site.incorrect.isEmpty && kept() == 1, "\(kept())")
        expect("the new entry waits too", site.unfinished.count == 1 && site.unfinished[0].node("website")?.text == "https://a.example/")
        let new = site.unfinished[0]
        new.set(all(new.form.nodes).first { $0.id == "name" }!, "Zoe Example")
        new.save()
        expect("with a name it is an entry", new.id == "zoe-example" && site.unfinished.isEmpty && kept() == 0, "\(new.id ?? "-") \(kept())")
        let other = try site.editor(part("people"), "")
        other.set(other.node("website")!, "https://b.example/")
        other.save()
        let isGone = await site.abandon(other)
        expect("one that nobody wants goes away", isGone && kept() == 0)
        // A new entry with a title is safe at once
        let quick = try site.editor(part("people"), "")
        quick.set(all(quick.form.nodes).first { $0.id == "name" }!, "Quick Example")
        site.saveAll()
        expect("a new entry is saved when the app leaves the screen", quick.id == "quick-example")
    }

    // The phone is full: here, nobody can write into the store of Git
    await site.readDrafts()
    let objects = folder.appending(path: ".git/objects").path
    func lock(_ isLocked: Bool) {
        for path in [objects] + ((try? FileManager.default.contentsOfDirectory(atPath: objects)) ?? []).map({ "\(objects)/\($0)" }) {
            try? FileManager.default.setAttributes([.posixPermissions: isLocked ? 0o555 : 0o755], ofItemAtPath: path)
        }
    }
    lock(true)
    let full = await site.publish()
    lock(false)
    if case .failed = full {
        expect("a commit that fails says so", site.waiting == 0 && !site.drafts.isEmpty)
    } else {
        expect("a commit that fails says so", false, "\(full)")
    }

    // Somebody deletes an entry while the phone links to it
    let host = folder.appending(path: ".git/host.git")
    let other = place.appending(path: "other")
    git(["clone", "-q", "-b", "main", host.path, other.path], in: place)
    git(["config", "user.name", "Somebody Else"], in: other)
    git(["config", "user.email", "else@example.invalid"], in: other)
    func head() -> String { git(["rev-parse", "main"], in: host) }
    let first = await site.publish()
    expect("then it works again", first == .published, "\(first)")
    git(["pull", "-q"], in: other)
    git(["rm", "-qr", "content/projects/corner-coffee", "content/projects/_order.json"], in: other)
    for file in try FileManager.default.subpathsOfDirectory(atPath: other.appending(path: "content").path)
    where file.hasSuffix(".json") && !file.hasPrefix(".mica") {
        let path = other.appending(path: "content/\(file)")
        let text = try String(contentsOf: path, encoding: .utf8)
        // Nothing else links to it there.
        let clean = text.replacing(#/"corner-coffee",?\s*/#, with: "").replacing(#/,(\s*\])/#) { $0.1 }
        if clean != text { try clean.write(to: path, atomically: true, encoding: .utf8) }
    }
    git(["add", "-A"], in: other)
    git(["commit", "-qm", "Without the café"], in: other)
    git(["push", "-q"], in: other)
    let before = head()
    let post = try site.editor(part("posts"), try await site.entries(of: part("posts")).entries[0].id)
    post.set(post.node("related")!, ["corner-coffee"])
    post.save()
    let broken = await site.publish()
    if case .broken(let documents) = broken {
        expect(
            "a link to an entry that somebody deleted does not go out", head() == before && site.waiting == 1 && !site.canSend && documents.count == 1,
            "\(documents)")
        print("      \(documents)")
    } else {
        expect("a link to an entry that somebody deleted does not go out", false, "\(broken)")
    }
    let again = await site.publish()
    if case .broken = again { expect("also not with another try", head() == before) } else { expect("also not with another try", false, "\(again)") }
    post.set(post.node("related")!, ["herbs"])
    post.save()
    let end = await site.publish()
    expect("the corrected entry goes out", end == .published && head() != before && site.waiting == 0, "\(end)")

    // Somebody takes the last change back on the host
    git(["update-ref", "refs/heads/main", "main~2"], in: host)
    let taken = head()
    _ = await site.update()
    if site.canSend { await site.send() }
    expect(
        "the phone does not send again what somebody took back", head() == taken && site.waiting == 0 && site.drafts.isEmpty,
        "\(site.waiting) \(site.drafts.map(\.id))")
    expect("and shows the state of the website", !post.form.nodes.isEmpty && git(["rev-parse", "HEAD"], in: folder) == taken)
}
