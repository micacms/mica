import Foundation
import MicaContent

/// A project with several websites: a person chooses one, and the app leaves the others alone.
@MainActor func several(_ demo: URL, in folder: URL) async throws {
    let files = FileManager.default
    try files.createDirectory(at: folder, withIntermediateDirectories: true)
    let content = demo.appending(path: "content")
    let label = #/"label": "[^"]*"/#
    let model = try String(contentsOf: content.appending(path: ".mica/schema.json"), encoding: .utf8)
    let own = model.firstMatch(of: label).map { String($0.output.dropFirst(10).dropLast()) }

    let one = folder.appending(path: "one")
    try Workspace.create(from: content, to: one)
    expect("a project with one website has no question", Workspace.sites(in: one).map(\.path) == ["content"] && Workspace.chosen(in: one) == nil)
    expect("its icon can be anywhere in the project", Workspace.home(in: one) == one)

    let place = folder.appending(path: "project")
    try Workspace.create(from: content, to: place)
    try files.createDirectory(at: place.appending(path: "sites/website/public"), withIntermediateDirectories: true)
    try files.moveItem(at: place.appending(path: "content"), to: place.appending(path: "sites/website/content"))
    for (path, name) in [
        ("examples/shop/content", #""label": "The shop""#), ("examples/plain/content", #""label": """#), ("node_modules/x/content", #""label": "Not mine""#),
    ] {
        let copy = place.appending(path: path)
        try files.createDirectory(at: copy.deletingLastPathComponent(), withIntermediateDirectories: true)
        try files.copyItem(at: content, to: copy)
        try model.replacing(label, with: name, maxReplacements: 1)
            .write(to: copy.appending(path: ".mica/schema.json"), atomically: true, encoding: .utf8)
    }
    git(["add", "-A"], in: place)
    git(["-c", "user.name=T", "-c", "user.email=t@example.invalid", "commit", "-qm", "Three websites"], in: place)

    let found = Workspace.sites(in: place)
    expect(
        "a project can have several websites", found.map(\.path) == ["examples/plain/content", "examples/shop/content", "sites/website/content"],
        "\(found.map(\.path))")
    expect("each one has the name from its model, else its folder", found.map(\.name) == ["plain", "The shop", own ?? "?"], "\(found.map(\.name))")

    try Workspace.choose(found[2], in: place)
    let site = try Workspace(folder: place, remote: .device, author: "You")
    expect("the chosen one opens", site.label == own && Workspace.home(in: place).path == place.appending(path: "sites/website").path, site.label ?? "-")
    let part = site.parts.first { !$0.collection }!
    let editor = try site.editor(part, nil)
    let text = all(editor.form.nodes).first { ["text", "textarea"].contains($0.kind) && !$0.locked && $0.text?.isEmpty == false }!
    editor.set(text, text.text! + " 2")
    editor.save()
    await site.readDrafts()
    let end = await site.publish()
    let changed = git(["show", "--name-only", "--format=", "HEAD"], in: place).split(separator: "\n")
    expect(
        "Publish changes only the chosen one", end == .published && !changed.isEmpty && changed.allSatisfy { $0.hasPrefix("sites/website/content/") },
        "\(end) \(changed)")

    try files.moveItem(at: place.appending(path: "sites"), to: place.appending(path: "pages"))
    var problem = ""
    do { _ = try Workspace(folder: place, remote: .device, author: "You") } catch { problem = error.localizedDescription }
    expect("without its folder, no other one opens in its place", problem.contains("sites/website/content"), problem)
}
