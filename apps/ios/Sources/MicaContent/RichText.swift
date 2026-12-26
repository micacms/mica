import Foundation

/// A JSON value that the app keeps and gives back, without a look into it.
public indirect enum JSON: Codable, Hashable, Sendable {
    case null, bool(Bool), number(Double), text(String), list([JSON]), object([String: JSON])

    public init(from decoder: Decoder) throws {
        let box = try decoder.singleValueContainer()
        if box.decodeNil() { self = .null } else if let value = try? box.decode(Bool.self) { self = .bool(value) } else if let value = try? box.decode(Double.self) { self = .number(value) }
        else if let value = try? box.decode(String.self) { self = .text(value) } else if let value = try? box.decode([JSON].self) { self = .list(value) } else { self = .object(try box.decode([String: JSON].self)) }
    }

    public func encode(to encoder: Encoder) throws {
        var box = encoder.singleValueContainer()
        switch self {
        case .null: try box.encodeNil()
        case .bool(let value): try box.encode(value)
        case .number(let value): try box.encode(value)
        case .text(let value): try box.encode(value)
        case .list(let value): try box.encode(value)
        case .object(let value): try box.encode(value)
        }
    }

    /// For `JSONSerialization`.
    var any: Any {
        switch self {
        case .null: NSNull()
        case .bool(let value): value
        case .number(let value): value == value.rounded() && abs(value) < 1e15 ? Int(value) : value
        case .text(let value): value
        case .list(let value): value.map(\.any)
        case .object(let value): value.mapValues(\.any)
        }
    }

    public subscript(_ key: String) -> JSON? { if case .object(let object) = self { object[key] } else { nil } }
    public var string: String? { if case .text(let text) = self { text } else { nil } }
    var double: Double? { if case .number(let number) = self { number } else { nil } }
    var array: [JSON] { if case .list(let list) = self { list } else { [] } }
}

/// A formatted text as lines, for a text view. Its other form is the document of the Mica editor, which the bridge reads and writes.
public struct RichText: Hashable, Sendable {
    public struct Marks: OptionSet, Hashable, Sendable {
        public let rawValue: Int
        public init(rawValue: Int) { self.rawValue = rawValue }
        public static let bold = Marks(rawValue: 1), italic = Marks(rawValue: 2), strike = Marks(rawValue: 4), code = Marks(rawValue: 8)
        static let names: [(Marks, String)] = [(.bold, "bold"), (.italic, "italic"), (.strike, "strike"), (.code, "code")]
    }

    public struct Run: Hashable, Sendable {
        public var text: String, marks: Marks, link: String?
        public init(_ text: String, _ marks: Marks = [], link: String? = nil) { self.text = text; self.marks = marks; self.link = link }
    }

    public enum Kind: Hashable, Sendable {
        case text, heading(Int), bullet, number, quote
        /// Something that the app shows and does not change, such as a table.
        case fixed(JSON)
    }

    public struct Line: Hashable, Sendable {
        public var kind: Kind
        /// How deep a line of a list is.
        public var depth: Int
        /// The first number of a list, when it is not 1.
        public var start: Int?
        public var runs: [Run]
        public init(_ kind: Kind, depth: Int = 0, start: Int? = nil, _ runs: [Run] = []) { self.kind = kind; self.depth = depth; self.start = start; self.runs = runs }
    }

    /// A line break inside a paragraph.
    public static let lineBreak = "\u{2028}"
    public var lines: [Line]
    public init(_ lines: [Line]) { self.lines = lines }

    // MARK: From the document

    public init?(document: JSON) {
        lines = []
        for node in document["content"]?.array ?? [] {
            // What does not fit into lines stays as one piece.
            lines += Self.lines(of: node) ?? [Line(.fixed(node))]
        }
    }

    private static func lines(of node: JSON) -> [Line]? {
        let content = node["content"]?.array ?? []
        switch node["type"]?.string {
        case "paragraph": return runs(content).map { [Line(.text, $0)] }
        case "heading": return runs(content).map { [Line(.heading(Int(node["attrs"]?["level"]?.double ?? 2)), $0)] }
        case "bulletList", "orderedList": return list(node, 0)
        case "blockquote":
            let inside = content.map { $0["type"]?.string == "paragraph" ? runs($0["content"]?.array ?? []) : nil }
            return inside.contains { $0 == nil } ? nil : inside.map { Line(.quote, $0!) }
        default: return nil
        }
    }

    private static func list(_ node: JSON, _ depth: Int) -> [Line]? {
        let isNumbered = node["type"]?.string == "orderedList"
        var found: [Line] = []
        for (index, item) in (node["content"]?.array ?? []).enumerated() {
            let parts = item["content"]?.array ?? []
            guard let first = parts.first, first["type"]?.string == "paragraph", let runs = runs(first["content"]?.array ?? []) else { return nil }
            found.append(Line(isNumbered ? .number : .bullet, depth: depth, start: index == 0 ? node["attrs"]?["start"]?.double.map { Int($0) } : nil, runs))
            for part in parts.dropFirst() {
                guard ["bulletList", "orderedList"].contains(part["type"]?.string), let inner = list(part, depth + 1) else { return nil }
                found += inner
            }
        }
        return found
    }

