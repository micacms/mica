import Foundation

/// What a form has that its file cannot have yet: a value that is not correct, or an entry without a title.
/// It is in the `.git` folder, so that it is still there when iOS ended the app, and Git does not see it.
struct Unfinished: Codable {
    let part: String
    /// Nil for a singleton and for a new entry.
    let id: String?
    let isNew: Bool
    /// The values as the bridge has them.
    let values: String

    struct Shelf {
        let folder: URL

        func keep(_ one: Unfinished, as name: String) throws {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            try JSONEncoder().encode(one).write(to: place(name), options: .atomic)
        }
        func drop(_ name: String) { try? FileManager.default.removeItem(at: place(name)) }
        func all() -> [(name: String, one: Unfinished)] {
            let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
            return files.sorted { $0.path < $1.path }.compactMap { file in
                (try? JSONDecoder().decode(Unfinished.self, from: Data(contentsOf: file))).map { (file.deletingPathExtension().lastPathComponent, $0) }
            }
        }
        private func place(_ name: String) -> URL { folder.appending(path: "\(name).json") }
    }
}
