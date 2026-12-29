import Foundation

/// A collection or a singleton of the model.
public struct Part: Decodable, Identifiable, Hashable, Sendable {
    public let name: String, label: String
    public let help: String?
    /// As the model names it; nil without one.
    public let icon: String?
    public let collection: Bool
    /// The word for one entry, such as "Person".
    public let single: String?
    /// Why this app must not change it.
    public let locked: String?
    /// People can arrange its entries.
    public let sortable: Bool
    /// The path of its field for a place on a map; nil without one.
    public let place: String?
    /// The paths of its first fields for a picture and for a date; nil without one.
    public let photo: String?, date: String?
    public var id: String { name }
}

/// A heading on the first page of a website, as the model names it, with the names of its parts.
public struct PartGroup: Decodable, Sendable {
    /// Nil for the parts that are in no group.
    public let label: String?
    public let items: [String]
}

/// The website stores its content in another form than this app: nobody can change it here.
public enum Age: String, Decodable, Sendable {
    case old, new

    public var words: String {
        switch self {
        case .old: String(localized: "This website needs an update to Mica 0.17 first. Until then, you can look at it here, but not change it.")
        case .new: String(localized: "This website uses a newer Mica than this app. Update the app to change it. Until then, you can look at it here.")
        }
    }
}

struct Model: Decodable, Sendable {
    let label: String?
    let age: Age?
    /// The languages of the website, the first one first; none when it has no translations.
    let locales: [String]
    let parts: [Part]
    let groups: [PartGroup]?
    /// The collections that a relation points to.
    let targets: [String]
}

public struct Entry: Decodable, Identifiable, Hashable, Sendable {
    public let id: String, title: String, summary: String
    public let thumbnail: String?
    /// Its first letter or its year, when the list has that order.
    public let heading: String?
    /// The latitude and the longitude.
    private let at: [Double]?
    public var place: Place? { at.map { Place(latitude: $0[0], longitude: $0[1]) } }

    public init(id: String, title: String) { (self.id, self.title, summary, thumbnail, heading, at) = (id, title, "", nil, nil, nil) }
}

public struct EntryList: Decodable, Equatable, Sendable {
    public internal(set) var entries: [Entry]
    /// The entries whose files Mica cannot read.
    public let unreadable: [String]
    let filters: [Filter]

    /// The filters to show: one value for all is no filter, but one that is in use stays, so that somebody can take it off.
    public func filters(with used: Set<String>) -> [Filter] { filters.filter { $0.choices.count > 1 || used.contains($0.key) } }

    /// A field that people can filter the list by, with the values that the entries have.
    public struct Filter: Decodable, Equatable, Identifiable, Sendable {
        public let key: String, label: String
        public let choices: [Choice]
        public var id: String { key }
    }
}

public struct Choice: Decodable, Hashable, Sendable { public let value: String, label: String }

/// A field with its value, as the bridge describes it. The app draws it and knows nothing else about the model.
public struct Node: Decodable, Identifiable, Sendable {
    public struct File: Decodable, Sendable {
        public let path: String?, url: String?
        public let alt: String
        public let issue: String?
        public let isImage: Bool
    }

    /// The path of the field in the document, such as `items.0.price`.
    public let id: String
    public let label: String, kind: String
    public let help: String?, group: String?, issue: String?, placeholder: String?, unit: String?
    public let required: Bool, locked: Bool
    public let integer: Bool?, positive: Bool?, withTime: Bool?, multiple: Bool?, localized: Bool?
    public let text: String?, number: Double?, on: Bool?
    /// The most characters, and the height of the input in lines.
    public let limit: Int?, lines: Int?
    public let least: Double?, most: Double?
    /// The first and the last date, as the field stores one.
    public let earliest: String?, latest: String?
    /// People can fold the group away, and it starts so.
    public let folds: Bool?, folded: Bool?
    /// A formatted text without its signs, and what its toolbar offers, such as `bold`.
    public let plain: String?, features: [String]?
    public let options: [Choice]?, chosen: [String]?
    /// For a relation: its options are the entries of this collection. See `Workspace.choices`.
    public let collection: String?
    public let files: [File]?
    /// The types of file that the field takes, such as `image` and `pdf`.
    public let types: [String]?
    public var takesImages: Bool { types?.contains("image") == true }
    public var takesFiles: Bool { types?.contains { $0 != "image" } == true }
    /// "required" or "optional", when the field asks for a description of the picture.
    public let alt: String?
    public let latitude: Double?, longitude: Double?
    /// The fields of a group.
    public let nodes: [Node]?
    public let rows: [Row]?, blocks: [Choice]?, addLabel: String?
    private let asks: [Node]?
    /// The choice that gives a new row of this list its name, with the path that it gets there.
    public var firstChoice: Node? { asks?.first }
    public let canAdd: Bool?, canRemove: Bool?

    /// What is wrong in it.
    public var firstIssue: String? {
        issue ?? nodes?.lazy.compactMap(\.firstIssue).first ?? rows?.lazy.compactMap(\.issue).first ?? files?.lazy.compactMap(\.issue).first
    }
    public var hasIssue: Bool { firstIssue != nil }
}

