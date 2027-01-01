import Foundation
import NaturalLanguage

/// The empty texts of a form that have a text in another language.
public struct MissingTexts: Equatable, Sendable {
    public struct One: Equatable, Sendable { public let field: String, text: String }
    /// The language of the texts, and the one that they need.
    public let from: String, to: String
    public let texts: [One]

    /// Plain texts only: a formatted text has signs that a translation can break. The texts of one language at a time, the one that has the most.
    public init?(in nodes: [Node], to language: String) {
        var found: [(from: String, text: One)] = []
        func read(_ nodes: [Node]) {
            for node in nodes where !node.locked {
                if node.localized == true, let texts = node.nodes, texts.contains(where: { ["text", "textarea"].contains($0.kind) }) {
                    guard let empty = texts.first(where: { $0.language == language }), empty.text?.isEmpty != false, !empty.locked,
                        let full = texts.first(where: { $0.text?.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty == false }), let text = full.text
                    else { continue }
                    found.append((full.language, One(field: empty.id, text: text)))
                } else {
                    read(node.nodes ?? [])
                    for row in node.rows ?? [] { read(row.nodes) }
                }
            }
        }
        read(nodes)
        let all = Dictionary(grouping: found, by: \.from)
        guard let most = all.max(by: { ($0.value.count, $1.key) < ($1.value.count, $0.key) }) else { return nil }
        (from, to, texts) = (most.key, language, most.value.map(\.text))
    }
}

extension Node {
    /// The last part of the path of a translation.
    public var language: String { id.split(separator: ".").last.map(String.init) ?? id }
}

extension Workspace {
    /// The language of what a field holds: the one of a translation, else the first one of the website. A website that names none shows it by its texts.
    public func language(of node: Node, in editor: Editor) -> String? {
        if let own = node.id.split(separator: ".").last(where: { locales.contains(String($0)) }) { return String(own) }
        if let first = locales.first { return first }
        func words(_ nodes: [Node]) -> [String] {
            nodes.flatMap {
                [$0.plain ?? ($0.kind == "text" || $0.kind == "textarea" ? $0.text : nil) ?? ""] + words($0.nodes ?? [])
                    + ($0.rows ?? []).flatMap { words($0.nodes) }
            }
        }
        let texts = words(editor.form.nodes) + lists.values.flatMap { $0.entries.prefix(20).map(\.title) }
        let guess = NLLanguageRecognizer()
        guess.processString(String(texts.joined(separator: "\n").prefix(4000)))
        return guess.dominantLanguage?.rawValue
    }
}

/// In Switzerland and in Liechtenstein, nobody writes ß.
public func localSpelling(_ text: String, language: String, region: String?) -> String {
    let locale = Locale(identifier: language)
    let region = locale.language.region?.identifier ?? region
    return locale.language.languageCode?.identifier == "de" && ["CH", "LI"].contains(region) ? text.replacingOccurrences(of: "ß", with: "ss") : text
}
