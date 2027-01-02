import Foundation
import MicaContent

/// What the assistant for a new entry asks for.
@MainActor func questions(_ site: Workspace) async throws {
    func part(_ name: String) -> Part { site.parts.first { $0.name == name }! }
    let project = try site.editor(part("projects"), "")
    expect("a new entry asks for what it must have, the title first", project.missing() == ["title", "cover", "kind"], "\(project.missing())")
    let title = project.node("title")!.nodes!
    project.set(title[1], "Hütte im Schnee")
    expect("the title in another language alone is not enough", project.missing().first == "title", "\(project.missing())")
    project.set(title[0], "!!!")
    expect("a title without letters gives no address", project.missing().first == "title", "\(project.missing())")
    project.set(title[0], "A hut in the snow")
    expect("an answer takes its question away", project.missing() == ["cover", "kind"], "\(project.missing())")
    await project.setPhoto(project.node("cover")!, 0, cameraPhoto(taken: nil, green: 0.3))
    expect("a photo needs its description too", project.missing().first == "cover", "\(project.missing())")
    project.setAlt(project.node("cover")!, 0, "A hut")
    project.set(project.node("kind")!, project.node("kind")!.options![0].value)
    expect("then nothing is missing", project.missing().isEmpty, "\(project.missing())")
    project.save()
    await site.readDrafts()
    expect(
        "and Publish agrees", project.id == "a-hut-in-the-snow" && site.drafts.first { $0.entry == project.id }?.problems.isEmpty == true,
        "\(project.id ?? "-") \(site.drafts.map(\.problems))")

    // A field that can stay empty is a question as soon as its value is wrong
    let web = project.form.nodes.first { $0.kind == "url" }!
    project.set(web, "no address")
    expect("a wrong value stops a publish too", project.missing() == [web.id], "\(project.missing())")
    _ = await site.abandon(project)

    // The values that others have most: kinds of the projects, and people in a list
    let kinds = await project.often(project.node("kind")!)
    let all = try await site.entries(of: part("projects")).entries
    var counts: [String: Int] = [:]
    for entry in all { counts[try site.editor(part("projects"), entry.id).node("kind")!.chosen!.first!, default: 0] += 1 }
    expect(
        "the most frequent values come first, and one use does not count",
        !kinds.isEmpty && Set(kinds) == Set(counts.filter { $0.value > 1 }.keys) && zip(kinds, kinds.dropFirst()).allSatisfy { counts[$0]! >= counts[$1]! },
        "\(kinds) \(counts)")
    let one = try site.editor(
        part("projects"),
        all.first { entry in counts.contains { $0.value == 2 && (try? site.editor(part("projects"), entry.id).node("kind")!.chosen!.first) == $0.key } }?.id
            ?? all[0].id)
    let own = one.node("kind")!.chosen![0]
    let others = await one.often(one.node("kind")!)
    expect("the entry itself does not count", counts[own]! != 2 || !others.contains(own), "\(own) \(others)")
    let menu = try site.editor(part("settings"), nil)
    let none = await menu.often(menu.form.nodes[0])
    expect("a page of its own has no other entries", none.isEmpty)

    // A new entry for a field that links to it: the words of the search become its title
    let named = try site.editor(part("projects"), "")
    expect("typed words become the title, in the first language", named.start(named: "Hut on the hill") == "title")
    expect("and the title is no question any more", named.missing() == ["cover", "kind"], "\(named.missing())")
    expect(
        "the other languages stay empty",
        named.node("title")!.nodes!.map { $0.text ?? "" } == ["Hut on the hill"] + named.node("title")!.nodes!.dropFirst().map { _ in "" })
    named.save()
    expect("only a new entry can start with a title", named.id == "hut-on-the-hill" && named.start(named: "Another one") == nil, named.id ?? "-")
    _ = await site.abandon(named)

    // The app saves after a short pause, also in the middle of the title
    let slow = try site.editor(part("projects"), "")
    slow.isBeingWritten = true
    slow.set(slow.node("title")!.nodes![0], "Sp")
    site.saveAll()
    await site.readDrafts()
    expect("an entry that a person still writes is no file", slow.id == nil && slow.isNamed && !slow.isUntouched && site.drafts.isEmpty, "\(slow.id ?? "-")")
    slow.set(slow.node("title")!.nodes![0], "Spielabend")
    slow.isBeingWritten = false
    slow.save()
    expect("and its ID comes from the whole title", slow.id == "spielabend", slow.id ?? "-")
    _ = await site.abandon(slow)

    let person = try site.editor(part("people"), "")
    expect("a small model has one question", person.missing() == ["name"], "\(person.missing())")
    let settings = try site.editor(part("settings"), nil)
    let group = settings.form.nodes.first { $0.id == "email" }!
    settings.set(group, nil)
    expect("a page of its own can tell it too", settings.missing() == ["email"], "\(settings.missing())")
    settings.set(group, group.text)
}
