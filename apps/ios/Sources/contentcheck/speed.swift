import Foundation
import MicaContent

/// How long each step needs with the content of any website: `speed <clone>`. It changes a copy only.
/// A step with `limit` keeps the screen waiting, so more than that many milliseconds is a failure.
@MainActor func speed(_ clone: URL) async throws {
    func time<Result>(_ name: String, limit: Double = .infinity, _ work: () async throws -> Result) async rethrows -> Result {
        let start = ContinuousClock.now
        let result = try await work()
        let used = ContinuousClock.now - start
        let needed = Double(used.components.attoseconds) / 1e15 + Double(used.components.seconds) * 1000
        if needed > limit { failed += 1 }
        print(
            "\(needed.formatted(.number.precision(.fractionLength(0)).grouping(.never))) ms".padding(toLength: 10, withPad: " ", startingAt: 0) + name
                + (needed > limit ? "  FAIL: more than \(Int(limit)) ms" : ""))
        return result
    }
    let site = try await time("open the website") { try Workspace(folder: clone, remote: .device, author: "You") }
    await time("ready for a form") { await site.prepare() }
    if let last = site.parts.last(where: \.collection) {
        try await time("ready for all lists") { while site.lists[last.name] == nil { try await Task.sleep(for: .milliseconds(1)) } }
    }
    await time("read the drafts") { await site.readDrafts() }
    for part in site.parts where part.collection {
        let list = try await time("list \(part.name)") { try await site.entries(of: part) }
        guard list.entries.count > 50 else { continue }
        print("          \(list.entries.count) entries, \(list.unreadable.count) not readable")
        let entry = list.entries[list.entries.count / 2]
        let editor = try await time("open \(part.name)/\(entry.id)", limit: 50) { try site.editor(part, entry.id) }
        guard let text = editor.form.nodes.first(where: { ($0.kind == "text" || $0.kind == "textarea") && !$0.locked && $0.text != nil }) else { continue }
        await time("type a letter", limit: 16) { editor.set(text, (text.text ?? "") + "x") }
        await time("save", limit: 50) { editor.save() }
        if editor.hasProblem { print("          the entry cannot be saved") }
        await time("read the drafts") { await site.readDrafts() }
        _ = try await time("list \(part.name) after it") { try await site.entries(of: part) }
    }
    _ = await time("list the media library") { await site.library() }
    _ = try await time("find the uses") { try await site.uses() }
    let found = try await time("the first search") { try await site.search("e") }
    print("          \(found.groups.map(\.count).reduce(0, +)) documents, \(found.files.count) files")
    for words in ["en", "berg", "an der"] { _ = try await time("search \(words)") { try await site.search(words) } }
    if let part = site.parts.first(where: { $0.collection && (site.lists[$0.name]?.entries.count ?? 0) > 50 }),
        let entry = site.lists[part.name]?.entries.first,
        let editor = try? site.editor(part, entry.id), let text = editor.form.nodes.first(where: { $0.kind == "text" && !$0.locked && $0.text != nil })
    {
        editor.set(text, text.text! + " y")
        editor.save()
        _ = try await time("search after a save") { try await site.search("berg") }
    }
    _ = await time("read the status") { await site.status() }
}
