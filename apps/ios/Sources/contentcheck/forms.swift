import Foundation
import MicaContent

/// Writes a value again in every document. A save must not change a file whose content is the same.
@MainActor func forms(_ folder: URL) async throws {
    let site = try Workspace(folder: folder, remote: .device, author: "Test")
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
                        if RichText.Table(piece).map({ sorted($0.node) }) != sorted(piece) {
                            expect(
                                "\(part.name)/\(id ?? "") \(node.id): a table comes back as it is", false,
                                differences(sorted(piece), sorted(RichText.Table(piece)?.node ?? .null)))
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

/// With the marks of each text in one order: Markdown has none for them.
private func sorted(_ node: JSON) -> JSON {
    switch node {
    case .list(let all): .list(all.map(sorted))
    case .object(let fields):
        .object(
            Dictionary(
                uniqueKeysWithValues: fields.map { key, value in
                    guard key == "marks", case .list(let marks) = value else { return (key, sorted(value)) }
                    return (key, .list(marks.sorted { ($0["type"]?.string ?? "") < ($1["type"]?.string ?? "") }))
                }))
    default: node
    }
}