    private static func runs(_ nodes: [JSON]) -> [Run]? {
        var found: [Run] = []
        for node in nodes {
            if node["type"]?.string == "hardBreak" { found.append(Run(lineBreak)); continue }
            guard node["type"]?.string == "text", let text = node["text"]?.string else { return nil }
            var run = Run(text)
            for mark in node["marks"]?.array ?? [] {
                if mark["type"]?.string == "link" { run.link = mark["attrs"]?["href"]?.string } else if let known = Marks.names.first(where: { $0.1 == mark["type"]?.string }) { run.marks.insert(known.0) } else { return nil }
            }
            found.append(run)
        }
        return found
    }

    // MARK: To the document

    public var document: JSON {
        var nodes: [JSON] = [], index = 0
        while index < lines.count {
            let line = lines[index]
            switch line.kind {
            case .fixed(let node): nodes.append(node); index += 1
            case .text: nodes.append(Self.node("paragraph", Self.inline(line.runs))); index += 1
            case .heading(let level): nodes.append(Self.node("heading", Self.inline(line.runs), ["level": .number(Double(level))])); index += 1
            case .quote:
                let end = lines[index...].firstIndex { $0.kind != .quote } ?? lines.count
                nodes.append(Self.node("blockquote", lines[index..<end].map { Self.node("paragraph", Self.inline($0.runs)) }))
                index = end
            case .bullet, .number:
                let end = lines[index...].firstIndex { $0.kind != .bullet && $0.kind != .number } ?? lines.count
                nodes += Self.lists(lines[index..<end])
                index = end
            }
        }
        return Self.node("doc", nodes.isEmpty ? [Self.node("paragraph", [])] : nodes)
    }

    /// The lists in these lines. A deeper line belongs to the item above it.
    private static func lists(_ lines: ArraySlice<Line>) -> [JSON] {
        var nodes: [JSON] = [], rest = lines
        while let first = rest.first {
            var items: [JSON] = []
            while let line = rest.first, line.kind == first.kind, items.isEmpty || line.start == nil {
                rest = rest.dropFirst()
                let inside = rest.prefix { $0.depth > line.depth }
                rest = rest.dropFirst(inside.count)
                items.append(node("listItem", [node("paragraph", inline(line.runs))] + lists(inside)))
            }
            nodes.append(node(first.kind == .number ? "orderedList" : "bulletList", items, first.start.map { ["start": .number(Double($0))] }))
        }
        return nodes
    }

    private static func inline(_ runs: [Run]) -> [JSON] {
        var pieces: [Run] = []
        for run in runs {
            for (index, text) in run.text.components(separatedBy: lineBreak).enumerated() {
                if index > 0 { pieces.append(Run(lineBreak)) }
                guard !text.isEmpty else { continue }
                // `**word **` is not bold in Markdoc: the spaces at the ends go outside.
                let isFormatted = !run.marks.subtracting(.code).isEmpty
                let core = isFormatted ? text.trimmingCharacters(in: .whitespaces) : text
                guard isFormatted, core != text else { pieces.append(Run(text, run.marks, link: run.link)); continue }
                let start = text.prefix { $0 == " " || $0 == "\t" || $0 == "\u{A0}" }, end = text.dropFirst(start.count + core.count)
                for piece in [Run(String(start), link: run.link), Run(core, run.marks, link: run.link), Run(String(end), link: run.link)] where !piece.text.isEmpty { pieces.append(piece) }
            }
        }
        // Neighbours with the same format are one piece.
        let joined = pieces.reduce(into: [Run]()) { all, run in
            if let last = all.last, last.marks == run.marks, last.link == run.link, last.text != lineBreak, run.text != lineBreak { all[all.count - 1].text += run.text } else { all.append(run) }
        }
        return joined.map { run in
            if run.text == lineBreak { return .object(["type": .text("hardBreak")]) }
            var marks: [JSON] = Marks.names.filter { run.marks.contains($0.0) }.map { .object(["type": .text($0.1)]) }
            if let link = run.link { marks.append(.object(["type": .text("link"), "attrs": .object(["href": .text(link)])])) }
            return .object(["type": .text("text"), "text": .text(run.text)].merging(marks.isEmpty ? [:] : ["marks": .list(marks)]) { $1 })
        }
    }

    private static func node(_ type: String, _ content: [JSON], _ attrs: [String: JSON]? = nil) -> JSON {
        .object(["type": .text(type), "content": .list(content)].merging(attrs.map { ["attrs": .object($0)] } ?? [:]) { $1 })
    }
}
