import CoreGraphics
import Foundation
import ImageIO
import MicaContent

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

/// One app opens websites of many ages. One whose content has another form is only to look at.
@MainActor func ages(_ content: URL, in folder: URL) async throws {
    func open(_ name: String, _ change: (inout String) -> Void, photo: String? = nil) async throws -> Workspace {
        let source = folder.appending(path: "\(name)-source")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try FileManager.default.copyItem(at: content, to: source)
        let model = source.appending(path: ".mica/schema.json")
        var text = try String(contentsOf: model, encoding: .utf8)
        change(&text)
        try text.write(to: model, atomically: true, encoding: .utf8)
        if let photo {
            let anna = source.appending(path: "team/anna/index.json")
            var person = try JSONSerialization.jsonObject(with: Data(contentsOf: anna)) as! [String: Any]
            person["photo"] = photo.hasPrefix("{") ? try JSONSerialization.jsonObject(with: Data(photo.utf8)) : photo
            try JSONSerialization.data(withJSONObject: person).write(to: anna)
        }
        let place = folder.appending(path: name)
        try Workspace.create(from: source, to: place)
        return try Workspace(folder: place, remote: .device, author: "You")
    }
    let line = #/"contentVersion": 1,\s*/#
    let now = try await open("now", { _ in })
    let before = try await open("before", { $0.replace(line, with: "") })
    expect("a website with this form, or with no version, can change", [now, before].allSatisfy { $0.age == nil && $0.parts.allSatisfy { $0.locked == nil } })
    let next = try await open("next", { $0.replace(line, with: #""contentVersion": 2, "#) })
    let old = try await open("old", { $0.replace(line, with: "") }, photo: #"{"path": "media/anna.jpg", "alt": "Anna"}"#)
    let text = try await open("text", { $0.replace(line, with: "") }, photo: "media/anna.jpg")
    expect(
        "one with another form is only to look at",
        next.age == .new && [old, text].allSatisfy { $0.age == .old }
            && [next, old, text].allSatisfy { $0.parts.allSatisfy { $0.locked != nil && !$0.sortable } })
    var answers: [String] = []
    for site in [next, old] {
        do { _ = try await site.addToLibrary(photo: phonePhoto(), name: "new") } catch { answers.append(error.localizedDescription) }
        let team = site.parts.first { $0.name == "team" }!
        if try await site.entries(of: team).entries.isEmpty { answers.append("no entries") }
    }
    expect("it says why, and shows its entries", answers == [Age.new.words, Age.old.words], "\(answers)")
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
        expect("each part has an icon", site.parts.allSatisfy { $0.icon != nil } && projects.icon == "gallery", "\(site.parts.map { $0.icon ?? "-" })")
        expect(
            "the groups of the model hold each part once",
            site.groups?.flatMap(\.items).sorted() == site.parts.map(\.name).sorted() && site.groups?.first?.items == ["home", "pages"],
            "\(site.groups?.map(\.items) ?? [])")
        expect("its model names its parts", Workspace.parts(in: site.schema) == Set(site.parts.map(\.name)) && Workspace.parts(in: "{").isEmpty)
        site.ownPreview = demo.appending(path: "preview")
        let preview = try site.preview()
        let path = site.previewPath(of: projects, "bird-atlas", language: language)
        expect("it has a preview with no host", try await !site.updatePreview() && preview != nil && path == "/projects/bird-atlas", path ?? "-")
        expect("the templates are for its model", language == "de" || preview?.bundle.isMade(for: site.schema) == true, "run scripts/demo-preview.sh")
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
        let problems = site.drafts.flatMap { draft in draft.problems.map { "\(draft.id): \($0.text)" } }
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