/// One row of a list, or one block.
public struct Row: Decodable, Identifiable, Sendable {
    /// `path` is its place in the document, such as `items.0`. `id` goes with the row when it moves.
    public let path: String, id: String, title: String, summary: String
    public let thumbnail: String?, issue: String?
    public let nodes: [Node]
    /// The only number of the row, such as a price: it can change in the list itself.
    private let quick: [Node]?
    public let unknown: Bool?
    public var number: Node? { quick?.first }

    private enum Key: CodingKey { case id, key, title, summary, thumbnail, issue, nodes, quick, unknown }
    public init(from decoder: Decoder) throws {
        let box = try decoder.container(keyedBy: Key.self)
        path = try box.decode(String.self, forKey: .id)
        id = try box.decode(String.self, forKey: .key)
        title = try box.decode(String.self, forKey: .title)
        summary = try box.decode(String.self, forKey: .summary)
        thumbnail = try box.decodeIfPresent(String.self, forKey: .thumbnail)
        issue = try box.decodeIfPresent(String.self, forKey: .issue)
        nodes = try box.decode([Node].self, forKey: .nodes)
        quick = try box.decodeIfPresent(Node.self, forKey: .quick).map { [$0] }
        unknown = try box.decodeIfPresent(Bool.self, forKey: .unknown)
    }
}

public struct Form: Decodable, Sendable {
    public let title: String
    public let nodes: [Node]

    /// The fields at a place in the form: of a group, or of a row. A list is one field.
    public func screen(_ id: String) -> (title: String, nodes: [Node])? { Self.find(id, in: nodes) }

    private static func find(_ id: String, in nodes: [Node]) -> (title: String, nodes: [Node])? {
        for node in nodes where id == node.id || id.hasPrefix("\(node.id).") {
            if id == node.id { return (node.label, node.nodes ?? (node.rows == nil ? [] : [node])) }
            if let inner = node.nodes { return find(id, in: inner) }
            for row in node.rows ?? [] where id == row.path || id.hasPrefix("\(row.path).") {
                // A row without a name of its own has only its number.
                return id == row.path ? (Int(row.title) == nil ? row.title : "\(node.label) \(row.title)", row.nodes) : find(id, in: row.nodes)
            }
        }
        return nil
    }
}

/// What a removal of an entry touches.
public struct Removal: Decodable, Sendable {
    /// The documents that link to it.
    public let referrers: [String]
    /// The files of the media library that nothing else uses.
    public let files: [String]
    let folder: String
}

/// What the bridge says about a file from the device.
struct NewFileAnswer: Decodable { let path: String?, type: String?, isPhoto: Bool?, problem: String? }
struct Saved: Decodable {
    let ok: Bool
    let id: String?
    let files: [String: String]
    let remove: [String]
}

/// What changed in a document since it was published.
public struct Review: Decodable, Sendable {
    public struct Change: Decodable, Hashable, Sendable {
        public let label: String, before: String, after: String
        /// `after` for rows that are new in a list, and `before` for rows that are gone: the other rows are still there.
        private let only: String?
        public var isAdded: Bool { only == "after" }
        public var isRemoved: Bool { only == "before" }
    }
    public let title: String
    public let isNew: Bool, isRemoved: Bool
    public let changes: [Change]
    /// Only the form of the files is another one, such as the order of the keys.
    var isSame: Bool? = nil
}

/// A file of the media library.
public struct LibraryFile: Decodable, Identifiable, Hashable, Sendable {
    /// Its path as the content holds it, such as `/media/team/anna.jpg`.
    public let path: String, name: String
    /// Its folder in words, such as "Team › Anna"; empty for the library itself.
    public let folder: String
    /// As in the model, such as `image` or `pdf`; nil for a file that no field can take.
    public let type: String?
    public var isImage: Bool { type == "image" }
    public var id: String { path }
}

/// Where the files of the library are used.
public struct Uses: Decodable, Sendable {
    public struct Place: Decodable, Hashable, Sendable {
        /// The name of the part, and the entry in it; nil for a singleton.
        public let part: String, id: String?
        public let title: String
    }
    struct File: Decodable, Sendable { var by: [Place], alts: [String] }
    var files: [String: File]
    /// False when Mica cannot read a part of the content: then a use can be missing.
    public let isKnown: Bool

    public func places(_ path: String) -> [Place] { files[path]?.by ?? [] }
    /// The descriptions that the image has in other places.
    public func descriptions(_ path: String) -> [String] { files[path]?.alts ?? [] }
    /// Nothing uses it, for sure.
    public func isUnused(_ path: String) -> Bool { isKnown && places(path).isEmpty }
}

/// What a formatted text shows for an image or a block.
public struct PieceCard: Decodable, Sendable {
    /// The description of an image, or the title of a block.
    public let title: String, summary: String
    public let thumbnail: String?
    public let issue: String?
}
