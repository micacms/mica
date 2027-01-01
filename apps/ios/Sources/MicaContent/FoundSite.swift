import Foundation

/// A website in a project. A project can have several, such as a website and its example.
public struct FoundSite: Identifiable, Equatable, Sendable {
    /// The folder with the content, from the project folder: `sites/website/content`.
    public let path: String
    /// As its model names it, else the folder that the content is in.
    public let name: String
    public var id: String { path }
}

extension Workspace {
    /// In the folder of Git, so that it stays on this phone.
    private nonisolated static func choice(in folder: URL) -> URL { folder.appending(path: ".git/mica-root") }
    private nonisolated static func model(_ path: String, in folder: URL) -> URL { folder.appending(path: "\(path)/.mica/schema.json") }

    /// All websites of a project. It looks into many folders, so ask it once, after the clone.
    public nonisolated static func sites(in folder: URL) -> [FoundSite] {
        roots(in: folder, all: true).map { path in
            let model = (try? Data(contentsOf: model(path, in: folder))).flatMap { try? JSONSerialization.jsonObject(with: $0) } as? [String: Any]
            let label = (model?["label"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let parts = path.split(separator: "/").map(String.init)
            return FoundSite(path: path, name: label.isEmpty ? parts.last { $0 != "content" } ?? path : label)
        }
    }

    /// Keeps which website of the project a person wants.
    public nonisolated static func choose(_ site: FoundSite, in folder: URL) throws {
        try site.path.write(to: choice(in: folder), atomically: true, encoding: .utf8)
    }

    /// The folder that a person chose; nil for a project with one website.
    public nonisolated static func chosen(in folder: URL) -> String? { try? String(contentsOf: choice(in: folder), encoding: .utf8) }

    /// The folder with the files of the website itself, such as its icon. Another website of the project has its own.
    public nonisolated static func home(in folder: URL) -> URL {
        chosen(in: folder).map { folder.appending(path: $0).deletingLastPathComponent() } ?? folder
    }

    /// The folder with the model: the chosen one, else the project itself or the first folder in it.
    nonisolated static func contentRoot(in folder: URL) throws -> String {
        if let chosen = chosen(in: folder) {
            guard FileManager.default.fileExists(atPath: model(chosen, in: folder).path) else {
                throw EngineError(
                    message: String(
                        localized: "The folder \(chosen) is not in the project anymore. Take the website off this phone, and connect the project again."))
            }
            return chosen
        }
        guard let first = roots(in: folder, all: false).first else {
            throw EngineError(
                message: String(
                    localized:
                        "This project has no Mica model (.mica/schema.json). If the content has a project of its own, connect that one."))
        }
        return first
    }

    private nonisolated static func roots(in folder: URL, all: Bool) -> [String] {
        let manager = FileManager.default
        var level = [""]
        var found: [String] = []
        for _ in 0..<4 {
            let here = level.filter { manager.fileExists(atPath: model($0, in: folder).path) }
            found += here
            if !all, !found.isEmpty { break }
            // No website is in the content of another one.
            level = level.filter { !here.contains($0) }.flatMap { parent in
                ((try? manager.contentsOfDirectory(at: folder.appending(path: parent), includingPropertiesForKeys: [.isDirectoryKey])) ?? [])
                    .filter { $0.hasDirectoryPath && !$0.lastPathComponent.hasPrefix(".") && $0.lastPathComponent != "node_modules" }
                    .map { parent.isEmpty ? $0.lastPathComponent : "\(parent)/\($0.lastPathComponent)" }.sorted()
            }
        }
        return found
    }
}
