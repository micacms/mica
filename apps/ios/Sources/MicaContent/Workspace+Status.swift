import Foundation
import MicaGit

/// How the clone on this device is.
extension Workspace {
    public func status() async -> Status? {
        guard let history = try? await repository.history(), let core: String = try? engine.call("version", []) else { return nil }
        let content = content
        let folder = folder
        let collections = parts.filter(\.collection).map(\.name)
        let (entries, media, bytes) = await Task.detached {
            let manager = FileManager.default
            let entries = collections.reduce(0) { sum, name in
                let folders = (try? manager.contentsOfDirectory(atPath: content.appending(path: name).path)) ?? []
                return sum + folders.count { manager.fileExists(atPath: content.appending(path: "\(name)/\($0)/index.json").path) }
            }
            return (entries, Self.files(in: content.appending(path: "media"), isLibrary: true), Self.files(in: folder).bytes)
        }.value
        return Status(
            branch: history.branch, commit: history.commit, lastSync: history.lastSync, published: history.published, unsent: history.unsent,
            entries: entries, media: media.count, mediaBytes: media.bytes, bytes: bytes, core: core)
    }

    nonisolated static func files(in folder: URL, isLibrary: Bool = false) -> (count: Int, bytes: Int) {
        let keys: Set<URLResourceKey> = [.isRegularFileKey, .fileSizeKey]
        var count = 0
        var bytes = 0
        for case let file as URL in FileManager.default.enumerator(at: folder, includingPropertiesForKeys: Array(keys)) ?? .init() {
            guard let facts = try? file.resourceValues(forKeys: keys), facts.isRegularFile == true else { continue }
            if !file.lastPathComponent.hasPrefix(".") { count += 1 }
            // Of a file in Git LFS, the library has the pointer only.
            bytes += isLibrary ? Pointer(at: file)?.size ?? facts.fileSize ?? 0 : facts.fileSize ?? 0
        }
        return (count, bytes)
    }

    /// A file as people know it: "Preise: herren".
    func name(of path: String) async -> String {
        guard let pieces = document(of: path)?.split(separator: "/").map(String.init), let part = parts.first(where: { $0.name == pieces[0] }) else {
            return path
        }
        guard pieces.count > 1, pieces[1] != Draft.order else { return part.label }
        let title = (try? await entries(of: part))?.entries.first { $0.id == pieces[1] }?.title
        return "\(part.label): \(title ?? pieces[1])"
    }
}
