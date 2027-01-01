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
    try FileManager.default.createDirectory(at: source.appending(path: "posts/new-pencils/media"), withIntermediateDirectories: true)
    try "A plan.\n".write(to: source.appending(path: "posts/new-pencils/media/plan.txt"), atomically: true, encoding: .utf8)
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
    // The temporary folder is below `/var` and `/private/var`, as the folders of a phone are
    let read = PreviewContent(of: folder.appending(path: "content"))
    expect(
        "the preview reads the content by its paths from the root", read.texts["projects/herbs/index.json"]?.isEmpty == false,
        read.texts.keys.sorted().prefix(3).joined(separator: ", "))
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

    // Numbers as people type them
    let (us, german) = ([Locale(identifier: "en_US")], [Locale(identifier: "de_DE")])
    let numbers: [(String, [Locale], Double?)] = [
        ("1,200", us, nil), ("1.200", us, 1.2), ("1.200", german, nil), ("1,200", german, 1.2), ("1,2", us, 1.2), ("0,125", us, 0.125), ("-1,200", us, nil),
        ("1200,5", us, 1200.5), (" 7 ", us, 7), ("1,200.50", us, nil), ("1e999", us, nil), ("", us, nil),
    ]
    let wrong = numbers.filter { TypedNumber.read($0.0, $0.1) != $0.2 }
    expect("a number with a comma is never a thousand times too small", wrong.isEmpty, "\(wrong.map(\.0))")

    // The hosts that a preview can use
    let hosts = ["https://tiles.example.com", "https://*.maps.example/v1/", "*", "https:", "http://a.example", "https://b.example; form-action *"]
    let manifest = try JSONDecoder().decode(
        PreviewBundle.Manifest.self,
        from: JSONSerialization.data(withJSONObject: ["entry": "", "root": "", "site": "", "hosts": hosts, "model": ""] as [String: Any]))
    func opens(_ address: String) -> Bool { manifest.opens(URL(string: address)!) }
    expect("a preview opens only the hosts that it names", manifest.openHosts == Array(hosts.prefix(2)), "\(manifest.openHosts)")
    expect(
        "and no host with a similar name",
        opens("https://tiles.example.com/1.png") && opens("https://a.maps.example/v1/x")
            && !["https://tiles.example.com.evil.example/", "http://tiles.example.com/", "https://a.maps.example/v2", "https://evilmaps.example/v1/"]
                .contains(where: opens)
    )

    // A folder that Git or a discard left behind
    do {
        func new() throws -> Editor {
            let one = try site.editor(part("people"), "")
            one.set(all(one.form.nodes).first { $0.id == "name" }!, "Sam Example")
            one.save()
            return one
        }
        let one = try new()
        await site.readDrafts()
        await site.discard(site.drafts[0])
        try FileManager.default.createDirectory(at: folder.appending(path: "content/people/sam-example"), withIntermediateDirectories: true)
        let two = try new()
        let three = try new()
        expect(
            "an entry gets its ID again after a discard", [one, two, three].map(\.id) == ["sam-example", "sam-example", "sam-example-2"], "\(two.id ?? "-")")
        await site.readDrafts()
        for draft in site.drafts { await site.discard(draft) }
    }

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
    /// Somebody else deletes a project, and all links to it.
    func remove(_ project: String) throws {
        git(["rm", "-qr", "content/projects/\(project)"], in: other)
        git(["rm", "-q", "--ignore-unmatch", "content/projects/_order.json"], in: other)
        for file in try FileManager.default.subpathsOfDirectory(atPath: other.appending(path: "content").path)
        where file.hasSuffix(".json") && !file.hasPrefix(".mica") {
            let path = other.appending(path: "content/\(file)")
            let text = try String(contentsOf: path, encoding: .utf8)
            // Nothing else links to it there.
            let clean = text.replacing(try Regex(#""\#(project)",?\s*"#), with: "").replacing(#/,(\s*\])/#) { $0.1 }
            if clean != text { try clean.write(to: path, atomically: true, encoding: .utf8) }
        }
        git(["add", "-A"], in: other)
        git(["commit", "-qm", "Without \(project)"], in: other)
        git(["push", "-q"], in: other)
    }
    let first = await site.publish()
    expect("then it works again", first == .published, "\(first)")
    git(["pull", "-q"], in: other)
    try remove("corner-coffee")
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

    // My version loses in a conflict, and comes back
    git(["fetch", "-q"], in: other)
    git(["reset", "-q", "--hard", "origin/main"], in: other)
    let file = "content/projects/herbs/index.json"
    func onHost() -> String { git(["show", "main:\(file)"], in: host) }
    let year = #/"year": *[0-9]+/#
    let theirs = try String(contentsOf: other.appending(path: file), encoding: .utf8).replacing(year, with: #""year": 1901"#)
    try theirs.write(to: other.appending(path: file), atomically: true, encoding: .utf8)
    git(["commit", "-qam", "Another year"], in: other)
    git(["push", "-q"], in: other)
    let project = try site.editor(part("projects"), "herbs")
    project.set(project.node("year")!, 2001.0)
    let cover = project.node("cover")!
    await project.setPhoto(cover, 0, phonePhoto(0.7))
    expect("another photo starts without the description of the old one", cover.files![0].alt != "" && project.node("cover")!.files![0].alt == "")
    project.setAlt(cover, 0, "Herbs in a row")
    let photo = project.node("cover")!.files![0].path!
    project.save()
    let clash = clashes(await site.publish())
    let lost = await site.publish(["content/projects/herbs": .theirs])
    expect(
        "the version that loses stays on the phone",
        clash.count == 1 && lost == .published && onHost().contains("1901") && site.kept.map(\.name.title) == [clash[0].title] && site.drafts.isEmpty
            && project.node("year")?.number == 1901, "\(lost) \(site.kept)")
    try? FileManager.default.removeItem(at: folder.appending(path: "content\(photo)"))
    site = nil
    site = try await open()
    for _ in 0..<50 where site.kept.isEmpty { try await Task.sleep(for: .milliseconds(20)) }
    expect("also after another start", site.kept.count == 1)
    guard let mine = site.kept.first else { return }
    let form = try site.editor(part("projects"), "herbs")
    form.set(form.node("year")!, 1955.0)
    form.save()
    await site.readDrafts()
    let blocked = await site.bringBack(mine)
    expect(
        "it does not replace another open change", blocked != .published && site.isBlocked(mine) && form.node("year")?.number == 1955 && site.kept.count == 1)
    await site.discard(site.drafts[0])
    let back = await site.bringBack(mine)
    expect(
        "it comes back as a draft, with its photo",
        back == .published && site.drafts.map(\.id) == ["projects/herbs"] && form.node("year")?.number == 2001 && site.kept.isEmpty
            && form.node("cover")?.files?.first?.path == photo && FileManager.default.fileExists(atPath: folder.appending(path: "content\(photo)").path),
        "\(back) \(site.drafts.map(\.id))")
    let out = await site.publish()
    expect("and can go to the website", out == .published && onHost().contains("2001"), "\(out)")

    // A publication that the website does not take is a draft again
    func texts(_ path: String) -> String {
        let place = folder.appending(path: path)
        return ((try? FileManager.default.subpathsOfDirectory(atPath: place.path)) ?? [])
            .compactMap { try? String(contentsOf: place.appending(path: $0), encoding: .utf8) }.joined()
    }
    git(["pull", "-q"], in: other)
    try remove("herbs")
    let story = try site.editor(part("posts"), try await site.entries(of: part("posts")).entries[0].id)
    story.set(story.node("related")!, ["herbs"])
    story.save()
    let lone = try await site.addToLibrary(photo: phonePhoto(0.9), name: "lone")
    let stuck = await site.publish()
    let start = head()
    let isStuck = if case .broken = stuck { site.waiting == 1 } else { false }
    await site.takeBack()
    expect(
        "what the website does not take can be a draft again, with a photo from the library",
        isStuck && site.waiting == 0 && site.outcome == nil && Set(site.drafts.map(\.kind)) == [.document, .image]
            && FileManager.default.fileExists(atPath: folder.appending(path: "content\(lone.path)").path), "\(stuck) \(site.waiting) \(site.drafts.map(\.id))")
    for draft in site.drafts { await site.discard(draft) }
    expect(
        "and then somebody can discard it",
        site.drafts.isEmpty && head() == start && !texts("content/posts").contains("\"herbs\"")
            && !FileManager.default.fileExists(atPath: folder.appending(path: "content\(lone.path)").path),
        "\(site.drafts.map(\.id))"
    )

    // Somebody else publishes a document while the phone has it in a form with a wrong value
    let talkFile = "content/talks/posters-for-small-stages/index.json"
    func talkOnHost() -> String { git(["show", "main:\(talkFile)"], in: host) }
    func somebodyElse(_ old: String, _ new: String) throws {
        git(["pull", "-q"], in: other)
        let path = other.appending(path: talkFile)
        let text = try String(contentsOf: path, encoding: .utf8)
        try text.replacing(try Regex(old), with: new).write(to: path, atomically: true, encoding: .utf8)
        git(["commit", "-qam", "Another talk"], in: other)
        git(["push", "-q"], in: other)
    }
    var talk = try site.editor(part("talks"), "posters-for-small-stages")
    talk.set(talk.node("tickets")!, "not an address")
    talk.save()
    try somebodyElse(#""venue": "[^"]*""#, #""venue": "Their venue""#)
    site = nil
    // The news can come before the form is open again
    site = try Workspace(folder: folder, remote: .device, author: "You")
    _ = await site.update()
    talk = try site.editor(part("talks"), "posters-for-small-stages")
    expect("the form is still there after the news", talk.hasProblem && talk.node("tickets")?.text == "not an address")
    talk.set(talk.node("tickets")!, "https://a.example/tickets")
    let both = await site.publish()
    expect(
        "the change of somebody else is not lost, and both go out",
        both == .published && talkOnHost().contains("Their venue") && talkOnHost().contains("https://a.example/tickets")
            && talk.node("venue")?.text == "Their venue", "\(both) \(talkOnHost())")
    talk.set(talk.node("seats")!, 80.0)
    talk.set(talk.node("tickets")!, "not an address")
    talk.save()
    try somebodyElse(#""seats": [0-9]+"#, #""seats": 70"#)
    _ = await site.update()
    talk.set(talk.node("tickets")!, "https://a.example/tickets")
    let asks = clashes(await site.publish())
    expect("the same field is a question", asks.map(\.id) == ["content/talks/posters-for-small-stages"] && talkOnHost().contains(#""seats": 70"#), "\(asks)")
    let answer = await site.publish(all: .theirs)
    expect("and the answer counts", answer == .published && talk.node("seats")?.number == 70, "\(answer)")

    // The website gets a newer Mica: first a part with a field that this app does not know, then another form of the content
    let model = "content/.mica/schema.json"
    func newModel(_ change: (String) -> String) throws {
        git(["pull", "-q"], in: other)
        let path = other.appending(path: model)
        try change(String(contentsOf: path, encoding: .utf8)).write(to: path, atomically: true, encoding: .utf8)
        git(["commit", "-qam", "Another model"], in: other)
        git(["push", "-q"], in: other)
    }
    let known = try String(contentsOf: other.appending(path: model), encoding: .utf8)
    talk.set(talk.node("seats")!, 75.0)
    talk.save()
    try newModel { text in
        var all = try! JSONSerialization.jsonObject(with: Data(text.utf8)) as! [String: Any]
        var parts = all["collections"] as! [String: Any]
        var talks = parts["talks"] as! [String: Any]
        var fields = talks["fields"] as! [String: Any]
        fields["later"] = ["kind": "hologram"]
        talks["fields"] = fields
        parts["talks"] = talks
        all["collections"] = parts
        return String(decoding: try! JSONSerialization.data(withJSONObject: all, options: [.prettyPrinted, .sortedKeys]), as: UTF8.self)
    }
    _ = await site.update()
    site = nil
    site = try await open()
    await site.readDrafts()
    let locked = await site.publish()
    expect(
        "a draft of a part that is locked now does not go out",
        part("talks").locked != nil && site.drafts.count == 1 && !site.drafts[0].problems.isEmpty && locked != .published
            && talkOnHost().contains(#""seats": 70"#),
        "\(part("talks").locked ?? "-") \(site.drafts.map(\.problems)) \(locked)")
    await site.discard(site.drafts[0])
    try newModel { _ in known }
    _ = await site.update()
    site = nil
    site = try await open()
    talk = try site.editor(part("talks"), "posters-for-small-stages")
    talk.set(talk.node("seats")!, 76.0)
    try newModel { $0.replacing(#/"contentVersion": 1/#, with: #""contentVersion": 2"#) }
    let isNewer = head()
    let late = await site.publish()
    expect("nothing goes to a website with a newer form of the content", late == .failed(Age.new.words) && head() == isNewer, "\(late)")
    site = nil
    site = try await open()
    await site.readDrafts()
    await site.networkReturned()
    let later = await site.publish()
    expect(
        "also not after another start, and the change stays on the phone",
        site.age == .new && !site.canSend && later == .failed(Age.new.words) && head() == isNewer && site.waiting == 1, "\(later) \(site.waiting)")
    try newModel { _ in known }
    _ = await site.update()
    site = nil
    site = try await open()
    await site.readDrafts()
    let atLast = await site.publish()
    expect("it goes out when the app knows the form", atLast == .published && talkOnHost().contains(#""seats": 76"#), "\(atLast)")

    // An entry with a file in a folder of its own
    let plan = "content/posts/new-pencils/media/plan.txt"
    let isThere = { FileManager.default.fileExists(atPath: folder.appending(path: plan).path) }
    let hadPlan = isThere() && !git(["ls-tree", "main", plan], in: host).isEmpty
    func delete() async throws {
        try await site.remove(part("posts"), "new-pencils", try await site.removal(of: part("posts"), "new-pencils"), withFiles: false)
    }
    try await delete()
    await site.discard(site.drafts[0])
    expect("an entry comes back with all its files", hadPlan && isThere() && site.drafts.isEmpty, "\(site.drafts.map(\.id))")
    try await delete()
    let isGone = await site.publish()
    expect(
        "a deleted entry leaves no file on the website",
        isGone == .published && git(["ls-tree", "-r", "main", "content/posts/new-pencils/"], in: host).isEmpty
            && git(["status", "--porcelain", "content"], in: folder).isEmpty, "\(isGone) \(git(["status", "--porcelain"], in: folder))")
}

/// Paths and texts that come from somebody else.
@MainActor func strangers(_ site: Workspace) async throws {
    let good = ["/media/anna.jpg", "/media/team/Zürich 1.jpg", "/media/..hidden/a.b"]
    let bad = [
        "/media/../home/index.json", "/media/../../.git/config", "/media//a.jpg", "/media/./a.jpg", "/media", "/media/", "media/a.jpg", "/other/a.jpg",
        "/media/a\\b.jpg", "/media/a\0.jpg", "/media/.GIT/config", "/media/x/../\u{301}../\u{301}../y", "",
    ]
    expect("only paths in the library are files", good.allSatisfy(Workspace.isMediaPath) && !bad.contains(where: Workspace.isMediaPath))
    var opened: [String] = []
    for path in bad {
        let copy = await site.preview(path)
        if copy != nil || site.size(path) != nil || site.file(path).path != "/dev/null" { opened.append(path) }
    }
    expect("another path from the content opens nothing", opened.isEmpty, "\(opened)")

    // A link in the project that leaves the content
    let link = site.folder.appending(path: "content/media/link.json")
    try FileManager.default.createSymbolicLink(at: link, withDestinationURL: site.folder.appending(path: ".git/config"))
    let copy = await site.preview("/media/link.json")
    expect("nor does a link that leaves the content", copy == nil && site.file("/media/link.json").path == "/dev/null")
    try FileManager.default.removeItem(at: link)

    let lines = ["a\r\nb", "a\rb", "a\u{2028}b", "a\u{2029}b", "a\u{B}b", "a\nb"]
    expect("each kind of new line becomes the same", lines.allSatisfy { $0.plainLines == "a\nb" } && "a\r\n\r\nb é 👩‍👩‍👧".plainLines == "a\n\nb é 👩‍👩‍👧")
}
