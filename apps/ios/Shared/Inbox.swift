import Foundation

/// What comes to the app from the share menu of iOS. The share menu is a program of its own, and cannot open the app or its
/// websites. So the app writes down where a photo can go, and the share menu puts the photos beside it with the choice of the person.
enum Inbox {
    /// Where a photo can go on one website: to the media library, or into a new entry of a collection.
    struct Site: Codable, Equatable, Identifiable {
        struct Collection: Codable, Equatable, Identifiable { let id: String, single: String }
        let id: String, name: String
        let collections: [Collection]
    }
    struct Offer: Codable, Equatable {
        /// The language of the app, which can be another one than that of the phone.
        var language: String
        var sites: [Site]
    }
    struct Choice: Codable { let site: Site.ID, collection: Site.Collection.ID? }
    struct Parcel { let folder: URL, choice: Choice, photos: [URL] }

    /// The folder that both programs can open.
    private static let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: "group.build.mica.app")
    private static var files: FileManager { .default }
    private static var parcelFolder: URL? { root?.appending(path: "parcels") }
    private static var newFolder: URL? { root?.appending(path: "new") }

    static var offer: Offer? {
        get { root.flatMap { try? JSONDecoder().decode(Offer.self, from: Data(contentsOf: $0.appending(path: "offer.json"))) } }
        set { if let root, newValue != offer { try? JSONEncoder().encode(newValue).write(to: root.appending(path: "offer.json"), options: .atomic) } }
    }

    // MARK: The share menu

    /// A folder for photos on their way. Nobody reads it before `send`.
    static func start() throws -> URL {
        guard let folder = newFolder?.appending(path: "\(now) \(UUID().uuidString)") else { throw CocoaError(.fileNoSuchFile) }
        try files.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }

    /// The parcel arrives in one step, so the app never sees a half of it.
    static func send(_ folder: URL, _ choice: Choice) throws {
        guard let parcelFolder else { throw CocoaError(.fileNoSuchFile) }
        try JSONEncoder().encode(choice).write(to: folder.appending(path: "choice.json"))
        try files.createDirectory(at: parcelFolder, withIntermediateDirectories: true)
        try files.moveItem(at: folder, to: parcelFolder.appending(path: folder.lastPathComponent))
    }

    // MARK: The app

    /// The parcels, the oldest one first.
    static var parcels: [Parcel] {
        contents(parcelFolder).compactMap { folder in
            guard let choice = try? JSONDecoder().decode(Choice.self, from: Data(contentsOf: folder.appending(path: "choice.json"))) else { return nil }
            return Parcel(folder: folder, choice: choice, photos: contents(folder).filter { $0.lastPathComponent != "choice.json" })
        }
    }

    /// Photos that never got a choice: iOS can end the share menu at any time.
    static func clean() {
        for folder in contents(newFolder) where (folder.lastPathComponent.split(separator: " ").first.flatMap { Int($0) } ?? 0) < now - 3_600_000 {
            remove(folder)
        }
    }

    /// In milliseconds: the names of the folders sort by it.
    private static var now: Int { Int(Date.now.timeIntervalSince1970 * 1000) }

    static func remove(_ url: URL) { try? files.removeItem(at: url) }

    private static func contents(_ folder: URL?) -> [URL] {
        folder.flatMap { try? files.contentsOfDirectory(at: $0, includingPropertiesForKeys: nil) }?.sorted { $0.lastPathComponent < $1.lastPathComponent } ?? []
    }
}
