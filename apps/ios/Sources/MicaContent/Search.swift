import Foundation

/// What a search in the whole website found.
public struct Found: Sendable, Equatable {
    /// A document that has all the words.
    public struct Hit: Identifiable, Sendable, Equatable {
        /// The name of the part, and the entry in it; nil for a singleton.
        public let part: String, entry: String?
        public let title: String, image: String?
        /// The field with the words, when the title does not have them, and the text around them.
        public let field: String?, text: String?
        public var id: String { "\(part)/\(entry ?? "")" }
    }
    /// The hits of each part, the best ones first.
    public let groups: [[Hit]]
    public let files: [LibraryFile]
    public var isEmpty: Bool { groups.isEmpty && files.isEmpty }
}

/// The words of all documents, ready for a search. A capital letter and an accent make no difference.
struct SearchIndex {
    /// The answer of the bridge.
    struct Texts: Decodable, Sendable {
        let all: [String], fresh: [Document]
        /// The titles of linked entries that are no documents of the website, by their key.
        let others: [String: String]
    }
    struct Document: Decodable, Sendable {
        let key: String, part: String, entry: String?, title: String, image: String?
        /// The label of a field, and its text.
        let pieces: [[String]]
        let links: [Link]
    }
    /// The entries that a field links to, by their keys.
    struct Link: Decodable, Sendable { let label: String, to: [String] }
    private struct Known {
        let document: Document, title: [UInt8], pieces: [[UInt8]]
        init(_ document: Document) {
            self.document = document
            title = SearchIndex.plain(document.title)
            pieces = document.pieces.map { SearchIndex.plain($0[1]) }
        }
    }
    private var known: [String: Known] = [:]
    private var order: [String] = []
    private var others: [String: (text: String, plain: [UInt8])] = [:]
    private var names: [String: [UInt8]] = [:]

    mutating func take(_ texts: Texts) {
        for document in texts.fresh { known[document.key] = Known(document) }
        order = texts.all
        others = texts.others.mapValues { ($0, Self.plain($0)) }
        let left = Set(order)
        known = known.filter { left.contains($0.key) }
    }

    mutating func find(_ text: String, files: [LibraryFile]) -> Found {
        let words = Self.words(text)
        guard !words.isEmpty else { return Found(groups: [], files: []) }
        var parts: [String] = []
        var found: [String: [(rank: Int, Known)]] = [:]
        // The entries with the word in the title: what links to them is a hit too.
        let named = words.map { word in
            Set(known.filter { Self.has($0.value.title, word) }.keys).union(others.filter { Self.has($0.value.plain, word) }.keys)
        }
        for one in order.compactMap({ known[$0] }) {
            var needsLink = false
            let fits = words.indices.allSatisfy { at in
                if Self.has(one.title, words[at]) || one.pieces.contains(where: { Self.has($0, words[at]) }) { return true }
                needsLink = true
                return !named[at].isEmpty && one.document.links.contains { $0.to.contains { named[at].contains($0) } }
            }
            guard fits else { continue }
            let part = one.document.part
            if found[part] == nil { parts.append(part) }
            found[part, default: []].append((needsLink ? 4 : Self.rank(one.title, words), one))
        }
        // A part with a title that fits is before one that has the words in its texts only.
        let best = { (part: String) in found[part]!.map(\.rank).min()! }
        let ranked = parts.enumerated().sorted { (best($0.element), $0.offset) < (best($1.element), $1.offset) }.map(\.element)
        let groups = ranked.map { part in
            // The order of the list stays for hits that are as good.
            found[part]!.enumerated().sorted { ($0.element.rank, $0.offset) < ($1.element.rank, $1.offset) }.map { hit($0.element.1, words) }
        }
        let files = files.filter { file in
            let name = names[file.name] ?? Self.plain(file.name)
            names[file.name] = name
            return words.allSatisfy { Self.has(name, $0) }
        }
        return Found(groups: groups, files: files)
    }

    private func hit(_ one: Known, _ words: [[UInt8]]) -> Found.Hit {
        let document = one.document
        let missing = words.filter { !Self.has(one.title, $0) }
        func hit(_ field: String?, _ text: String?) -> Found.Hit {
            Found.Hit(part: document.part, entry: document.entry, title: document.title, image: document.image, field: field, text: text)
        }
        // A word that only a linked entry has: its title says why this is a hit.
        if let word = missing.first(where: { word in !one.pieces.contains { Self.has($0, word) } }) {
            for link in document.links {
                let titles = link.to.compactMap { known[$0].map { ($0.document.title, $0.title) } ?? others[$0] }.filter { Self.has($0.1, word) }.map(\.0)
                if !titles.isEmpty { return hit(link.label, titles.joined(separator: ", ")) }
            }
        }
        // The field with the most of the words that the title does not have
        let best =
            missing.isEmpty
            ? nil : one.pieces.indices.map { at in (at, missing.count { Self.has(one.pieces[at], $0) }) }.max { ($0.1, -$0.0) < ($1.1, -$1.0) }?.0
        return hit(best.map { document.pieces[$0][0] }, best.map { Self.around(missing, document.pieces[$0][1]) })
    }

    /// The first word starts the title, a word starts in the title, the title has all words, or only the texts have them. A hit through a link comes after these.
    private static func rank(_ title: [UInt8], _ words: [[UInt8]]) -> Int {
        guard words.allSatisfy({ has(title, $0) }) else { return 3 }
        if title.starts(with: words[0]) { return 0 }
        return has(title, [UInt8(ascii: " ")] + words[0]) ? 1 : 2
    }

    static func words(_ text: String) -> [[UInt8]] { text.split(whereSeparator: \.isWhitespace).map { plain(String($0)) } }

    static func plain(_ text: String) -> [UInt8] {
        Array(text.folding(options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive], locale: nil).utf8)
    }

    static func has(_ text: [UInt8], _ word: [UInt8]) -> Bool {
        text.withUnsafeBytes { text in word.withUnsafeBytes { word in memmem(text.baseAddress, text.count, word.baseAddress, word.count) != nil } }
    }

    /// A few words before the first hit, and what comes after it.
    private static func around(_ words: [[UInt8]], _ text: String) -> String {
        let options: String.CompareOptions = [.caseInsensitive, .diacriticInsensitive, .widthInsensitive]
        let first = words.compactMap { text.range(of: String(decoding: $0, as: UTF8.self), options: options)?.lowerBound }.min() ?? text.startIndex
        var start = text.index(first, offsetBy: -30, limitedBy: text.startIndex) ?? text.startIndex
        // Not in the middle of a word
        if start > text.startIndex { start = text[start..<first].firstIndex(where: \.isWhitespace).map { text.index(after: $0) } ?? first }
        let end = text.index(first, offsetBy: 120, limitedBy: text.endIndex) ?? text.endIndex
        return (start > text.startIndex ? "… " : "") + text[start..<end].split(whereSeparator: \.isWhitespace).joined(separator: " ")
            + (end < text.endIndex ? "…" : "")
    }
}

extension Workspace {
    /// Where the words are on the whole website: in the documents, in the titles of the entries that they link to, and in the names of the files of the library.
    public func search(_ words: String) async throws -> Found {
        if !knowsFiles { await library() }
        return try await reader.search(words, files: files, at: version)
    }
}
