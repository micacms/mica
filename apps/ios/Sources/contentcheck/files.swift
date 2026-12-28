import CoreGraphics
import Foundation
import ImageIO
import MicaContent
import MicaGit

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

/// A photo and a file that come into the library before anything uses them, and the icon of the website.
@MainActor func library(_ demo: URL, in place: URL) async throws {
    let icon = demo.appending(path: "icon.png")
    try Workspace.create(from: demo.appending(path: "content"), to: place, icon: icon)
    expect("the icon is in the project", SiteIcon.find(in: place)?.lastPathComponent == "apple-touch-icon.png")
    let images = place.appending(path: "public/images")
    let moved = images.appending(path: "apple-touch-icon.png")
    let usual = place.appending(path: "public/apple-touch-icon.png")
    try FileManager.default.createDirectory(at: images, withIntermediateDirectories: true)
    try FileManager.default.moveItem(at: usual, to: moved)
    expect("the icon is in a folder of the public files", SiteIcon.find(in: place)?.path.hasSuffix("/public/images/apple-touch-icon.png") == true)
    try FileManager.default.moveItem(at: moved, to: usual)
    try FileManager.default.removeItem(at: images)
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
