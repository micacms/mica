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
    project.setAlt(project.node("cover")!, 0, "A hut"); project.set(project.node("kind")!, project.node("kind")!.options![0].value)
    expect("then nothing is missing", project.missing().isEmpty, "\(project.missing())")
    project.save()
    await site.readDrafts()
    expect("and Publish agrees", project.id == "a-hut-in-the-snow" && site.drafts.first { $0.entry == project.id }?.problems.isEmpty == true, "\(project.id ?? "-") \(site.drafts.map(\.problems))")

    // A field that can stay empty is a question as soon as its value is wrong
    let web = project.form.nodes.first { $0.kind == "url" }!
    project.set(web, "no address")
    expect("a wrong value stops a publish too", project.missing() == [web.id], "\(project.missing())")
    _ = await site.abandon(project)

    let person = try site.editor(part("people"), "")
    expect("a small model has one question", person.missing() == ["name"], "\(person.missing())")
    let settings = try site.editor(part("settings"), nil), group = settings.form.nodes.first { $0.id == "email" }!
    settings.set(group, nil)
    expect("a page of its own can tell it too", settings.missing() == ["email"], "\(settings.missing())")
    settings.set(group, group.text)
}
