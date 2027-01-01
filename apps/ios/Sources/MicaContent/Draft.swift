import Foundation
import MicaGit

/// A document that is not published yet, or a deleted image of the library.
public struct Draft: Identifiable, Sendable {
    public enum Kind: Sendable { case document, order, image }
    /// The names of the bridge: `team/anna`, `home/`, `team/_order.json`, or the path of an image.
    public let id: String
    public let kind: Kind
    /// Nil for an image.
    public let part: Part?
    public let entry: String?
    public let review: Review
    /// What Publish refuses.
    public internal(set) var problems: [Flaw] = []
    let files: [FileChange]
    public var label: String { part?.label ?? String(localized: "Media") }
    static let order = "_order.json"

    /// Something that somebody must correct. `place` is the path of the row or the block that it is in; nil for the form itself.
    public struct Flaw: Decodable, Hashable, Sendable { public let text: String, place: String? }
}

/// Why the host does not take a change, as far as a person can do something about it.
public enum Refusal: Sendable { case signedOut, readOnly, rule, other }

public enum Outcome: Equatable, Sendable {
    case published
    /// The change is safe on the device, and goes to the website later.
    case waits(String)
    case refused(String, Refusal)
    /// Somebody else changed these documents too. Nothing is lost: ask for each one whose version wins.
    case conflict([Clash])
    /// With what others published since, these documents are not correct any more. The change waits until somebody corrects them.
    case broken([String])
    case failed(String)
}

/// A document that somebody else changed too.
public struct Clash: Identifiable, Equatable, Sendable {
    /// The folder of the document in the project, or the path of a file.
    public let id: String
    /// As people know it, and the part that it is in.
    public let title: String, label: String
    /// `before` is the other version, and `after` is the one of this device.
    public let changes: [Review.Change]
    /// The one who deleted it.
    public let remover: Winner?
    /// The publication with the other version; nil when it is not known.
    public let other: Publication?
}

/// Something that went wrong with the project. The app keeps the last ones until it ends.
public struct Problem: Identifiable, Equatable, Sendable {
    public let id = UUID()
    public let date: Date
    public let text: String
}

/// How the clone on this device is: for the status page and the report.
public struct Status: Sendable {
    public let branch: String, commit: String
    public let lastSync: Date?
    /// The newest publications of the website, and those that it does not have yet.
    public let published: [Publication], unsent: [Publication]
    public let entries: Int, media: Int
    /// The size of the media library, and of all that the app keeps for this website.
    public let mediaBytes: Int, bytes: Int
    /// The version of Mica's core in this app.
    public let core: String
}
