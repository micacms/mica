import CoreGraphics
import Foundation
import ImageIO
import MicaContent
import MicaGit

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

/// The search in the whole website, with the demo and its two languages.
@MainActor func search(_ demo: URL, in folder: URL) async throws {
    let copy = folder.appending(path: "content")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: demo.appending(path: "content"), to: copy)
    try Workspace.create(from: copy, to: folder.appending(path: "site"))
    let site = try Workspace(folder: folder.appending(path: "site"), remote: .device, author: "You")
    func part(_ name: String) -> Part { site.parts.first { $0.name == name }! }
    func ids(_ words: String) async throws -> [String] { try await site.search(words).groups.flatMap { $0.map(\.id) } }

    let nothing = try await site.search("  ")
    expect("no words find nothing", nothing.isEmpty)
    let bird = try await site.search("bird")
    expect("a title that starts with the word comes first", bird.groups.first?.first?.id == "projects/bird-atlas", "\(bird.groups.map { $0.map(\.id) })")
    expect("and the files with this name are there", !bird.files.isEmpty && bird.files.allSatisfy { $0.name.contains("bird") })
    let capital = try await ids("BÏRD")
    let small = try await ids("bird")
    expect("capital letters and accents make no difference", capital == small && !small.isEmpty)

    // A text in the second paragraph of a formatted text, with signs of Markdoc in it
    let editor = try site.editor(part("projects"), "herbs")
    let story = all(editor.form.nodes).first { $0.kind == "richText" }!
    editor.set(story, "First line.\n\nThe **Zürich** [night market](/a-page) has a snake_case word.\n\n- one\n- two")
    editor.save()
    let market = try await site.search("night zurich")
    let hit = market.groups.first?.first
    expect("two words from a text that was just saved", market.groups.count == 1 && hit?.id == "projects/herbs", "\(market)")
    expect(
        "the hit shows the words without the signs",
        hit?.field?.hasPrefix(story.label) != false && hit?.text?.contains("The Zürich night market has a snake_case word. one two") == true,
        "\(hit?.field ?? "") \(hit?.text ?? "")")
    let address = try await ids("a-page")
    expect("the address of a link is no text", !address.contains("projects/herbs"), "\(address)")
    editor.set(story, "Nothing.")
    editor.save()
    let gone = try await ids("night zurich")
    expect("a text that is gone has no hit", gone.isEmpty, "\(gone)")

    let town = try await site.search("river town")
    let linked = town.groups.flatMap { $0 }.first { $0.id == "posts/a-wall-in-four-days" }
    expect(
        "an entry that links to a hit is there too", linked != nil && town.groups.first?.first?.id == "projects/river-town",
        "\(town.groups.map { $0.map(\.id) })")
    // Another title of a linked entry counts at once, although the entry with the link stays as it is.
    let renamed = try site.editor(part("projects"), "river-town")
    let title = all(renamed.form.nodes).first { $0.kind == "text" && $0.text != nil && !$0.locked }!
    renamed.set(title, "Quokka harbour")
    renamed.save()
    let quokka = try await site.search("quokka")
    let post = quokka.groups.flatMap { $0 }.first { $0.id == "posts/a-wall-in-four-days" }
    expect("with the new title of the linked entry", post?.text == "Quokka harbour" && post?.field != nil, "\(quokka)")
    let removal = try await site.removal(of: part("projects"), "bird-atlas")
    try await site.remove(part("projects"), "bird-atlas", removal, withFiles: false)
    let after = try await ids("bird atlas")
    expect("nor has an entry that is gone", !after.contains("projects/bird-atlas"), "\(after)")
}
