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
    for (name, field, direction) in [("names", "title", "asc"), ("years", "day", "desc")] {
        collections[name] = [
            "name": name, "label": name, "type": "collection", "defaultSort": ["field": field, "direction": direction],
            "fields": ["id": ["kind": "id", "from": "title"], "title": ["kind": "text", "listed": true], "day": ["kind": "date"]],
        ]
        for (i, title) in ["Zug", "ächerli", "Łódź", "3 Könige", "Alp", "Ωmega", "Lugano", "Mürren"].enumerated() {
            let folder = copy.appending(path: "\(name)/\(name)-\(i)")
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let values = i == 7 ? ["title": title] : ["title": title, "day": "\(2020 + i / 3)-05-01"]
            try JSONSerialization.data(withJSONObject: values).write(to: folder.appending(path: "index.json"))
        }
    }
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
    func headings(_ name: String) async throws -> [String] {
        try await site.entries(of: site.parts.first { $0.name == name }!).entries.map { $0.heading ?? "-" }
    }
    let letters = try await headings("names")
    let years = try await headings("years")
    expect("a list by name has its letters, in one piece each", letters == ["#", "A", "A", "L", "L", "M", "Z", "#"], "\(letters)")
    expect("a list by date has its years", years == ["2022", "2021", "2021", "2021", "2020", "2020", "2020", "-"], "\(years)")
    expect("a list with another order has no headings", list.entries.allSatisfy { $0.heading == nil })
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

/// A list of links to entries with a place, such as the stops of a trip: how a row comes, what is near it, and what Publish says about it.
@MainActor func stops(_ content: URL, in folder: URL) async throws {
    let copy = folder.appending(path: "content")
    let schema = copy.appending(path: ".mica/schema.json")
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    try FileManager.default.copyItem(at: content, to: copy)
    var model = try JSONSerialization.jsonObject(with: Data(contentsOf: schema)) as! [String: Any]
    var collections = model["collections"] as! [String: [String: Any]]
    collections["places"] = [
        "name": "places", "label": "Places", "type": "collection",
        "fields": ["id": ["kind": "id", "from": "title"], "title": ["kind": "text"], "at": ["kind": "location"]],
    ]
    collections["trips"] = [
        "name": "trips", "label": "Trips", "type": "collection",
        "fields": [
            "id": ["kind": "id", "from": "title"], "title": ["kind": "text", "required": true], "start": ["kind": "location"],
            "stops": [
                "kind": "repeater", "label": "Stops", "itemLabel": "place",
                "fields": [
                    "place": ["kind": "relation", "label": "Place", "collection": "places", "required": true],
                    "special": ["kind": "boolean", "label": "Special"],
                ],
            ],
            "notes": [
                "kind": "repeater", "label": "Notes", "itemLabel": "text",
                "fields": ["text": ["kind": "text", "label": "Text", "required": true], "open": ["kind": "boolean"]],
            ],
        ],
    ]
    model["collections"] = collections
    try JSONSerialization.data(withJSONObject: model).write(to: schema)
    func write(_ path: String, _ values: [String: Any]) throws {
        let folder = copy.appending(path: path)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try JSONSerialization.data(withJSONObject: values).write(to: folder.appending(path: "index.json"))
    }
    func point(_ longitude: Double) -> [String: Any] {
        ["type": "Feature", "geometry": ["type": "Point", "coordinates": [longitude, 46.8]], "properties": [:]]
    }
    for i in 0..<12 { try write("places/place-\(i)", ["title": "Place \(i)", "at": point(9 + Double(i) / 100)]) }
    try write("trips/one", ["title": "One", "start": point(9.05), "stops": [["place": "place-1", "special": true]]])
    try Workspace.create(from: copy, to: folder.appending(path: "site"))
    let site = try Workspace(folder: folder.appending(path: "site"), remote: .device, author: "You")
    func part(_ name: String) -> Part { site.parts.first { $0.name == name }! }
    try await site.entries(of: part("places"))
    await site.prepare()
    let trip = try site.editor(part("trips"), "one")
    func stops() -> Node { trip.node("stops")! }

    expect("a list with a link as its name starts a row with that choice", stops().firstChoice?.id == "stops.1.place" && stops().firstChoice?.required == true)
    expect("a list with a text as its name does not", trip.node("notes")!.firstChoice == nil)
    let center = trip.center(for: stops().firstChoice!)
    expect("a new row looks near the one before it", center?.name == "Place 1", "\(String(describing: center))")
    let added = trip.addRow(stops(), start: "place-2")
    expect("the choice makes the row", added == "stops.1" && stops().rows?.map(\.title) == ["Place 1", "Place 2"], "\(added)")
    expect("the next one looks near the new one", trip.center(for: stops().firstChoice!)?.name == "Place 2")
    trip.addRow(stops(), start: "place-1")
    trip.dropUntouched("stops.2")
    expect("a row with a choice stays", stops().rows?.count == 3)
    trip.save()
    await site.readDrafts()
    let changes = site.drafts.first?.review.changes ?? []
    expect(
        "Publish names the new rows, and not their empty fields",
        changes.map { [$0.label, $0.before, $0.after] } == [["Stops", "", "Place 2, Place 1"]] && changes[0].isAdded,
        "\(changes)")

    let note = trip.addRow(trip.node("notes")!)
    trip.dropUntouched(note)
    expect("a new row without a value goes", trip.node("notes")!.rows?.isEmpty == true)
    trip.addRow(trip.node("notes")!)
    trip.set(trip.node("notes.0.text")!, "Bring water")
    trip.dropUntouched("notes.0")
    expect("one with a value stays", trip.node("notes")!.rows?.count == 1)
    trip.set(trip.node("stops.1.place")!, nil)
    trip.save()
    await site.readDrafts()
    let flaw = site.drafts.first?.problems.first
    expect(
        "Publish says in which row something is missing",
        flaw?.text.hasPrefix("Stops › 2: ") == true && flaw?.place == "stops.1" && site.drafts.first?.problems.count == 1,
        "\(site.drafts.first?.problems ?? [])")

    for index in [2, 1, 0] { trip.removeRow(stops(), index) }
    let start = trip.center(for: stops().firstChoice!)
    expect("without another row it looks near the entry itself", start?.name == nil && start?.place.longitude == 9.05, "\(String(describing: start))")
    trip.save()
    await site.readDrafts()
    let gone = site.drafts.first?.review.changes.first { $0.label.hasPrefix("Stops") }
    expect("a removed row keeps all that it had", gone?.after.isEmpty == true, "\(site.drafts.first?.review.changes ?? [])")
}
