import Foundation
import MicaGit

/// The icon of a website, such as its favicon: in its project, or as its first page names it.
public enum SiteIcon {
    /// The best icon in a folder with the public files of a website, or in a folder there, such as `public/images`. Nil when the project has only the content.
    public static func find(in folder: URL) -> URL? {
        let manager = FileManager.default
        let skipped: Set = ["node_modules", "dist", "media", "src"]
        let isPublic = { (place: URL) in ["public", "static"].contains(place.lastPathComponent) }
        var level = [(place: folder, isPublic: isPublic(folder))]
        for _ in 0..<5 {
            var next: [(place: URL, isPublic: Bool)] = []
            var found: [(rank: Int, file: URL)] = []
            for (place, isOpen) in level {
                for item in (try? manager.contentsOfDirectory(at: place, includingPropertiesForKeys: [.isDirectoryKey], options: .skipsHiddenFiles)) ?? [] {
                    if item.hasDirectoryPath {
                        if !skipped.contains(item.lastPathComponent) { next.append((item, isOpen || isPublic(item))) }
                    } else if isOpen, let rank = rank(item.lastPathComponent), Pointer(at: item) == nil {
                        found.append((rank, item))
                    }
                }
            }
            if let best = found.sorted(by: { ($0.rank, $1.file.path) > ($1.rank, $0.file.path) }).first { return best.file }
            // A folder for each entry: the icon is not there.
            level = next.count > 200 ? [] : next
        }
        return nil
    }

    /// The icons that a page names, the best one first, and then the usual places.
    public static func links(in html: String, at page: URL) -> [URL] {
        func value(_ name: String, _ tag: Substring) -> String? {
            guard let found = tag.firstMatch(of: try! Regex("(?i)\\s\(name)\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+))")) else { return nil }
            return (1...3).lazy.compactMap { found.output[$0].substring }.first.map { $0.replacingOccurrences(of: "&amp;", with: "&") }
        }
        let named = html.matches(of: #/(?i)<link\b[^>]*>/#).compactMap { match -> (Int, URL)? in
            let tag = match.output
            let rel = value("rel", tag)?.lowercased().split(separator: " ") ?? []
            guard rel.contains("icon") || rel.contains("apple-touch-icon"), let link = value("href", tag),
                let url = URL(string: link, relativeTo: page)?.absoluteURL, ["http", "https", "data"].contains(url.scheme)
            else { return nil }
            let side = value("sizes", tag)?.lowercased().split(separator: "x").first.flatMap { Int($0) } ?? 0
            return (rel.contains("apple-touch-icon") ? 5 : side >= 96 ? 4 : rank("favicon.\(url.pathExtension.lowercased())") ?? 1, url)
        }
        let best = named.enumerated().sorted { ($0.element.0, $1.offset) > ($1.element.0, $0.offset) }.map(\.element.1)
        return best + ["/apple-touch-icon.png", "/favicon.ico"].compactMap { URL(string: $0, relativeTo: page)?.absoluteURL }.filter { !best.contains($0) }
    }

    /// How well a file shows the website on a phone; nil for a file that is no icon.
    private static func rank(_ name: String) -> Int? {
        let name = name.lowercased()
        guard let found = name.wholeMatch(of: #/(apple-touch-icon|favicon|icon|android-chrome)(?:[-_](\d+)(?:x\d+)?)?(?:-precomposed)?\.(png|svg|ico)/#) else {
            return nil
        }
        if found.1 == "apple-touch-icon" { return 5 }
        return found.3 == "svg" ? 3 : found.3 == "ico" ? 1 : (found.2.flatMap { Int($0) } ?? 0) >= 96 ? 4 : 2
    }
}
