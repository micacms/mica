import CoreGraphics
import Foundation
import ImageIO
import MicaContent
import MicaGit

@MainActor func run(_ arg: [String]) async throws {
    let key = try DeployKey(rawRepresentation: Data(contentsOf: URL(filePath: arg[0])))
    let url = arg[1]
    let offlineUrl = arg[2]
    let bare = URL(filePath: arg[4])
    let other = URL(filePath: arg[5])
    let folder = URL(filePath: arg[6])
    let remote = Remote(url: url, hostFingerprints: [arg[3]], key: key)
    try Workspace.clone(remote, to: folder)
    let site = try Workspace(folder: folder, remote: remote, author: "Test Person")
    func part(_ name: String) -> Part { site.parts.first { $0.name == name }! }
    func onHost(_ path: String) -> String { git(["show", "main:content/\(path)"], in: bare) }
    func price(_ editor: Editor, _ row: Int = 0) -> Node {
        editor.form.nodes.first { $0.id == "items" }!.rows![0].nodes.first { $0.kind == "repeater" }!.rows![row].number!
    }
    func somebodyElse(_ path: String, _ old: String, _ new: String) throws {
        git(["pull", "-q", "--rebase"], in: other)
        let file = other.appending(path: "content/\(path)")
        let text = try String(contentsOf: file, encoding: .utf8)
        guard let range = text.range(of: old, options: .regularExpression) else { fatalError("no \(old)") }
        try text.replacingCharacters(in: range, with: new).write(to: file, atomically: true, encoding: .utf8)
        git(["commit", "-qam", "Somebody else"], in: other)
        git(["push", "-q"], in: other)
    }
    let addresses = [
        "github.com/owner/site", "https://github.com/owner/site/tree/main?x=1", "git@github.com:owner/site.git", " HTTPS://www.GitHub.com/owner/site.git/ ",
        "ssh://git@github.com/owner/site", "ssh://git@github.com:22/owner/site",
    ]
    expect(
        "each form of an address is the same project", addresses.allSatisfy { Address($0)?.text == "github.com/owner/site" },
        "\(addresses.map { Address($0)?.text ?? "-" })")
    expect("a project of GitLab can be in groups", Address("https://gitlab.com/one/two/site/-/tree/main")?.text == "gitlab.com/one/two/site")
    let wrong = [
        "", "owner/site", "github.com", "github.com/owner", "https://example.com/owner/site", "github.com.example.com/owner/site", "gitlab.com/../site",
        "gitlab.com/a b/c", "gitlab.com/a/$(x)", "https://github.com@example.com/a/b",
    ]
    expect("other addresses are not accepted", wrong.allSatisfy { Address($0) == nil }, "\(wrong.compactMap { Address($0)?.text })")

    let prices = "pricing/men/index.json"
    let firstPrice = #""price": [0-9.]+"#
    expect(
        "the model gives the parts, and no groups", site.groups == nil && site.parts.map(\.name) == ["team", "pricing", "home", "settings"],
        "\(site.parts.map(\.name))")
    expect(
        "a list has titles and the listed fields",
        try await site.entries(of: part("team")).entries.contains { $0.title == "Anna Example" && $0.summary == "Owner" && $0.thumbnail == "/media/anna.jpg" })

    // Change a price
    let list = try site.editor(part("pricing"), "men")
    let row = list.form.nodes.first { $0.id == "items" }!.rows![0].nodes.first { $0.kind == "repeater" }!.rows![2]
    expect(
        "a row has its title, its note and its price",
        row.title == "Haircut" && row.summary == "Students" && row.number?.number == 32 && row.number?.unit == "CHF", "\(row)")
    list.set(price(list), 45.0)
    list.save()
    await site.readDrafts()
    expect(
        "the draft says what changed",
        site.drafts.count == 1
            && site.drafts[0].review.changes.map { "\($0.label): \($0.before) → \($0.after)" } == [
                "Groups › Hair › Services › Cut, wash, dry › Price: 99 CHF → 45 CHF"
            ], "\(site.drafts)")
    expect("publish", await site.publish() == .published)
    expect(
        "the commit changes one line", git(["diff", "--numstat", "main~1", "main"], in: bare) == "1\t1\tcontent/\(prices)",
        git(["diff", "--numstat", "main~1", "main"], in: bare))
    print("      " + git(["log", "-1", "--format=%an | %s | %b", "main"], in: bare).replacingOccurrences(of: "\n", with: " "))
    expect("no draft is left", site.drafts.isEmpty && site.waiting == 0)

    // Status
    let status = await site.status()
    expect(
        "the status has the publication, its author and the last contact",
        status?.published.first?.title == "Prices: Men" && status?.published.first?.author == "Test Person" && status?.unsent.isEmpty == true
            && status?.branch == "main" && abs(status?.lastSync?.timeIntervalSinceNow ?? -99) < 60, "\(String(describing: status))")
    expect(
        "the status counts the content",
        status?.entries == 3 && status?.media == 2 && (status?.mediaBytes ?? 0) > 1000 && (status?.bytes ?? 0) > (status?.mediaBytes ?? 0)
            && status?.core.isEmpty == false, "\(String(describing: status))")
    expect("a contact that worked leaves no problem", site.connection == nil && site.problems.isEmpty)

    // Values that are not correct
    let settings = try site.editor(part("settings"), nil)
    let web = all(settings.form.nodes).first { $0.id == "contact.mapsUrl" }!
    settings.set(web, "not an address")
    settings.save()
    await site.readDrafts()
    expect(
        "a wrong web address is not saved, and the field says why",
        settings.hasProblem && site.drafts.isEmpty && all(settings.form.nodes).first { $0.id == web.id }!.issue != nil)
    settings.set(web, web.text)
    settings.save()
    list.set(price(list), Double.infinity)
    expect("a number without an end does not stop the app", list.problem != nil && price(list).number == 45)
    list.set(price(list), nil)
    list.save()
    await site.readDrafts()
    if case .failed = await site.publish() {
        expect("an empty price is a draft, but is not published", site.drafts.first?.problems.count == 1, "\(site.drafts)")
    } else {
        expect("an empty price is not published", false)
    }
    await site.discard(site.drafts[0])
    let restored = try site.editor(part("pricing"), "men")
    expect("discard brings the published price back", site.drafts.isEmpty && price(restored).number == 45)

    expect("the ID of a saved entry is locked", restored.form.nodes.first { $0.kind == "id" }!.locked)

    // Formatted text
    let homePage = try site.editor(part("home"), nil)
    func about() -> Node { homePage.form.nodes.first { $0.id == "about" }! }
    let written = about().text!
    var (text, _) = homePage.richText(about())!
    expect(
        "a text has lines, and a table is one piece",
        text.lines.count == 11 && text.lines[4] == .init(.bullet, depth: 1, [.init("with a coffee")])
            && text.lines.contains { if case .fixed = $0.kind { true } else { false } }, "\(text.lines.count)")
    homePage.setRichText(about(), text)
    expect(
        "a text without a change stays the same", about().text!.trimmingCharacters(in: .newlines) == written.trimmingCharacters(in: .newlines), about().text!)
    text.lines[1].runs = [
        .init("We "), .init("love ", .bold), .init("your hair", [.bold, .italic]), .init(" *", []), .init("a", link: "https://a.example", title: "A \"b\""),
    ]
    text.lines[5].depth = 0
    text.lines.append(.init(.number, start: 3, [.init("Third")]))
    text.lines.insert(.init(.heading(3), [.init("# 1. New")]), at: 0)
    homePage.setRichText(about(), text)
    let changed = about().text!
    expect(
        "a changed text is correct Markdoc",
        changed.hasPrefix(
            "### \\# 1. New\n\n## Welcome\n\nWe **love** _**your hair**_ \\*[a](https://a.example \"A \\\"b\\\"\")\n\n- Come in\n- Take a seat\n\n  - with a coffee\n- or without\n\n1. Cut\n2. Wash\n\n> The best"
        ) && changed.hasSuffix("at the corner!\n\n3. Third\n"), changed)
    expect("and the app reads it back as it is", homePage.richText(about())?.text.document == RichText(document: text.document)?.document)
    homePage.save()
    await site.readDrafts()
    expect(
        "the review shows words, not signs", site.drafts.first?.review.changes.first?.after.contains("We love your hair *a") == true,
        "\(site.drafts.first?.review.changes ?? [])")
    await site.discard(site.drafts[0])
    expect(
        "only a link to an address is accepted",
        site.drafts.isEmpty && homePage.linkProblem("barber") != nil && homePage.linkProblem("https://a.example") == nil)

    // Images, blocks and tables in a text
    func story() -> Node { homePage.form.nodes.first { $0.id == "story" }! }
    var (tale, offers) = homePage.richText(story())!
    let stored = story().text!
    func pieces(_ type: String) -> [JSON] { tale.lines.compactMap { if case .fixed(let node) = $0.kind, node["type"]?.string == type { node } else { nil } } }
    expect(
        "a text knows its blocks",
        offers.map(\.label) == ["Offer"] && homePage.card(story(), pieces("textBlock")[0])?.title == "First cut"
            && homePage.card(story(), pieces("textBlock")[0])?.summary == "Offer")
    homePage.setRichText(story(), tale)
    expect(
        "a block without a change keeps its source", story().text!.trimmingCharacters(in: .newlines) == stored.trimmingCharacters(in: .newlines), story().text!)
    /// A change on the screen of a piece goes into the text, as in the app.
    func open(_ line: Int) throws -> Editor {
        guard case .fixed(let node) = tale.lines[line].kind else { fatalError() }
        return try Editor(piece: node, of: story(), in: homePage) {
            if let node = $0 {
                tale.lines[line].kind = .fixed(node)
                homePage.setRichText(story(), tale)
            }
        }
    }
    let offer = try open(1)
    func field(_ editor: Editor, _ id: String) -> Node { editor.form.nodes.first { $0.id == id }! }
    expect(
        "a block opens as a form", offer.form.title == "Offer" && offer.form.nodes.map(\.id) == ["title", "price", "photo", "text"],
        "\(offer.form.nodes.map(\.id))")
    offer.set(field(offer, "title"), "Second \"cut\"")
    offer.set(field(offer, "price"), 25.0)
    var (inside, _) = offer.richText(field(offer, "text"))!
    inside.lines.append(.init(.fixed(RichText.Table(rows: 2, columns: 2).node)))
    offer.setRichText(field(offer, "text"), inside)
    expect(
        "its values go into the text",
        story().text!.contains("title=\"Second \\\"cut\\\"\"") && story().text!.contains("price=25") && story().text!.contains("For **new** guests."),
        story().text!)
    offer.set(field(offer, "price"), -1.0)
    homePage.save()
    expect(
        "a wrong value in a block is not saved, and both forms say so",
        homePage.hasProblem && story().issue != nil && field(offer, "price").issue != nil && homePage.card(story(), pieces("textBlock")[0])?.issue != nil)
    offer.set(field(offer, "price"), 25.0)
    offer.save()
    expect(
        "the text saves with the block",
        !homePage.hasProblem && (try? String(contentsOf: folder.appending(path: "content/home/story.mdoc"), encoding: .utf8))?.contains("price=25") == true)

    let another = homePage.newBlock(story(), "offer")!
    expect("a new block says what is missing", homePage.card(story(), another)?.title == "Offer" && homePage.card(story(), another)?.issue != nil)
    var place = tale.insert(another, at: 3)
    expect(
        "a new piece goes behind the whole list",
        place == 4 && tale.lines.map(\.kind).filter { $0 == .bullet }.count == 2 && tale.lines[2].kind == .bullet && tale.lines[3].kind == .bullet)
    tale.moveSection(from: tale.sections.firstIndex { $0.contains(place) }!, to: 0)
    expect(
        "a piece moves over a whole list", tale.lines[0].kind == .fixed(another) && tale.lines[3].kind == .bullet && tale.sections.count == 5,
        "\(tale.sections)")
    tale.lines.removeFirst()

    // An image comes into the text with its description only
    var given: JSON?
    let picture = try Editor(piece: .object(["type": .text("image")]), of: story(), in: homePage) { given = $0 }
    await picture.setPhoto(field(picture, "image"), 0, phonePhoto(0.7))
    let photoPath = field(picture, "image").files![0].path!
    expect(
        "an image without a description is not ready", given == nil && field(picture, "image").files![0].issue != nil && photoPath == "/media/home.jpg",
        photoPath)
    picture.setAlt(field(picture, "image"), 0, "The shop [front]")
    expect("with one it is", given?["attrs"]?["alt"]?.string == "The shop (front)", "\(String(describing: given))")
    place = tale.insert(given!, at: 0)
    var table = RichText.Table(rows: 2, columns: 2)
    table.rows[0].cells = [[.init("Day")], [.init("Open")]]
    table.rows[1].cells = [[.init("Mon", .bold)], [.init("9|18", link: "https://a.example", title: "Hours")]]
    table.addColumn(after: 1)
    table.addRow(after: 1)
    table.moveColumn(from: 2, to: 0)
    table.moveRow(from: 1, to: 2)
    table.removeColumn(0)
    _ = tale.insert(table.node, at: place)
    _ = tale.insert(.object(["type": .text("horizontalRule")]), at: 0)
    homePage.setRichText(story(), tale)
    let full = story().text!
    expect(
        "the text has the image, the table and the divider",
        full.contains("![The shop (front)](\(photoPath))\n") && full.contains("| Day | Open |")
            && full.contains("| **Mon** | [9\\|18](https://a.example \"Hours\") |")
            && full.contains("\n---\n"), full)
    let taken = homePage.richText(story())?.text
    let read = taken?.lines.compactMap { if case .fixed(let node) = $0.kind { RichText.Table(node) } else { nil } }.first
    expect(
        "a table comes back with the format of its cells", read?.rows.map(\.cells) == table.rows.map(\.cells), "\(String(describing: read?.rows.map(\.cells)))")
    homePage.save()
    let now1 = (try? await site.uses())
    expect("a photo in a text is used, and its description is known", !homePage.hasProblem && now1?.isUnused(photoPath) == false)
    expect(
        "publish the text with its photo",
        await site.publish() == .published && onHost("home/story.mdoc") == full.trimmingCharacters(in: .newlines)
            && !git(["ls-tree", "main", "content\(photoPath)"], in: bare).isEmpty, onHost("home/story.mdoc"))
    // The path in a text can be encoded: a space, or a letter outside ASCII
    let spaced = try Editor(
        piece: .object(["type": .text("image"), "attrs": .object(["src": .text("/media/a%20b%C3%BC.jpg"), "alt": .text("A"), "title": .text("T")])]),
        of: story(),
        in: homePage
    ) { given = $0 }
    expect("an encoded path is the file", field(spaced, "image").files![0].path == "/media/a bü.jpg")
    spaced.setAlt(field(spaced, "image"), 0, "B")
    expect("an image keeps its title with another description", given?["attrs"]?["alt"]?.string == "B" && given?["attrs"]?["title"]?.string == "T")
    spaced.setFile(field(spaced, "image"), 0, photoPath)
    spaced.setAlt(field(spaced, "image"), 0, "C")
    expect("another image does not get it", given?["attrs"]?["src"]?.string == photoPath && given?["attrs"]?["title"] == nil, "\(String(describing: given))")

    let logo = JSON.object(["type": .text("image"), "attrs": .object(["src": .text("https://a.example/logo.png"), "alt": .text("Logo")])])
    let far = try Editor(piece: logo, of: story(), in: homePage) { given = $0 }
    far.set(far.form.nodes[0], "The logo\n\n- of [A]")
    expect(
        "the description of an image elsewhere changes, and stays one line",
        given?["attrs"]?["alt"]?.string == "The logo - of (A)" && given?["attrs"]?["src"]?.string == "https://a.example/logo.png",
        "\(String(describing: given))")
    var lists = RichText([.init(.bullet, [.init("a")]), .init(.fixed(logo)), .init(.bullet, [.init("b")])])
    expect(
        "a piece that leaves two lists makes them one",
        lists.moveSection(from: 1, to: 2) == 2 && lists.sections.count == 2 && lists.lines[2].kind == .fixed(logo))
    do {
        // A photo that waits for its description
        let waits = try Editor(piece: .object(["type": .text("image")]), of: story(), in: homePage) { given = $0 }
        await waits.setPhoto(field(waits, "image"), 0, phonePhoto(0.9))
        let file = field(waits, "image").files![0].path!
        let ben = try site.editor(part("team"), "ben")
        ben.set(ben.form.nodes[2], "Somebody")
        ben.save()
        await site.readDrafts()
        await site.discard(site.drafts[0])
        let now2 = (try? await site.uses())
        expect(
            "a photo that waits for its description stays", FileManager.default.fileExists(atPath: site.file(file).path) && now2?.isUnused(file) == false, file)
    }
    let before2 = homePage.richText(story())!.text
    expect("the same text is not another one", homePage.otherText(story(), than: before2) == nil)
    git(["pull", "-q", "--rebase"], in: other)
    try somebodyElse("home/story.mdoc", "- Coffee", "- Espresso")
    _ = await site.update()
    expect(
        "an open text gets what somebody else changed",
        homePage.reloads > 0 && homePage.otherText(story(), than: before2)?.lines.contains { $0.runs.first?.text == "Espresso" } == true, "\(homePage.reloads)")

    // The step back after a delete
    do {
        let men = try site.editor(part("pricing"), "men")
        func rows() -> Node { men.form.nodes.first { $0.id == "items" }!.rows![0].nodes.first { $0.kind == "repeater" }! }
        let titles = rows().rows!.map(\.title)
        let keys = rows().rows!.map(\.id)
        let stepBack = men.moveRow(rows(), from: 0, to: 2)
        expect("a row keeps its key when it moves", rows().rows!.map(\.id) == [keys[1], keys[0]] + keys.dropFirst(2), "\(keys) \(rows().rows!.map(\.id))")
        stepBack()
        expect("and when it goes back", rows().rows!.map(\.id) == keys)
        men.copyRow(rows(), 0)
        expect(
            "a copy has a key of its own", Set(rows().rows!.map(\.id)).count == keys.count + 1 && rows().rows![0].id == keys[0] && rows().rows![2].id == keys[1]
        )
        men.removeRow(rows(), 1)
        expect("the others keep theirs when a row goes", rows().rows!.map(\.id) == keys)
        let list = rows()
        expect(
            "a list has a screen of its own", men.form.screen(list.id)?.nodes.map(\.id) == [list.id] && men.form.screen(list.rows![1].path)?.title == titles[1])
        let file = folder.appending(path: "content/pricing/men/index.json")
        let stored = try Data(contentsOf: file)
        let back = men.removeRow(rows(), 1)
        men.save()
        expect("a deleted row is gone", rows().rows!.count == titles.count - 1 && (try? Data(contentsOf: file)) != stored)
        back()
        men.save()
        expect("and it comes back to its place", rows().rows!.map(\.title) == titles && (try? Data(contentsOf: file)) == stored)
        let home = folder.appending(path: "content/team/anna")
        let before = git(["status", "--porcelain"], in: folder)
        let removed = try await site.remove(part("team"), "anna", await site.removal(of: part("team"), "anna"), withFiles: true)
        expect("a deleted entry is gone", !FileManager.default.fileExists(atPath: home.path))
        try await site.putBack(removed)
        expect(
            "and it comes back with its files", git(["status", "--porcelain"], in: folder) == before && FileManager.default.fileExists(atPath: home.path),
            git(["status", "--porcelain"], in: folder))
        await site.readDrafts()
        // A check for news does not lock a form
        let news = Task { await site.update() }
        while !site.isUpdating { await Task.yield() }
        expect("a check for news is not Publish, and locks nothing", !site.isPublishing && !site.isBusy)
        men.set(rows().rows![0].number!, 77.0)
        _ = await news.value
        men.save()
        expect("a change during the check stays", rows().rows![0].number?.number == 77 && site.isDraft(part("pricing"), "men"))
        await site.readDrafts()
        await site.discard(site.drafts.first { $0.entry == "men" }!)
        // Without news, a check leaves an open form as it is: a person can type in it
        let shape = men.shape
        men.set(men.form.nodes[0], "Men and boys ")
        men.save()
        _ = await site.update()
        expect(
            "a check without news does not touch an open form", men.shape == shape && men.form.nodes[0].text == "Men and boys ",
            "\(men.shape) \(shape) \(men.form.nodes[0])")
        await site.readDrafts()
        for draft in site.drafts { await site.discard(draft) }
        expect("but a discard does", men.shape != shape && men.form.nodes[0].text == "Men")
        // Publish while the app asks for news
        men.set(rows().rows![0].number!, 71.0)
        let check = Task { await site.update() }
        while !site.isUpdating { await Task.yield() }
        let sent = await site.publish()
        _ = await check.value
        expect("Publish waits for the check, and then works", sent == .published && onHost("pricing/men/index.json").contains("71"), "\(sent)")
        // The entry of a deleted document that is still on a screen
        let anna = try site.editor(part("team"), "anna")
        let gone = try await site.remove(part("team"), "anna", await site.removal(of: part("team"), "anna"), withFiles: false)
        try await site.putBack(gone)
        anna.set(anna.form.nodes[2], "Owner and founder")
        anna.save()
        await site.readDrafts()
        expect(
            "after the step back, its open form saves again",
            try site.editor(part("team"), "anna") === anna && site.drafts.count == 1 && !site.drafts[0].review.isRemoved)
        await site.discard(site.drafts[0])
        // A new entry that somebody does not want
        let new = try site.editor(part("team"), "")
        expect("a new entry is untouched", new.isUntouched)
        await new.setPhoto(new.form.nodes.first { $0.kind == "media" }!, 0, phonePhoto(0.3))
        new.set(new.form.nodes[0], "Nobody")
        new.save()
        expect("it is a draft from its title on", !new.isUntouched && new.id != nil)
        let isGone = await site.abandon(new)
        expect("the app says that the new entry is gone", isGone)
        await site.readDrafts()
        expect(
            "and Cancel leaves nothing", site.drafts.isEmpty && git(["status", "--porcelain"], in: folder).isEmpty, git(["status", "--porcelain"], in: folder))
    }

    // Photos
    let person = try site.editor(part("team"), "anna")
    func photo() -> Node { person.form.nodes.first { $0.kind == "media" }! }
    await person.setPhoto(photo(), 0, phonePhoto())
    let isEmpty = photo().files![0].alt.isEmpty
    person.setAlt(photo(), 0, "Anna at work")
    await person.setPhoto(photo(), 0, phonePhoto())
    person.save()
    expect("publish a photo", await site.publish() == .published)
    let path = photo().files![0].path!
    expect(
        "a new photo asks for its description, and the same one keeps it", path != "/media/anna.jpg" && isEmpty && photo().files![0].alt == "Anna at work", path
    )
    expect(
        "only the last photo is on the host", git(["diff", "--name-status", "main~1", "main"], in: bare).split(separator: "\n").count == 2,
        git(["diff", "--name-status", "main~1", "main"], in: bare))
    let source = CGImageSourceCreateWithURL(folder.appending(path: "content\(path)") as CFURL, nil)!
    let facts = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as! [CFString: Any]
    expect(
        "the photo is a JPEG, upright, smaller, without the place",
        CGImageSourceGetType(source)! as String == "public.jpeg" && facts[kCGImagePropertyPixelWidth] as? Int == 1800
            && facts[kCGImagePropertyPixelHeight] as? Int == 2400 && facts[kCGImagePropertyGPSDictionary] == nil, "\(facts)")

    // Rows and new entries
    let again = try site.editor(part("pricing"), "men")
    func services() -> Node { again.form.nodes.first { $0.id == "items" }!.rows![0].nodes.first { $0.kind == "repeater" }! }
    again.addRow(services())
    again.set(services().rows![4].nodes[0], "Shave")
    again.set(services().rows![4].number!, 20.5)
    let rows = services().rows!.map(\.title)
    let moveBack = again.moveRow(services(), from: 0, to: 3)
    let moved = services().rows!.map(\.title)
    moveBack()
    expect("a moved row goes back", moved != rows && services().rows!.map(\.title) == rows, "\(moved)")
    again.moveRow(services(), from: 4, to: 0)
    expect("a new row moves to the top", services().rows![0].title == "Shave" && services().rows![0].number?.number == 20.5 && services().rows!.count == 5)
    again.removeRow(services(), 1)
    let new = try site.editor(part("team"), "")
    new.set(new.form.nodes.first { $0.id == "name" }!, "Zoë Müller")
    expect("the ID follows the name", new.form.nodes.first { $0.kind == "id" }!.text == "zoe-mueller", new.form.nodes.first { $0.kind == "id" }!.text ?? "-")
    new.set(new.form.nodes.first { $0.id == "role" }!, "Barber")
    await new.setPhoto(new.form.nodes.first { $0.kind == "media" }!, 0, phonePhoto())
    expect(
        "the library has the same photo once", new.form.nodes.first { $0.kind == "media" }!.files![0].path == path,
        "\(new.form.nodes.first { $0.kind == "media" }!.files!)")
    await new.setPhoto(new.form.nodes.first { $0.kind == "media" }!, 0, phonePhoto(0.7))
    expect("another photo is a new file", new.form.nodes.first { $0.kind == "media" }!.files![0].path != path)
    new.save()
    if case .failed = await site.publish() { expect("a photo needs a description", true) } else { expect("a photo needs a description", false) }
    new.setAlt(new.form.nodes.first { $0.kind == "media" }!, 0, "Zoë")
    expect("publish both", await site.publish() == .published, "\(site.drafts)")
    expect("the new entry is on the host", onHost("team/\(new.id ?? "-")/index.json").contains("Zoë Müller"))

    // No network
    git(["remote", "set-url", "origin", offlineUrl], in: folder)
    let late = try Workspace(folder: folder, remote: Remote(url: offlineUrl, hostFingerprints: [arg[3]], key: key), author: "Test Person")
    let offline = try late.editor(part("pricing"), "men")
    offline.set(price(offline), 46.0)
    if case .waits = await late.publish() {
        expect("without a network the change waits", late.waiting == 1 && late.drafts.isEmpty)
    } else {
        expect("without a network the change waits", false)
    }
    await late.send()
    if case .waits = late.outcome {
        expect("it still waits after a try that is too early", late.waiting == 1)
    } else {
        expect("it still waits after a try that is too early", false)
    }
    let offlineStatus = await late.status()
    expect(
        "the status says why it waits, and what waits", late.connection != nil && late.problems.count == 1 && offlineStatus?.unsent.count == 1,
        "\(late.problems)")
    git(["remote", "set-url", "origin", url], in: folder)
    let back = try Workspace(folder: folder, remote: remote, author: "Test Person")
    await back.readDrafts()
    await back.networkReturned()
    expect(
        "the network is back: the app sends it by itself, and says so",
        back.outcome == .published && back.waiting == 0 && onHost(prices).contains(#""price": 46"#), "\(String(describing: back.outcome))")
    let next = try back.editor(part("home"), nil)
    next.set(all(next.form.nodes).first { $0.id == "hero.tagline" }!, "A newer change")
    next.save()
    expect("a newer change takes the old message away", back.outcome == nil)
    await back.readDrafts()
    if let draft = back.drafts.first { await back.discard(draft) }

    // Somebody else changed the same price
    for (winner, mine, theirs, result) in [(Winner.mine, 51.0, 61, "51"), (.theirs, 52.0, 62, "62")] {
        let one = try Workspace(folder: folder, remote: remote, author: "Test Person")
        let editor = try one.editor(part("pricing"), "men")
        try somebodyElse(prices, firstPrice, #""price": \#(theirs)"#)
        try somebodyElse("home/index.json", #""tagline": "[^"]*""#, #""tagline": "Else \#(theirs)""#)
        editor.set(price(editor), mine)
        let answer = await one.publish()
        expect(
            "the same price asks whose version wins",
            clashes(answer).map(\.id) == ["content/pricing/men"] && clashes(answer)[0].title == "Men" && clashes(answer)[0].label == "Prices"
                && clashes(answer)[0].other?.author == "Somebody Else", "\(answer)")
        expect(
            "the question has both versions, and only what differs",
            clashes(answer).first?.changes.map { "\($0.before) \($0.after)" } == ["\(Int(theirs)) CHF \(Int(mine)) CHF"],
            "\(clashes(answer).first?.changes ?? [])")
        expect("nothing is lost before the answer", onHost(prices).contains(#""price": \#(theirs)"#) && price(editor).number == mine && one.waiting > 0)
        let end = await one.publish(all: winner)
        expect("\(winner) wins", end == .published && onHost(prices).contains(#""price": \#(result)"#) && price(editor).number == Double(result), "\(end)")
        expect("the other change is there too", onHost("home/index.json").contains("Else \(theirs)") && one.waiting == 0 && one.drafts.isEmpty)
    }

    let both = try Workspace(folder: folder, remote: remote, author: "Test Person")
    let prices2 = try both.editor(part("pricing"), "men")
    try await twoClashes(both, price: { price(prices2) }, onHost: onHost, somebodyElse: somebodyElse)

    try await live({ try Workspace(folder: folder, remote: remote, author: "Test Person") }, bare: bare, price: { price($0) }, somebodyElse: somebodyElse)
    await work()
    try await strangers(Workspace(folder: folder, remote: remote, author: "Test Person"))

    // A row that somebody drags
    let sizes: [CGFloat] = [50, 50, 100, 50]
    let drops = [
        (0, 0.0, 0), (0, 20, 0), (0, 30, 1), (0, 80, 1), (0, 110, 2), (0, 999, 3), (3, -40, 3), (3, -60, 2), (3, -999, 0), (2, -20, 2), (2, -30, 1), (2, 30, 3),
    ].map { (DragOrder.target(of: $0.0, offset: $0.1, heights: sizes), $0.2) }
    expect("a dragged row lands where its edge passes the middle of another", drops.allSatisfy { $0.0 == $0.1 }, "\(drops)")
    expect(
        "the way of a dragged row is the height of the rows that it passes",
        DragOrder.distance(from: 0, to: 2, heights: sizes) == 150 && DragOrder.distance(from: 3, to: 1, heights: sizes) == -150
            && DragOrder.distance(from: 1, to: 1, heights: sizes) == 0)

    let tiles = [(0, 90.0, 0.0, 1), (0, 40, 0, 0), (0, 0, 110, 3), (4, -110, -110, 0), (4, 300, 0, 5), (4, 0, 900, 7), (2, 0, -900, 2)].map {
        (DragOrder.tile(of: $0.0, offset: CGSize(width: $0.1, height: $0.2), side: 100, columns: 3, count: 8), $0.3)
    }
    expect("a dragged tile lands at the nearest place", tiles.allSatisfy { $0.0 == $0.1 }, "\(tiles)")
    expect("the way of a tile goes over the rows", DragOrder.way(from: 2, to: 3, side: 100, columns: 3) == CGSize(width: -200, height: 100))

    // The order of a list, and an entry that goes away
    let team = part("team")
    let desk = try Workspace(folder: folder, remote: remote, author: "Test Person", language: "de")
    func people() async -> [String] { (try? await desk.entries(of: team).entries.map(\.id)) ?? [] }
    let first = await people()
    expect(
        "only a list with an order of its own can be arranged", team.sortable && !part("pricing").sortable && first.prefix(2) == ["anna", "ben"], "\(first)")
    try desk.arrange(team, [first[1], first[0]] + first.dropFirst(2))
    await desk.readDrafts()
    expect(
        "the order is a draft with the names",
        await people().prefix(2) == ["ben", "anna"] && desk.drafts.count == 1 && desk.drafts[0].kind == .order
            && desk.drafts[0].review.changes.first?.label == "Reihenfolge"
            && desk.drafts[0].review.changes.first?.before.hasPrefix("Anna Example, Ben Example") == true
            && desk.drafts[0].review.changes.first?.after.hasPrefix("Ben Example, Anna Example") == true, "\(desk.drafts)")
    await desk.discard(desk.drafts[0])
    expect("discard brings the order back", await people() == first && desk.drafts.isEmpty)
    let takeBack = try desk.arrange(team, [first[1], first[0]] + first.dropFirst(2))
    takeBack()
    await desk.readDrafts()
    expect(
        "the way back leaves no draft", await people() == first && desk.drafts.isEmpty && git(["status", "--short"], in: folder).isEmpty,
        git(["status", "--short"], in: folder))
    try desk.arrange(team, [first[1], first[0]] + first.dropFirst(2))
    await desk.readDrafts()
    expect(
        "publish the order", await desk.publish() == .published && onHost("team/_order.json").hasPrefix("[\n  \"ben\",\n  \"anna\""), onHost("team/_order.json")
    )

    let ben = try await desk.removal(of: team, "ben")
    expect("a removal says who links to the entry", ben.referrers == ["Home page"] && ben.files == ["media/shop.jpg"], "\(ben)")
    try await desk.remove(team, "ben", ben, withFiles: false)
    if case .failed = await desk.publish() {
        expect(
            "an entry with a link to it stays on the website",
            desk.drafts.first?.review.isRemoved == true && desk.drafts.first?.review.title == "Ben Example"
                && desk.drafts.first?.problems.map(\.text) == ["Wird noch verwendet in: Home page. Ändere das zuerst, oder veröffentliche es zusammen."],
            "\(desk.drafts)")
    } else {
        expect("an entry with a link to it stays on the website", false)
    }
    await desk.discard(desk.drafts[0])
    expect("discard brings the entry back", await people().contains("ben") && desk.drafts.isEmpty)

    let photoOfAnna = try desk.editor(team, "anna").form.nodes.first { $0.kind == "media" }!.files![0].path!
    let anna = try await desk.removal(of: team, "anna")
    expect("a removal knows the files that nothing else uses", anna.referrers.isEmpty && anna.files == [String(photoOfAnna.dropFirst())], "\(anna)")
    try await desk.remove(team, "anna", anna, withFiles: true)
    expect(
        "the entry and its photo are gone",
        (await people().contains("anna")) == false && !FileManager.default.fileExists(atPath: desk.file(photoOfAnna).path) && desk.drafts.count == 1)
    await desk.discard(desk.drafts[0])
    expect(
        "discard brings the photo back too",
        await people().contains("anna") && FileManager.default.fileExists(atPath: desk.file(photoOfAnna).path)
            && git(["status", "--short"], in: folder).isEmpty, git(["status", "--short"], in: folder))
    let typed = try desk.editor(team, "anna")
    typed.set(typed.form.nodes.first { $0.id == "role" }!, "Late")
    try await desk.remove(team, "anna", await desk.removal(of: team, "anna"), withFiles: true)
    typed.save()
    expect("a late save does not bring the entry back", await people().contains("anna") == false)

    // Somebody else changes the entry at the same time
    try somebodyElse("team/anna/index.json", #""role": "[^"]*""#, #""role": "Founder""#)
    let clash = await desk.publish()
    if case .conflict(let all) = clash {
        expect(
            "a removal of a changed entry asks", all.first { $0.id == "content/team/anna" }.map { $0.remover == .mine && $0.title == "Anna Example" } == true,
            "\(all)")
    } else {
        expect("a removal of a changed entry asks", false, "\(clash)")
    }
    let now3 = await desk.publish(all: .theirs)
    let now4 = await people()
    expect(
        "their version brings back the entry with its photo",
        now3 == .published && onHost("team/anna/index.json").contains("Founder") && now4.contains("anna")
            && FileManager.default.fileExists(atPath: desk.file(photoOfAnna).path) && desk.waiting == 0)
    try await desk.remove(team, "anna", await desk.removal(of: team, "anna"), withFiles: true)
    try somebodyElse("team/anna/index.json", #""role": "[^"]*""#, #""role": "Boss""#)
    _ = await desk.publish()
    let gone = await desk.publish(all: .mine)
    expect(
        "my version takes the entry and its photo off the website",
        gone == .published && !git(["ls-tree", "-r", "--name-only", "main"], in: bare).contains("team/anna")
            && !git(["ls-tree", "-r", "--name-only", "main"], in: bare).contains(String(photoOfAnna)), "\(gone)")
    expect("nothing is left over", git(["status", "--short"], in: folder).isEmpty, git(["status", "--short"], in: folder))

    // The media library: Anna's first photo is in it, and nothing uses it
    func image(_ path: String) async -> LibraryFile? { await desk.library().first { $0.path == path } }
    let old = "/media/anna.jpg"
    let shop = "/media/shop.jpg"
    let now5 = await desk.library()
    let now6 = await image(shop)
    expect("the library has the images, with their folders in words", now5.count == 3 && now6?.folder == "" && now6?.name == "shop.jpg", "\(now5)")
    let known = try await desk.uses()
    expect(
        "it knows where an image is used, and what it shows there",
        known.isKnown && known.places(shop).map(\.title) == ["Person: Ben Example"] && known.places(shop).first?.id == "ben"
            && known.descriptions(shop).count == 1 && known.isUnused(old) && !known.isUnused(shop), "\(known)")
    let now7 = await image(shop)
    do {
        try await desk.remove(now7!)
        expect("an image in use stays", false)
    } catch { expect("an image in use stays", now7 != nil) }
    try await desk.remove(await image(old)!)
    await desk.readDrafts()
    expect(
        "a deleted image is a draft of its own",
        await image(old) == nil && desk.drafts.map(\.id) == ["media/anna.jpg"] && desk.drafts[0].kind == .image && desk.drafts[0].review.isRemoved
            && desk.drafts[0].problems.isEmpty, "\(desk.drafts)")
    await desk.discard(desk.drafts[0])
    expect("discard brings the image back", await image(old) != nil && desk.drafts.isEmpty && git(["status", "--short"], in: folder).isEmpty)

    // An image that the website has, in a second place
    let second = try desk.editor(team, "ben")
    func benPhoto() -> Node { second.form.nodes.first { $0.kind == "media" }! }
    second.setFile(benPhoto(), 0, old)
    second.setAlt(benPhoto(), 0, "Ben")
    second.save()
    expect(
        "a document can use an image of the library",
        benPhoto().files![0].path == old && benPhoto().files![0].alt == "Ben" && second.ownFolder == "/media/team/ben/", second.ownFolder)
    try await desk.remove(await image(shop)!)
    await desk.readDrafts()
    expect("its old image can go now", desk.drafts.count == 2 && desk.drafts.allSatisfy(\.problems.isEmpty), "\(desk.drafts)")
    await desk.discard(desk.drafts.first { $0.kind == .document }!)
    expect(
        "discard of the document brings its old image back", await image(shop) != nil && desk.drafts.isEmpty && git(["status", "--short"], in: folder).isEmpty,
        git(["status", "--short"], in: folder))

    // Somebody else starts to use the image, or changes it, while it is deleted here
    try await desk.remove(await image(old)!)
    try somebodyElse("team/ben/index.json", "/media/shop\\.jpg", old)
    expect("get the change of somebody else", await desk.update() == .published)
    if case .failed = await desk.publish() {
        expect(
            "a deleted image that is in use again stays on the website",
            desk.drafts.first?.problems.map(\.text) == ["Wird noch verwendet in: Person: Ben Example. Ändere das zuerst, oder veröffentliche es zusammen."]
                && onHost("media/anna.jpg") != "", "\(desk.drafts)")
    } else {
        expect("a deleted image that is in use again stays on the website", false)
    }
    await desk.discard(desk.drafts[0])
    try somebodyElse("team/ben/index.json", "/media/anna\\.jpg", shop)
    _ = await desk.update()
    for (winner, isThere) in [(Winner.theirs, true), (.mine, false)] {
        try await desk.remove(await image(old)!)
        git(["pull", "-q", "--rebase"], in: other)
        try phonePhoto(isThere ? 0.2 : 0.3).write(to: other.appending(path: "content/media/anna.jpg"))
        git(["commit", "-qam", "Another photo"], in: other)
        git(["push", "-q"], in: other)
        let answer = await desk.publish()
        if case .conflict = answer {
            expect("a deleted image that somebody changed asks", true)
        } else {
            expect("a deleted image that somebody changed asks", false, "\(answer)")
        }
        let files = { git(["ls-tree", "-r", "--name-only", "main"], in: bare) }
        let before = files()
        let end = await desk.publish(all: winner)
        let now8 = await image(old)
        expect(
            "\(winner) wins, and no other file goes",
            end == .published && files() == (isThere ? before : before.split(separator: "\n").filter { $0 != "content/media/anna.jpg" }.joined(separator: "\n"))
                && (now8 != nil) == isThere && desk.drafts.isEmpty, "\(end) \(files())")
    }

    // Their version of a document uses an image that is deleted here
    let mine = phonePhoto(0.9)
    let bens = try desk.editor(team, "ben")
    func pictureOfBen() -> Node { bens.form.nodes.first { $0.kind == "media" }! }
    await bens.setPhoto(pictureOfBen(), 0, mine)
    bens.setAlt(pictureOfBen(), 0, "Ben")
    bens.save()
    try await desk.remove(await image(shop)!)
    try somebodyElse("team/ben/index.json", #""alt": "[^"]*""#, #""alt": "Ben at work""#)
    if case .conflict = await desk.publish() {
        expect("a new photo and a new description ask", true)
    } else {
        expect("a new photo and a new description ask", false, "\(String(describing: desk.outcome))")
    }
    let now9 = await desk.publish(all: .theirs)
    let now10 = await image(shop)
    expect(
        "their version keeps its image",
        now9 == .published && onHost("team/ben/index.json").contains(shop) && git(["cat-file", "-t", "main:content\(shop)"], in: bare) == "blob"
            && now10 != nil, onHost("team/ben/index.json"))

    // A new photo does not take the path of a deleted image
    await bens.setPhoto(pictureOfBen(), 0, mine)
    bens.setAlt(pictureOfBen(), 0, "Ben")
    bens.save()
    expect("publish the photo of Ben", await desk.publish() == .published)
    let firstPhoto = pictureOfBen().files![0].path!
    await bens.setPhoto(pictureOfBen(), 0, phonePhoto(0.8))
    bens.save()
    try await desk.remove(await image(firstPhoto)!)
    await bens.setPhoto(pictureOfBen(), 0, phonePhoto(0.6))
    bens.save()
    await desk.readDrafts()
    expect(
        "the path of a deleted image stays free until it is published",
        pictureOfBen().files![0].path != firstPhoto && Set(desk.drafts.map(\.id)) == ["team/ben", String(firstPhoto.dropFirst())], "\(desk.drafts.map(\.id))")
    for draft in desk.drafts { await desk.discard(draft) }
    expect(
        "discard of both leaves nothing", git(["status", "--short"], in: folder).isEmpty && pictureOfBen().files![0].path == firstPhoto,
        git(["status", "--short"], in: folder))

    // A photo in a form that cannot be saved yet
    let fresh = try desk.editor(team, "")
    await fresh.setPhoto(fresh.form.nodes.first { $0.kind == "media" }!, 0, phonePhoto(0.4))
    let kept = fresh.form.nodes.first { $0.kind == "media" }!.files![0].path!
    expect("a photo in a form that is not saved is in use", try await desk.uses().places(kept).count == 1, "\(try await desk.uses().places(kept))")
    let now11 = await image(kept)
    do {
        try await desk.remove(now11!)
        expect("and it cannot be deleted", false)
    } catch { expect("and it cannot be deleted", now11 != nil) }
    bens.set(bens.form.nodes.first { $0.id == "role" }!, "Senior barber")
    bens.save()
    expect(
        "publish of another document leaves it on the phone",
        await desk.publish() == .published && FileManager.default.fileExists(atPath: desk.file(kept).path)
            && git(["cat-file", "-t", "main:content\(kept)"], in: bare) != "blob")
    fresh.set(fresh.form.nodes.first { $0.id == "name" }!, "Kim")
    fresh.save()
    await desk.readDrafts()
    await desk.discard(desk.drafts[0])
    expect("discard of the new entry takes its photo along", git(["status", "--short"], in: folder).isEmpty, git(["status", "--short"], in: folder))

    // The messages of the core, in the language of the app
    let german = try desk.editor(part("settings"), nil)
    let map = all(german.form.nodes).first { $0.id == "contact.mapsUrl" }!
    german.set(map, "not an address")
    german.save()
    expect(
        "a message is in the language of the app", all(german.form.nodes).first { $0.id == map.id }?.issue?.hasPrefix("«") == true,
        all(german.form.nodes).first { $0.id == map.id }?.issue ?? "-")
    german.set(map, map.text)
    german.save()

    // Get what others published, with a draft of another document and of the same one
    let last = try Workspace(folder: folder, remote: remote, author: "Test Person")
    let open = try last.editor(part("home"), nil)
    try somebodyElse("home/index.json", #""tagline": "[^"]*""#, #""tagline": "Fresh""#)
    expect("update", await last.update() == .published)
    expect("an open form shows the new text", all(open.form.nodes).first { $0.id == "hero.tagline" }?.text == "Fresh")
    try somebodyElse("home/index.json", #""tagline": "[^"]*""#, #""tagline": "Newer""#)
    open.set(all(open.form.nodes).first { $0.id == "hero.tagline" }!, "My draft")
    expect(
        "update keeps a draft",
        await last.update() == .published && all(open.form.nodes).first { $0.id == "hero.tagline" }?.text == "My draft" && last.drafts.count == 1)
    for draft in last.drafts { await last.discard(draft) }

    // The developer adds a field, and somebody fills it in, while a form is open
    let somebody = try await last.entries(of: team).entries[0].id
    let person2 = try last.editor(team, somebody)
    git(["pull", "-q", "--rebase"], in: other)
    let modelFile = other.appending(path: "content/.mica/schema.json")
    var model = try JSONSerialization.jsonObject(with: Data(contentsOf: modelFile)) as! [String: Any]
    var collections = model["collections"] as! [String: [String: Any]]
    var fields = collections["team"]!["fields"] as! [String: Any]
    fields["bio"] = ["kind": "richText", "label": "About"]
    collections["team"]!["fields"] = fields
    model["collections"] = collections
    try JSONSerialization.data(withJSONObject: model, options: [.prettyPrinted, .sortedKeys]).write(to: modelFile)
    try Data("A **new** text\n".utf8).write(to: other.appending(path: "content/team/\(somebody)/bio.mdoc"))
    git(["add", "-A"], in: other)
    git(["commit", "-qm", "A new field"], in: other)
    git(["push", "-q"], in: other)
    // A new entry without a title is not a file yet: it must not go away
    var unfinished: Editor? = try last.editor(team, "")
    unfinished!.set(unfinished!.form.nodes.first { $0.id == "role" }!, "Barber")
    _ = await last.update()
    expect("a new model waits for an entry that cannot be saved yet", !last.isOutdated && unfinished!.form.nodes.first { $0.id == "role" }?.text == "Barber")
    // The same when the app leaves the screen while a change waits
    try Data("Waits".utf8).write(to: folder.appending(path: "waits.txt"))
    git(["add", "waits.txt"], in: folder)
    git(["-c", "user.name=Test Person", "-c", "user.email=test@example.invalid", "commit", "-qm", "Waits"], in: folder)
    await last.finish()
    expect(
        "a change that waits does not close an entry that cannot be saved yet",
        !last.isOutdated && last.waiting == 1 && last.canSend && unfinished!.form.nodes.first { $0.id == "role" }?.text == "Barber")
    _ = await last.abandon(unfinished!)
    unfinished = nil
    await last.finish()
    git(["pull", "-q", "--rebase"], in: other)
    expect(
        "then it goes out, and the new model comes",
        last.isOutdated && !last.canSend && FileManager.default.fileExists(atPath: other.appending(path: "waits.txt").path))
    person2.set(person2.form.nodes.first { $0.id == "role" }!, "With the old model")
    person2.save()
    expect(
        "a new model closes the open forms: they do not know each field", last.isOutdated && last.isLocked && git(["status", "--short"], in: folder).isEmpty,
        git(["status", "--short"], in: folder))
    let again2 = try Workspace(folder: folder, remote: remote, author: "Test Person")
    let person3 = try again2.editor(team, somebody)
    expect("the website opens again with the new field", person3.form.nodes.first { $0.id == "bio" }?.text?.contains("**new**") == true)
    person3.set(person3.form.nodes.first { $0.id == "role" }!, "With the new model")
    person3.save()
    expect(
        "and a save keeps the new text", git(["status", "--short"], in: folder) == "M content/team/\(somebody)/index.json",
        git(["status", "--short"], in: folder))

    // Somebody else deletes the same entry, and the app looks for the drafts while the news arrive
    let phone = try Workspace(folder: folder, remote: remote, author: "Test Person")
    await phone.readDrafts()
    for draft in phone.drafts { await phone.discard(draft) }
    try await phone.remove(part("team"), somebody, phone.removal(of: part("team"), somebody), withFiles: false)
    let same = try phone.editor(part("pricing"), "men")
    same.set(price(same), 71.0)
    git(["pull", "-q", "--rebase"], in: other)
    git(["rm", "-rq", "content/team/\(somebody)"], in: other)
    git(["commit", "-qm", "Somebody else"], in: other)
    git(["push", "-q"], in: other)
    let news = await phone.update()
    await phone.readDrafts()
    expect(
        "a draft that the website has now is no draft", news == .published && phone.drafts.map(\.id) == ["pricing/men"],
        "\(news) \(phone.drafts.map(\.id)) \(git(["status", "--short"], in: folder))")

    // iOS stopped the app while it wrote the index, and the next look has something to write
    let lock = folder.appending(path: ".git/index.lock")
    let home = folder.appending(path: "content/home/index.json")
    try Data().write(to: lock)
    try Data(contentsOf: home).write(to: home)
    await phone.refresh()
    expect("a lock of Git does not hide a draft", phone.knowsDrafts && phone.drafts.map(\.id) == ["pricing/men"])
    let locked = try Workspace(folder: folder, remote: remote, author: "Test Person")
    await locked.readDrafts()
    expect("also after a start", locked.drafts.map(\.id) == ["pricing/men"])
    try FileManager.default.setAttributes([.modificationDate: Date(timeIntervalSinceNow: -120)], ofItemAtPath: lock.path)
    let restarted = try Workspace(folder: folder, remote: remote, author: "Test Person")
    let sent = await restarted.publish()
    expect("and the start after a minute publishes it", sent == .published && onHost(prices).contains(#""price": 71"#), "\(sent)")

    expect("git finds no damage", git(["fsck", "--no-dangling"], in: folder).range(of: "error|missing|broken", options: .regularExpression) == nil)
}

/// Something typed and taken back is no change, also when the files have another order than the model gives them.
@MainActor func noChange(_ site: Workspace, _ language: String) async {
    var left: [String] = []
    var shown = 0
    for part in site.parts {
        let list = part.collection ? try? await site.entries(of: part) : nil
        let id = list?.entries.first?.id
        guard let editor = try? site.editor(part, id),
            let text = all(editor.form.nodes).first(where: { ["text", "textarea"].contains($0.kind) && !$0.locked && $0.text?.isEmpty == false })
        else {
            left.append(part.name)
            continue
        }
        editor.set(text, text.text! + " 2")
        editor.save()
        await site.readDrafts()
        if site.drafts.count == 1, site.drafts[0].review.changes.count == 1 { shown += 1 }
        editor.set(text, text.text!)
        editor.save()
        await site.readDrafts()
        left += site.drafts.map(\.id)
    }
    expect("a change shows, and without it there is nothing to publish (\(language))", shown == site.parts.count && left.isEmpty, "\(shown) \(left)")
    // A draft from a version of the app that did not know this
    let file = site.folder.appending(path: "content/settings/index.json")
    let before = try! Data(contentsOf: file)
    let sorted = try! JSONSerialization.data(withJSONObject: JSONSerialization.jsonObject(with: before), options: [.sortedKeys, .prettyPrinted])
    try! sorted.write(to: file)
    let again = try! Workspace(folder: site.folder, remote: .device, author: "You", language: language)
    await again.readDrafts()
    expect(
        "a file with another order goes back to its old form", sorted != before && again.drafts.isEmpty && (try? Data(contentsOf: file)) == before,
        "\(again.drafts.map(\.id))")
}

/// A person chooses the other language while a form with a wrong value and a draft are open.
@MainActor func otherLanguage(_ site: Workspace, _ language: String, model: URL, in place: URL) async throws {
    func isRight(_ text: String?) -> Bool {
        text.map { $0.contains("fehlt noch") == (language == "de") && $0.contains("is required") == (language == "en") } == true
    }
    let projects = site.parts.first { $0.name == "projects" }!
    let id = try await site.entries(of: projects).entries[0].id
    let editor = try site.editor(projects, id)
    let year = all(editor.form.nodes).first { $0.kind == "number" }!
    editor.set(year, "abc")
    editor.save()
    let before = editor.node(year.id)?.issue
    await site.speak(language)
    let after = editor.node(year.id)?.issue
    expect("an open form gives its problem in the other language", before != nil && after != nil && before != after, "\(before ?? "-") \(after ?? "-")")
    await site.take(model: model, message: "Language")
    expect("a form with a wrong value keeps the old model", !site.isOutdated && editor.hasProblem)
    editor.set(year, 2020)
    let title = all(editor.form.nodes).first { $0.kind == "text" && $0.required && !$0.locked && $0.text?.isEmpty == false }!
    editor.set(title, "")
    editor.save()
    await site.readDrafts()
    let problem = site.drafts.first { $0.entry == id }?.problems.first?.text
    expect("a draft gives its problem in the other language", isRight(problem), "\(problem ?? "-")")
    await site.take(model: model, message: "Language")
    let again = try Workspace(folder: place, remote: .device, author: "You", language: language)
    await again.readDrafts()
    expect(
        "the other model opens again, and the draft is still there",
        site.isOutdated && again.parts.first { $0.name == "projects" }?.label == (language == "de" ? "Projekte" : "Projects") && again.drafts.count == 1
            && again.waiting == 1, "\(again.drafts.count) \(again.waiting)")
    await again.send()
    expect("and the model goes to the host", again.waiting == 0 && again.drafts.count == 1, "\(again.waiting)")
}
