import CoreGraphics
import Foundation
import ImageIO
import MicaContent
import MicaGit
import UniformTypeIdentifiers

// Checks the content part without a screen: `forms <clone>` for any website, `run …` for the whole way to the host,
// `large …` for images in Git LFS, `host …` for a real host.
// Start them with scripts/check-forms.sh, check.sh, check-lfs.sh and check-host.sh.
var failed = 0
@MainActor func expect(_ name: String, _ ok: Bool, _ detail: String = "") {
    print(ok ? "ok    \(name)" : "FAIL  \(name) \(detail)")
    if !ok { failed += 1 }
}
@discardableResult func git(_ arguments: [String], in dir: URL) -> String {
    let process = Process()
    let pipe = Pipe()
    process.executableURL = URL(filePath: "/usr/bin/git")
    process.arguments = ["-C", dir.path] + arguments
    process.standardOutput = pipe
    process.standardError = pipe
    try! process.run()
    let out = pipe.fileHandleForReading.readDataToEndOfFile()
    process.waitUntilExit()
    return String(decoding: out, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
}
func all(_ nodes: [Node]) -> [Node] { nodes.flatMap { [$0] + all($0.nodes ?? []) + ($0.rows ?? []).flatMap { all($0.nodes) } } }

/// Where two JSON values differ, for the message of a check.
func differences(_ a: JSON, _ b: JSON) -> String {
    switch (a, b) {
    case (.object(let one), .object(let two)): Set(one.keys).union(two.keys).sorted().map { differences(one[$0] ?? .null, two[$0] ?? .null) }.joined()
    case (.list(let one), .list(let two)) where one.count == two.count: zip(one, two).map(differences).joined()
    default: a == b ? "" : "\n  \(a)\n  \(b)"
    }
}

/// Writes a value again in every document. A save must not change a file whose content is the same.
@MainActor func forms(_ folder: URL) async throws {
    let none = Remote(url: "", hostFingerprints: [], key: DeployKey())
    let site = try Workspace(folder: folder, remote: none, author: "Test")
    var kinds: [String: Int] = [:]
    var documents = 0
    var texts = 0
    var sources = 0
    var opened: [String: Int] = [:]
    for part in site.parts where part.collection && part.locked == nil {
        let new = try site.editor(part, "")
        let missing = new.missing()
        expect(
            "\(part.name): a new entry asks for fields of the form, each once",
            !missing.isEmpty && missing.allSatisfy { new.node($0) != nil } && Set(missing).count == missing.count, "\(missing)")
    }
    for part in site.parts {
        let list = part.collection ? try await site.entries(of: part) : nil
        if let list, !list.unreadable.isEmpty { expect("\(part.name): every entry can be read", false, "\(list.unreadable)") }
        for id in list?.entries.map({ Optional($0.id) }) ?? [nil] {
            let editor = try site.editor(part, id)
            for node in all(editor.form.nodes) { kinds[node.kind, default: 0] += 1 }
            if part.locked != nil { continue }
            documents += 1
            // A formatted text comes back as the web editor writes it, or the app shows its source.
            for node in all(editor.form.nodes) where node.kind == "richText" && node.text != nil {
                guard let (text, _) = editor.richText(node) else {
                    sources += 1
                    continue
                }
                texts += 1
                for case .fixed(let piece) in text.lines.map(\.kind) {
                    guard let type = piece["type"]?.string, ["table", "image", "textBlock"].contains(type) else { continue }
                    opened[type, default: 0] += 1
                    if type == "table" {
                        if RichText.Table(piece)?.node != piece {
                            expect(
                                "\(part.name)/\(id ?? "") \(node.id): a table comes back as it is", false,
                                differences(piece, RichText.Table(piece)?.node ?? .null))
                        }
                    } else if (try? Editor(piece: piece, of: node, in: editor) { _ in }) == nil || editor.card(node, piece) == nil {
                        expect("\(part.name)/\(id ?? "") \(node.id): \(type) opens", false)
                    }
                }
                let before = node.text!
                editor.setRichText(node, text)
                let after = all(editor.form.nodes).first { $0.id == node.id }!.text ?? ""
                if after.trimmingCharacters(in: .whitespacesAndNewlines) != before.trimmingCharacters(in: .whitespacesAndNewlines) {
                    print("      other source: \(part.name)/\(id ?? "") \(node.id)")
                }
                editor.set(node, before)
            }
            if let text = all(editor.form.nodes).first(where: { ["text", "textarea"].contains($0.kind) && $0.text != nil && !$0.locked }) {
                editor.set(text, text.text! + "x")
                editor.set(text, text.text!)
            } else if let first = editor.form.nodes.first(where: { $0.kind == "number" && $0.number != nil }) {
                editor.set(first, first.number!)
            }
            editor.save()
            if editor.hasProblem || editor.problem != nil {
                expect("\(part.name)/\(id ?? "") can be saved", false, editor.problem ?? "\(all(editor.form.nodes).compactMap(\.issue))")
            }
        }
    }
    print(
        "      \(site.parts.count) parts, \(documents) documents, texts: \(texts), as source: \(sources), pieces: \(opened.sorted { $0.key < $1.key }.map { "\($0.key) \($0.value)" }.joined(separator: ", ")), fields: \(kinds.sorted { $0.value > $1.value }.map { "\($0.key) \($0.value)" }.joined(separator: ", "))"
    )
    let status = git(["diff", "--stat"], in: folder)
    expect("a save without a change changes no file", status.isEmpty, "\n" + status + "\n" + String(git(["diff"], in: folder).prefix(1500)))
}

/// A photo as a phone makes it: large, turned, and with the place.
func phonePhoto(_ green: Double = 0.5, red: Double = 0.1, blue: Double = 0.4) -> Data {
    let context = CGContext(
        data: nil, width: 4000, height: 3000, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.displayP3)!,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    context.setFillColor(CGColor(red: red, green: green, blue: blue, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: 4000, height: 3000))
    let out = NSMutableData()
    let target = CGImageDestinationCreateWithData(out, UTType.heic.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(
        target, context.makeImage()!,
        [
            kCGImagePropertyOrientation: 6,
            kCGImagePropertyGPSDictionary: [kCGImagePropertyGPSLatitude: 47.37, kCGImagePropertyGPSLongitude: 8.54],
        ] as CFDictionary)
    CGImageDestinationFinalize(target)
    return out as Data
}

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
    expect("the model gives the parts", site.parts.map(\.name) == ["team", "pricing", "home", "settings"], "\(site.parts.map(\.name))")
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
    text.lines[1].runs = [.init("We "), .init("love ", .bold), .init("your hair", [.bold, .italic]), .init(" *", []), .init("a", link: "https://a.example")]
    text.lines[5].depth = 0
    text.lines.append(.init(.number, start: 3, [.init("Third")]))
    text.lines.insert(.init(.heading(3), [.init("# 1. New")]), at: 0)
    homePage.setRichText(about(), text)
    let changed = about().text!
    expect(
        "a changed text is correct Markdoc",
        changed.hasPrefix(
            "### \\# 1. New\n\n## Welcome\n\nWe **love** _**your hair**_ \\*[a](https://a.example)\n\n- Come in\n- Take a seat\n\n  - with a coffee\n- or without\n\n1. Cut\n2. Wash\n\n> The best"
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
    table.rows[1].cells = [[.init("Mon", .bold)], [.init("9|18", link: "https://a.example")]]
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
        full.contains("![The shop (front)](\(photoPath))\n") && full.contains("| Day | Open |") && full.contains("| **Mon** | [9\\|18](https://a.example) |")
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
        piece: .object(["type": .text("image"), "attrs": .object(["src": .text("/media/a%20b%C3%BC.jpg"), "alt": .text("A")])]), of: story(), in: homePage
    ) { given = $0 }
    expect("an encoded path is the file", field(spaced, "image").files![0].path == "/media/a bü.jpg")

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
    await person.setPhoto(photo(), 0, phonePhoto())
    person.save()
    expect("publish a photo", await site.publish() == .published)
    let path = photo().files![0].path!
    expect("the photo is new, and the description stays", path != "/media/anna.jpg" && photo().files![0].alt == "Anna, owner", path)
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
                && desk.drafts.first?.problems == ["Wird noch verwendet in: Home page. Ändere das zuerst, oder veröffentliche es zusammen."], "\(desk.drafts)")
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
    second.save()
    expect(
        "a document can use an image of the library",
        benPhoto().files![0].path == old && benPhoto().files![0].alt != "" && second.ownFolder == "/media/team/ben/", second.ownFolder)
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
            desk.drafts.first?.problems == ["Wird noch verwendet in: Person: Ben Example. Ändere das zuerst, oder veröffentliche es zusammen."]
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

/// The demo: a website with no project and no network. Its folder can move, as the folder of an app does with an update.
@MainActor func demo(_ content: URL, in folder: URL) async throws {
    let first = folder.appending(path: "first")
    let place = folder.appending(path: "second/demo")
    try Workspace.create(from: content, to: first)
    try FileManager.default.createDirectory(at: place.deletingLastPathComponent(), withIntermediateDirectories: true)
    try FileManager.default.moveItem(at: first, to: place)
    let site = try Workspace(folder: place, remote: .device, author: "You")
    let team = site.parts.first { $0.name == "team" }!
    await site.readDrafts()
    let people = try await site.entries(of: team).entries.count
    expect("the demo starts with all published", site.drafts.isEmpty && site.waiting == 0 && people == 2)
    let anna = try site.editor(team, "anna")
    anna.set(anna.form.nodes.first { $0.id == "role" }!, "Barber and owner")
    let end = await site.publish()
    let status = await site.status()
    expect("the demo publishes with no network", end == .published && site.waiting == 0 && site.connection == nil, "\(end)")
    expect(
        "and shows it in the history", status?.published.map(\.title).last == "First version" && status?.published.count == 2,
        "\(String(describing: status?.published.map(\.title)))")
    let again = try Workspace(folder: place, remote: .device, author: "You")
    let news = await again.update()
    let role = try again.editor(team, "anna").form.nodes.first { $0.id == "role" }?.text
    expect("the next start has it, and finds no news", news == .published && role == "Barber and owner", "\(news)")
}

/// The pages of documents, by the `url` of a model with two languages.
@MainActor func pages(_ content: URL, in folder: URL) async throws {
    let copy = folder.appending(path: "content")
    let file = copy.appending(path: ".mica/schema.json")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: content, to: copy)
    var model = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as! [String: Any]
    var collections = model["collections"] as! [String: [String: Any]]
    var singletons = model["singletons"] as! [String: [String: Any]]
    collections["team"]!["url"] = "/{locale}/team/{id}"
    singletons["home"]!["url"] = "/{locale}"
    (model["collections"], model["singletons"], model["locales"], model["defaultLocale"]) = (collections, singletons, ["de", "en"], "de")
    try JSONSerialization.data(withJSONObject: model).write(to: file)
    try Workspace.create(from: copy, to: folder.appending(path: "site"))
    let site = try Workspace(folder: folder.appending(path: "site"), remote: .device, author: "You")
    func part(_ name: String) -> Part { site.parts.first { $0.name == name }! }
    let found = [
        site.page(of: part("team"), "anna"), site.page(of: part("team"), "anna", language: "en"), site.page(of: part("home"), nil),
        site.page(of: part("home"), nil, language: "en"), site.page(of: part("pricing"), "men"), site.page(of: part("team"), "nobody"),
    ]
    expect("each document has the page of its language", found == ["/team/anna", "/en/team/anna", "/", "/en", nil, nil], "\(found)")
    let ben = try site.editor(part("team"), "ben")
    ben.set(ben.form.nodes.first { $0.id == "role" }!, "Senior barber")
    ben.save()
    await site.readDrafts()
    expect("a draft of an entry keeps its page", site.page(of: part("team"), "ben") == "/team/ben")
    let new = try site.editor(part("team"), "")
    new.set(new.form.nodes.first { $0.id == "name" }!, "Cleo")
    new.save()
    await site.readDrafts()
    expect("an entry that is not published has no page", new.id == "cleo" && site.page(of: part("team"), "cleo") == nil)
}

/// Copies of entries and rows, and what a form says about limits and groups.
@MainActor func copies(_ content: URL, in folder: URL) async throws {
    let copy = folder.appending(path: "content")
    let file = copy.appending(path: ".mica/schema.json")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: content, to: copy)
    var model = try JSONSerialization.jsonObject(with: Data(contentsOf: file)) as! [String: Any]
    var singletons = model["singletons"] as! [String: [String: Any]]
    singletons["settings"]!["fields"] = [
        "name": ["kind": "text", "maxLength": 5], "age": ["kind": "number", "min": 1, "max": 9],
        "day": ["kind": "date", "min": "2026-01-01", "max": "2026-12-31"],
        "more": ["kind": "object", "collapsible": true, "collapsed": true, "fields": ["note": ["kind": "textarea", "rows": 6, "maxLength": 3]]],
    ]
    model["singletons"] = singletons
    // A formatted text gives the rows a key: each row has a file for it.
    var collections = model["collections"] as! [String: [String: Any]]
    var fields = collections["pricing"]!["fields"] as! [String: [String: Any]]
    var groups = fields["items"]!["fields"] as! [String: [String: Any]]
    var services = groups["services"]!["fields"] as! [String: Any]
    services["text"] = ["kind": "richText"]
    groups["services"]!["fields"] = services
    fields["items"]!["fields"] = groups
    collections["pricing"]!["fields"] = fields
    model["collections"] = collections
    try JSONSerialization.data(withJSONObject: model).write(to: file)
    try Workspace.create(from: copy, to: folder.appending(path: "site"))
    let site = try Workspace(folder: folder.appending(path: "site"), remote: .device, author: "You", language: "de")
    func part(_ name: String) -> Part { site.parts.first { $0.name == name }! }
    func value(_ editor: Editor, _ id: String) -> Node { all(editor.form.nodes).first { $0.id == id }! }

    let prices = part("pricing")
    let second = try site.copy(of: "men", in: prices)
    let first = try site.editor(prices, "men")
    expect(
        "a copy has the values, and is not a file yet",
        second.form.title.hasSuffix(" (Kopie)") && value(second, "items").rows?.count == value(first, "items").rows?.count && second.id == nil
            && !second.isUntouched)
    second.set(value(second, "title"), "Children")
    expect("its ID follows the title", value(second, "id").text == "children", "\(value(second, "id").text ?? "-")")
    second.save()
    let entries = try await site.entries(of: prices).entries.map(\.id).sorted()
    expect("a copy is an entry of its own", second.id == "children" && entries == ["children", "men"], "\(entries)")
    let anna = try site.copy(of: "anna", in: part("team"))
    anna.save()
    expect("a copy with the title of a copy gets an ID too", anna.id == "anna-example-kopie", "\(anna.id ?? "-")")
    let unwanted = try site.copy(of: "ben", in: part("team"))
    let isGone = await site.abandon(unwanted)
    let people = try await site.entries(of: part("team")).entries.count
    expect("a copy that nobody wants leaves nothing", isGone && people == 3)

    let before = value(second, "items").rows![0].nodes.first { $0.id == "items.0.services" }!.rows!
    second.copyRow(value(second, "items.0.services"), 0)
    second.set(value(second, "items.0.services.1.name"), "Another one")
    let after = value(second, "items.0.services").rows!
    expect(
        "a copy of a row comes after it, and is its own",
        after.count == before.count + 1 && after[0].title == before[0].title && after[1].title == "Another one"
            && after[1].number?.number == before[0].number?.number, "\(after.map(\.title))")
    second.copyRow(value(second, "items.0.services"), 1)
    second.save()
    let made = try String(contentsOf: folder.appending(path: "site/content/pricing/children/index.json"), encoding: .utf8)
    let keys = made.matches(of: #/"_key": "([^"]+)"/#).map { String($0.1) }
    expect("each row has a key of its own", !keys.isEmpty && Set(keys).count == keys.count, "\(keys)")

    let settings = try site.editor(part("settings"), nil)
    let (name, age, day, more, note) = (
        value(settings, "name"), value(settings, "age"), value(settings, "day"), value(settings, "more"), value(settings, "more.note")
    )
    expect(
        "the form knows the limits",
        name.limit == 5 && age.least == 1 && age.most == 9 && day.earliest == "2026-01-01" && day.latest == "2026-12-31" && more.folds == true
            && more.folded == true && note.lines == 6 && !more.hasIssue)
    settings.set(note, "Too long")
    settings.save()
    expect("a closed group says that something in it is wrong", value(settings, "more").hasIssue && settings.hasProblem)
}

/// Files that are not images, in fields that take one type, two types and all types.
@MainActor func files(_ content: URL, in folder: URL) async throws {
    let copy = folder.appending(path: "content")
    let schema = copy.appending(path: ".mica/schema.json")
    let phone = folder.appending(path: "phone")
    try FileManager.default.createDirectory(at: phone, withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: content, to: copy)
    var model = try JSONSerialization.jsonObject(with: Data(contentsOf: schema)) as! [String: Any]
    var singletons = model["singletons"] as! [String: [String: Any]]
    singletons["settings"]!["fields"] = [
        "pdf": ["kind": "media", "accept": "document", "alt": "optional"], "tracks": ["kind": "media", "accept": ["gpx", "kml"], "multiple": true, "max": 2],
        "all": ["kind": "media"], "image": ["kind": "media", "accept": "image"],
    ]
    model["singletons"] = singletons
    try JSONSerialization.data(withJSONObject: model).write(to: schema)
    try Workspace.create(from: copy, to: folder.appending(path: "site"))
    let site = try Workspace(folder: folder.appending(path: "site"), remote: .device, author: "You")
    let settings = try site.editor(site.parts.first { $0.name == "settings" }!, nil)
    func field(_ id: String) -> Node { settings.form.nodes.first { $0.id == id }! }
    func file(_ name: String, _ data: Data) throws -> URL {
        let url = phone.appending(path: name)
        try data.write(to: url)
        return url
    }
    func add(_ id: String, _ url: URL, _ index: Int = 0) async -> String? {
        await settings.addFile(field(id), index, from: url)
        return settings.fileProblem?.text
    }

    let pdf = Data("%PDF-1.7\nA price list\n".utf8)
    let gpx = Data("<?xml version=\"1.0\"?>\n<gpx version=\"1.1\"></gpx>".utf8)
    expect(
        "a field says what it takes",
        !field("pdf").takesImages && field("pdf").takesFiles && field("all").takesImages && field("all").takesFiles && field("image").takesImages
            && !field("image").takesFiles)
    var problem = await add("pdf", try file("Preisliste Männer 2027.PDF", pdf))
    let path = field("pdf").files?.first?.path ?? "-"
    expect(
        "a PDF comes into the library with its own name",
        problem == nil && path == "/media/preisliste-manner-2027.pdf" && field("pdf").files?.first?.isImage == false
            && (try? Data(contentsOf: site.file(path))) == pdf, "\(problem ?? "") \(path)")
    problem = await add("all", try file("another name.pdf", pdf))
    expect("the library has the same file once", problem == nil && field("all").files?.first?.path == path)
    problem = await add("all", try file("preisliste-manner-2027.pdf", pdf + Data("new".utf8)))
    expect(
        "another file with the same name gets its own", field("all").files?.first?.path == "/media/preisliste-manner-2027-2.pdf",
        field("all").files?.first?.path ?? "-")
    var tracks = [await add("tracks", try file("Tour.gpx", gpx))]
    tracks.append(await add("tracks", try file("tour.kml", Data("<kml xmlns=\"x\"></kml>".utf8)), 1))
    expect(
        "a list takes two types, and is then full",
        tracks == [nil, nil] && field("tracks").files?.compactMap(\.path) == ["/media/tour.gpx", "/media/tour.kml"] && field("tracks").canAdd == false,
        "\(tracks) \(field("tracks").files?.compactMap(\.path) ?? [])")

    let photo = phonePhoto(0.4)
    let png = Data([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) + Data(count: 20)
    let video = Data([0, 0, 0, 24]) + Data("ftypisom0000".utf8)
    var refused: [String] = []
    for (name, data) in [
        ("photo.pdf", photo), ("tour.gpx", gpx), ("film.mp4", video), ("letter.docx", Data([0x50, 0x4B, 3, 4]) + Data(count: 20)),
        ("drawing.svg", Data("<svg xmlns=\"x\"></svg>".utf8)), ("empty.pdf", Data()), ("large.pdf", pdf + Data(count: Editor.largest)),
    ] {
        refused.append(await add("pdf", try file(name, data)) ?? "taken: \(name)")
    }
    expect(
        "the content decides, not the name",
        Set(refused).count == 5 && !refused.contains { $0.hasPrefix("taken") } && refused[0] == refused[1] && refused[3] == refused[4]
            && field("pdf").files?.first?.path == path, "\(refused)")
    problem = await add("all", try file("logo.png", png))
    expect(
        "a PNG stays as it is",
        problem == nil && field("all").files?.first?.path == "/media/logo.png" && (try? Data(contentsOf: site.file("/media/logo.png"))) == png)
    problem = await add("all", try file("IMG_1.JPG", photo))
    expect(
        "a photo becomes one as from the camera",
        problem == nil && field("all").files?.first?.path == "/media/settings.jpg" && field("all").files?.first?.isImage == true,
        field("all").files?.first?.path ?? "-")
    problem = await add("all", try file("table.csv", Data(String(repeating: "x", count: 4095).utf8) + Data("ü;1\n".utf8)))
    expect("a letter at the edge of the first bytes does no harm", problem == nil && field("all").files?.first?.path == "/media/table.csv", problem ?? "")

    // A file that needs a long time, and a person who goes on
    func meanwhile(_ id: String, _ url: URL, _ index: Int = 0, _ act: () -> Void) async -> Bool {
        let way = Task { await settings.addFile(field(id), index, from: url) }
        for _ in 0..<1000 where settings.loading.isEmpty { await Task.yield() }
        let waited = !settings.loading.isEmpty
        act()
        await way.value
        return waited && settings.fileProblem?.place == "\(field(id).id)/\(index)" && settings.loading.isEmpty
    }
    let slow = try file("slow.pdf", pdf + Data(count: 20_000_000))
    let slowTrack = try file("slow.gpx", gpx + Data(repeating: 32, count: 20_000_000))
    var stopped = await meanwhile("all", slow) { settings.setFile(field("all"), 0, path) }
    let now12 = await site.library()
    expect(
        "a newer choice wins over a slow file", stopped && field("all").files?.first?.path == path && !now12.contains { $0.name == "slow.pdf" },
        "\(stopped) \(settings.fileProblem?.text ?? "-")")
    let order = { settings.node("tracks")?.files?.map(\.path) ?? [] }
    let both = order()
    settings.moveRow(field("tracks"), from: 0, to: 2)
    expect("the files of a field change their order", both.count == 2 && order() == both.reversed(), "\(order())")
    settings.moveRow(field("tracks"), from: 1, to: 0)
    let putBack = settings.removeFile(field("tracks"), 0)
    let rest = order()
    putBack()
    expect("a file that went away can come back to its place", rest == [both[1]] && order() == both, "\(rest) \(order())")
    settings.removeFile(field("tracks"), 1)
    stopped = await meanwhile("tracks", slowTrack, 1) { settings.removeFile(field("tracks"), 0) }
    expect(
        "a slow file leaves no hole in a list", stopped && field("tracks").files?.isEmpty != false && !settings.hasProblem,
        "\(stopped) \(field("tracks").files?.count ?? -1)")
    settings.setFile(field("tracks"), 5, "/media/tour.gpx")
    expect("a place after the end is the next one", field("tracks").files?.compactMap(\.path) == ["/media/tour.gpx"])
    problem = await add("tracks", try file("again.gpx", gpx), 1)
    expect("a list takes a file once", problem != nil && field("tracks").files?.count == 1, problem ?? "-")
    settings.setFile(field("tracks"), 1, "/media/tour.kml")
    settings.setFile(field("all"), 0, "/media/table.csv")

    let media = folder.appending(path: "site/content/media")
    let route = Data("{\"type\":\"FeatureCollection\",\"features\":[]}".utf8)
    try route.write(to: media.appending(path: "route.txt"))
    try Data("<svg/>".utf8).write(to: media.appending(path: "code.svg"))
    problem = await add("all", try file("route.geojson", route))
    expect(
        "the same bytes with another type are another file", problem == nil && field("all").files?.first?.path == "/media/route.geojson",
        field("all").files?.first?.path ?? "-")
    let now13 = await site.library()
    expect("the library leaves out what the Mica editor leaves out", now13.contains { $0.name == "route.txt" } && !now13.contains { $0.name == "code.svg" })
    for name in ["route.txt", "code.svg"] { try FileManager.default.removeItem(at: media.appending(path: name)) }
    let ignore = folder.appending(path: "site/.git/info/exclude")
    try Data("*.zip\n".utf8).write(to: ignore)
    problem = await add("all", try file("tracks.zip", Data([0x50, 0x4B, 3, 4]) + Data(count: 20)))
    expect(
        "a file that the project leaves out does not come",
        problem != nil && field("all").files?.first?.path == "/media/route.geojson"
            && !FileManager.default.fileExists(atPath: media.appending(path: "tracks.zip").path), problem ?? "-")
    settings.setFile(field("all"), 0, "/media/table.csv")
    settings.setAlt(field("pdf"), 0, "All prices")

    settings.save()
    await site.readDrafts()
    let shown = await site.preview(path)
    expect("a look at a file has its name", shown?.lastPathComponent == "preisliste-manner-2027.pdf" && site.size(path) == pdf.count)
    let end = await site.publish()
    let sent = git(["ls-tree", "-r", "--name-only", "refs/remotes/origin/main", "content/media"], in: folder.appending(path: "site")).split(separator: "\n").map
    { String($0.dropFirst("content/media/".count)) }
    expect(
        "only the files in use go to the website",
        end == .published && Set(sent) == ["anna.jpg", "shop.jpg", "preisliste-manner-2027.pdf", "tour.gpx", "tour.kml", "table.csv"], "\(end) \(sent)")
    let known = await site.library().first { $0.path == path }
    let uses = try await site.uses()
    expect(
        "the library shows the file and its use",
        known?.type == "pdf" && known?.isImage == false && uses.places(path).count == 1 && uses.descriptions(path) == ["All prices"])
    problem = await add("pdf", try file("new.pdf", pdf + Data("!".utf8)))
    settings.save()
    await site.readDrafts()
    await site.discard(site.drafts[0])
    let now14 = await site.library()
    expect(
        "discard takes the new file away",
        settings.form.nodes.first { $0.id == "pdf" }?.files?.first?.path == path && !now14.contains { $0.name == "new.pdf" }
            && git(["status", "--short"], in: folder.appending(path: "site")).isEmpty)
}

/// What people can filter a list by, and a save that leaves the memory of the reader right.
@MainActor func lists(_ content: URL, in folder: URL) async throws {
    let copy = folder.appending(path: "content")
    let schema = copy.appending(path: ".mica/schema.json")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: content, to: copy)
    var model = try JSONSerialization.jsonObject(with: Data(contentsOf: schema)) as! [String: Any]
    var collections = model["collections"] as! [String: [String: Any]]
    collections["places"] = [
        "name": "places", "label": "Places", "type": "collection",
        "fields": [
            "id": ["kind": "id", "from": "title"], "title": ["kind": "text", "listed": true],
            "kind": [
                "kind": "select", "listed": true,
                "options": [["value": "peak", "label": "Peak"], ["value": "hut", "label": "Hut"], ["value": "lake", "label": "Lake"]],
            ],
            "owner": ["kind": "relation", "collection": "team", "listed": "optional"], "open": ["kind": "boolean", "listed": true],
            "since": ["kind": "date", "listed": "optional"],
            "season": ["kind": "select", "listed": "optional", "options": [["value": "all", "label": "All year"], ["value": "summer", "label": "Summer"]]],
            "near": ["kind": "relation", "collection": "places", "multiple": true],
        ],
    ]
    model["collections"] = collections
    try JSONSerialization.data(withJSONObject: model).write(to: schema)
    func place(_ id: String, _ values: [String: Any]) throws {
        let folder = copy.appending(path: "places/\(id)")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try JSONSerialization.data(withJSONObject: values).write(to: folder.appending(path: "index.json"))
    }
    for i in 0..<200 {
        try place(
            "place-\(i)",
            [
                "title": "Place \(i)", "kind": i % 2 == 0 ? "peak" : "hut", "owner": i == 7 ? "anna" : "ben", "open": i < 50,
                "since": i < 100 ? "2024-05-01" : "2025-05-01", "season": "all", "near": ["place-1"],
            ])
    }
    try Workspace.create(from: copy, to: folder.appending(path: "site"))
    let site = try Workspace(folder: folder.appending(path: "site"), remote: .device, author: "You", language: "de")
    let part = site.parts.first { $0.name == "places" }!
    let list = try await site.entries(of: part)
    let filters = Dictionary(uniqueKeysWithValues: list.filters(with: []).map { ($0.key, $0.choices.map(\.label)) })
    expect(
        "the filters come from the model, with the values that there are",
        filters == ["kind": ["Peak", "Hut"], "owner": ["Anna Example", "Ben Example"], "open": ["Ja", "Nein"], "since": ["2025", "2024"]], "\(filters)")
    let peaks = try await site.matching(part, ["kind": "peak"])
    let some = try await site.matching(part, ["kind": "peak", "open": "true", "since": "2024"])
    let annas = try await site.matching(part, ["owner": "anna"])
    expect(
        "a filter in use stays, also when it has one value",
        list.filters(with: ["kind", "season"]).map(\.key).sorted() == ["kind", "open", "owner", "season", "since"])
    expect("the filters work together", peaks.count == 100 && some.count == 25 && annas == ["place-7"], "\(peaks.count) \(some.count) \(annas)")

    await site.prepare()
    let editor = try site.editor(part, "place-3")
    let near = try site.editor(part, "place-4")
    func field(_ id: String) -> Node { editor.form.nodes.first { $0.id == id }! }
    expect(
        "a relation has its entries by name, and not in the form",
        field("near").options == nil && field("near").collection == "places" && editor.choices(field("near")).count == 200)
    editor.set(field("title"), "Another name")
    editor.set(field("kind"), "lake")
    editor.save()
    let after = try await site.entries(of: part)
    let lakes = try await site.matching(part, ["kind": "lake"])
    expect(
        "a save changes its row, and no other",
        after.entries.count == 200 && zip(after.entries, list.entries).filter { $0 != $1 }.map(\.0.title) == ["Another name"] && lakes == ["place-3"])
    for _ in 0..<200 where near.choices(near.form.nodes.first { $0.id == "near" }!).contains(where: { $0.label == "Place 3" }) {
        try await Task.sleep(for: .milliseconds(10))
    }
    expect(
        "another open form gets the new name", near.choices(near.form.nodes.first { $0.id == "near" }!).first { $0.value == "place-3" }?.label == "Another name"
    )
    await site.readDrafts()
    expect("Git finds the change among the files that the app wrote", site.drafts.map(\.id) == ["places/place-3"] && site.drafts[0].review.changes.count == 2)
    let removal = try await site.removal(of: part, "place-3")
    try await site.remove(part, "place-3", removal, withFiles: false)
    let left = try await site.entries(of: part)
    expect(
        "a removed entry is a draft, and its row is gone at once",
        site.drafts.map(\.review.isRemoved) == [true] && left.entries.count == 199 && site.lists["places"]?.entries.count == 199)
    await site.discard(site.drafts[0])
    let back = try await site.entries(of: part)
    expect(
        "discard brings back what the website has",
        site.drafts.isEmpty && back == list && git(["status", "--short"], in: folder.appending(path: "site")).isEmpty)
}

/// The demo of the app, in both languages: each document is complete, and there is something to find, to translate and to clean up.
@MainActor func showcase(_ demo: URL, in folder: URL) async throws {
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    for language in ["en", "de"] {
        let place = folder.appending(path: language)
        try Workspace.create(from: demo.appending(path: "content"), to: place, model: language == "de" ? demo.appending(path: "schema.de.json") : nil)
        let site = try Workspace(folder: place, remote: .device, author: "You", language: language)
        let projects = site.parts.first { $0.name == "projects" }!
        expect("the demo speaks \(language)", projects.label == (language == "de" ? "Projekte" : "Projects"))
        let list = try await site.entries(of: projects)
        let uses = try await site.uses()
        let files = await site.library()
        expect(
            "it has projects to search and to filter",
            list.entries.count > 7 && list.unreadable.isEmpty && list.filters(with: []).count >= 3 && list.entries.allSatisfy { $0.thumbnail != nil },
            "\(list.filters(with: []).map(\.key))")
        let free = files.filter { uses.isUnused($0.path) }.map(\.name)
        expect("some of its files are free", uses.isKnown && free.count == 3 && free.allSatisfy { $0.hasPrefix("sketch") }, "\(free)")
        await noChange(site, language)
        // A change in each document: Publish then looks at all of them
        var firsts: [String?] = []
        for part in site.parts {
            for id in part.collection ? try await site.entries(of: part).entries.map({ Optional($0.id) }) : [nil] {
                let editor = try site.editor(part, id)
                let text =
                    all(editor.form.nodes).first {
                        ["text", "textarea"].contains($0.kind) && !$0.locked && $0.text?.isEmpty == false && $0.id.hasSuffix(language)
                    } ?? editor.form.nodes.first { $0.id == "name" }!
                if firsts.isEmpty { firsts = all(editor.form.nodes).filter { $0.localized == true }.map { $0.nodes?.first?.id } }
                editor.set(text, text.text! + " 2")
                editor.save()
            }
        }
        await site.readDrafts()
        let problems = site.drafts.flatMap { draft in draft.problems.map { "\(draft.id): \($0)" } }
        expect("each document of it can be published", site.drafts.count == 25 && problems.isEmpty, "\(site.drafts.count) \(problems)")
        expect("its own language comes first", !firsts.isEmpty && firsts.allSatisfy { $0?.hasSuffix(".\(language)") == true }, "\(firsts)")
        let end = await site.publish()
        expect("and Publish works", end == .published, "\(end)")
        try await otherLanguage(
            site, language == "en" ? "de" : "en", model: demo.appending(path: language == "en" ? "schema.de.json" : "content/.mica/schema.json"), in: place)
    }
}

/// The way between places, the entries near one, and the texts that a form can get from another language.
@MainActor func suggestions(_ demo: URL, in place: URL) async throws {
    try Workspace.create(from: demo.appending(path: "content"), to: place)
    let site = try Workspace(folder: place, remote: .device, author: "You")
    let talks = site.parts.first { $0.name == "talks" }!
    let bern = Place(latitude: 46.948, longitude: 7.4474)
    let zurich = Place(latitude: 47.3769, longitude: 8.5417)
    expect("the way between two towns", abs(bern.distance(to: zurich) - 95_500) < 1000 && bern.distance(to: bern) == 0, "\(bern.distance(to: zurich))")
    expect(
        "the model says which list has places",
        talks.place == "place" && site.parts.first { $0.name == "projects" }!.place == nil && site.locales == ["en", "de"], "\(site.locales)")
    let new = try site.editor(talks, "")
    let title = new.form.nodes[0]
    new.set(title.nodes![0], "Here")
    new.set(new.form.nodes.first { $0.id == "start" }!, "2027-01-02T10:00:00+01:00")
    new.setPlace(new.node(talks.place!)!, latitude: bern.latitude, longitude: bern.longitude)
    new.save()
    let list = try await site.entries(of: talks).entries
    let places = list.compactMap(\.place)
    expect("a new entry has the place of the person", new.id == "here" && list.first { $0.id == "here" }?.place == bern, "\(places)")
    expect("a list shows a date in words", list.first { $0.id == "here" }?.summary.hasPrefix("Jan 2, 2027") == true, list[0].summary)
    let near = Nearby(center: bern, metres: 1000, isHere: true).sorted(list)
    let sorted = Nearby(center: zurich, metres: nil, isHere: true).sorted(list)
    expect("only what is near", near.map(\.id) == ["here"], "\(near.map(\.id))")
    let ways = sorted.map { $0.place.map(zurich.distance) ?? .infinity }
    expect("the nearest comes first, and none is lost", sorted.count == list.count && ways == ways.sorted(), "\(ways)")

    try await photoEntry(site, talks)
    try await questions(site)

    // Another language
    let missing = MissingTexts(in: new.form.nodes, to: "de")
    expect(
        "the empty title can come from English",
        missing?.from == "en" && missing?.texts.map { [$0.field, $0.text] } == [["title.de", "Here"]] && MissingTexts(in: new.form.nodes, to: "en") == nil,
        "\(String(describing: missing))")
    let done = new.suggest([("title.de", "Hier"), ("title.en", "Not this")])
    expect(
        "a suggestion fills only what is empty",
        done?.count == 1 && new.node("title.de")?.text == "Hier" && new.node("title.en")?.text == "Here" && new.suggested == ["title.de"], "\(new.suggested)")
    done?.back()
    expect("and goes back", new.node("title.de")?.text?.isEmpty != false && new.suggested.isEmpty)
    let second = new.suggest([("title.de", "Hier")])
    new.set(new.node("title.de")!, "Genau hier")
    second?.back()
    expect("what somebody wrote after it stays", new.node("title.de")?.text == "Genau hier" && new.suggested.isEmpty)
    new.save()
    let person = try site.editor(site.parts.first { $0.name == "settings" }!, nil)
    let photo = all(person.form.nodes).first { $0.kind == "media" }!
    person.setAlt(photo, 0, "")
    person.suggestAlt(photo, 0, "A person")
    expect("a photo gets its description", person.node(photo.id)?.files![0].alt == "A person" && person.suggested == [Editor.place(photo, 0)])
    expect("in the first language of the website", site.language(of: photo, in: person) == "en" && site.language(of: new.node("title.de")!, in: new) == "de")
    expect(
        "no ß in Switzerland",
        localSpelling("Straße", language: "de", region: "CH") == "Strasse" && localSpelling("Straße", language: "de-DE", region: "CH") == "Straße"
            && localSpelling("Straße", language: "de", region: "DE") == "Straße")
}

/// A photo and a file that come into the library before anything uses them, and the icon of the website.
@MainActor func library(_ demo: URL, in place: URL) async throws {
    let icon = demo.appending(path: "icon.png")
    try Workspace.create(from: demo.appending(path: "content"), to: place, icon: icon)
    expect("the icon is in the project", SiteIcon.find(in: place)?.lastPathComponent == "apple-touch-icon.png")
    let page = URL(string: "https://example.com/de/")!
    let html =
        "<link rel='mask-icon' href=/m.svg><link rel=\"icon\" type=\"image/svg+xml\" href=\"/favicon.svg?a=1&amp;b=2\"><LINK href=../touch.png rel=apple-touch-icon sizes=180x180><link rel=stylesheet href=/a.css>"
    expect(
        "the icons of a page, the best one first",
        SiteIcon.links(in: html, at: page).map(\.absoluteString) == [
            "https://example.com/touch.png", "https://example.com/favicon.svg?a=1&b=2", "https://example.com/apple-touch-icon.png",
            "https://example.com/favicon.ico",
        ], "\(SiteIcon.links(in: html, at: page))")
    var site = try Workspace(folder: place, remote: .device, author: "You")
    // Another picture than each one of the demo
    let photo = try Data(contentsOf: icon)
    let one = try await site.addToLibrary(photo: photo, name: "photo-2026-12-26")
    let again = try await site.addToLibrary(photo: photo, name: "photo-2026-12-26")
    expect("a photo goes to the top of the library, once", one == ("/media/photo-2026-12-26.jpg", true) && again == (one.path, false), "\(one) \(again)")
    let track = place.deletingLastPathComponent().appending(path: "Day One.csv")
    try Data("a,b\n1,2\n".utf8).write(to: track)
    let table = try await site.addToLibrary(file: track)
    expect("a file keeps its name", table == ("/media/day-one.csv", true), "\(table)")
    let movie = place.deletingLastPathComponent().appending(path: "film.mp4")
    try (Data([0, 0, 0, 24]) + Data("ftypmp42".utf8) + Data(count: 64)).write(to: movie)
    var refused = ""
    do { _ = try await site.addToLibrary(file: movie) } catch { refused = error.localizedDescription }
    expect("a video does not come", refused.contains("videos"), refused)
    // The app starts again, and somebody chooses a photo in a form and takes it back
    site = try Workspace(folder: place, remote: .device, author: "You")
    await site.readDrafts()
    expect(
        "both wait for Publish after another start",
        site.drafts.map(\.id) == ["media/day-one.csv", "media/photo-2026-12-26.jpg"] && site.drafts.allSatisfy { $0.review.isNew && $0.problems.isEmpty },
        "\(site.drafts.map(\.id))")
    await site.discard(site.drafts[0])
    expect("one goes away again", site.drafts.map(\.id) == ["media/photo-2026-12-26.jpg"])
    let settings = site.parts.first { $0.name == "settings" }!
    let editor = try site.editor(settings, nil)
    let portrait = all(editor.form.nodes).first { $0.kind == "media" }!
    let old = portrait.files![0].path!
    editor.setFile(portrait, 0, one.path)
    editor.save()
    await site.readDrafts()
    expect("a document that uses it has it in its own change", site.drafts.map(\.id) == ["settings/"], "\(site.drafts.map(\.id))")
    editor.setFile(portrait, 0, old)
    editor.setAlt(portrait, 0, portrait.files![0].alt)
    editor.save()
    await site.readDrafts()
    expect("without it, the photo stays for the library", site.drafts.map(\.id) == ["media/photo-2026-12-26.jpg"], "\(site.drafts.map(\.id))")
    let end = await site.publish()
    let files = await site.library()
    expect("Publish sends it", end == .published && site.drafts.isEmpty && files.contains { $0.path == one.path }, "\(end) \(site.drafts.map(\.id))")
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
    let problem = site.drafts.first { $0.entry == id }?.problems.first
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

let arg = CommandLine.arguments
switch arg[1] {
case "forms": try await forms(URL(filePath: arg[2]))
case "host": try await host(arg[2], folder: URL(filePath: arg[3]), reader: URL(filePath: arg[4]), writer: arg.count > 5 ? URL(filePath: arg[5]) : nil)
case "demo":
    try await demo(URL(filePath: arg[2]), in: URL(filePath: arg[3]))
    try await pages(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "pages"))
    try await copies(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "copies"))
    try await files(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "files"))
    try await lists(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "lists"))
case "showcase":
    try await showcase(URL(filePath: arg[2]), in: URL(filePath: arg[3]))
    try await library(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "library"))
    try await suggestions(URL(filePath: arg[2]), in: URL(filePath: arg[3]).appending(path: "suggestions"))
case "safety": try await safety(URL(filePath: arg[2]), in: URL(filePath: arg[3]))
case "speed": try await speed(URL(filePath: arg[2]))
case "large": try await large(Array(arg.dropFirst(2)))
default: try await run(Array(arg.dropFirst(2)))
}
print(failed == 0 ? "All checks passed." : "\(failed) checks failed.")
exit(failed == 0 ? 0 : 1)
