import CryptoKit
import Foundation
import MicaGit
import Observation

/// The website's templates as its build made them for this app: JavaScript that makes the pages, and their styles, scripts and fonts.
/// The content is not in it.
public final class PreviewBundle: @unchecked Sendable {
    public struct Manifest: Decodable, Sendable {
        /// The file in `server/` that starts the renderer.
        public let entry: String
        /// The content root, as the templates know it.
        public let root: String
        public let site: String
        private let hosts: [String]
        /// The hosts that the pages can use, such as `https://*.example.com`. What names no host, such as `*`, would open all of them.
        public var openHosts: [String] { hosts.filter { $0.wholeMatch(of: #/https://(\*\.)?[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]+)?(/[^\s;,'"]*)?/#) != nil } }
        public func opens(_ url: URL) -> Bool {
            guard url.scheme == "https", let host = url.host()?.lowercased() else { return false }
            return openHosts.contains { one in
                guard let open = URLComponents(string: one.replacing("://*.", with: "://")) else { return false }
                let name = (open.host ?? "").lowercased()
                return (one.hasPrefix("https://*.") ? host.hasSuffix("." + name) : host == name) && (open.port ?? 443) == (url.port ?? 443)
                    && url.path().hasPrefix(open.path)
            }
        }
        /// The other files of the project that the bundle has, so that a template can look into a folder.
        let files: [String]?
        let model: String
    }
    private struct Form: Decodable { let format: Int }
    /// The form of the bundle that this app knows: `contract.ts` of `@micacms/astro` says what it is.
    private static let format = 2

    public let manifest: Manifest
    public let commit: String
    private let read: (String) -> Data?
    /// The templates came with the app, for a website that is in the app too.
    private let isOwn: Bool
    private let lock = NSLock()

    /// The one that the website has beside its content. Nil when it has none.
    convenience init?(_ site: Site) throws {
        guard let commit = site.bundleCommit() else { return nil }
        try self.init(commit, isOwn: false) { site.bundleFile($0, of: commit) }
    }
    /// The one in a folder of the app.
    convenience init(own folder: URL) throws { try self.init("app", isOwn: true) { try? Data(contentsOf: folder.appending(path: $0)) } }

    private init(_ commit: String, isOwn: Bool, _ read: @escaping (String) -> Data?) throws {
        guard let text = read("manifest.json") else { throw PreviewProblem.broken("manifest.json") }
        let manifest: Manifest
        // Another form can have another manifest.
        guard (try? JSONDecoder().decode(Form.self, from: text))?.format == Self.format else { throw PreviewProblem.otherVersion }
        do { manifest = try JSONDecoder().decode(Manifest.self, from: text) } catch { throw PreviewProblem.broken("manifest.json") }
        (self.read, self.commit, self.isOwn, self.manifest) = (read, commit, isOwn, manifest)
    }

    public func file(_ path: String) -> Data? { lock.withLock { read(path) } }

    /// The templates are not too old for this model. The ones of the app fit the model of the app in each language.
    public func fits(_ schema: String) -> Bool { isOwn || isMade(for: schema) }
    public func isMade(for schema: String) -> Bool {
        SHA256.hash(data: Data(schema.utf8)).map { String(format: "%02x", $0) }.joined() == manifest.model
    }
}

public enum PreviewProblem: LocalizedError, Equatable {
    /// The host has no bundle.
    case missing
    /// The bundle is for another version of this app.
    case otherVersion
    /// The templates gave no answer.
    case slow
    /// With what the templates or the system said, for a developer.
    case broken(String)

    public init(_ error: any Error) { self = error as? PreviewProblem ?? .broken(error.localizedDescription) }

    public var details: String? { if case .broken(let what) = self { what } else { nil } }

    public var errorDescription: String? {
        switch self {
        case .missing: String(localized: "This website has no preview for the app yet.")
        case .otherVersion: String(localized: "The preview of this website needs another version of this app.")
        case .slow: String(localized: "The preview took too long, so the app stopped it.")
        case .broken: String(localized: "The preview of this website does not work at the moment.")
        }
    }
}

/// The content as the renderer reads it: the texts, and the names of the other files.
public struct PreviewContent: Sendable {
    private struct Stamp: Equatable, Sendable { let date: Date?, size: Int? }
    public private(set) var texts: [String: String] = [:]
    private var stamps: [String: Stamp] = [:]
    /// The files that are in Git LFS, as the project has them.
    private var pointers: [String: Pointer] = [:]
    private static let pointer = 60...200

    /// Reads what is new since `old`, so that a save costs little.
    public init(of folder: URL, after old: PreviewContent? = nil) {
        let keys: [URLResourceKey] = [.contentModificationDateKey, .fileSizeKey, .isRegularFileKey]
        // On a phone, the same folder is below `/var` and below `/private/var`, so only the paths from the folder count.
        let all = FileManager.default.enumerator(at: folder.resolvingSymlinksInPath(), includingPropertiesForKeys: keys, options: .producesRelativePathURLs)
        for case let file as URL in all ?? .init() {
            guard let facts = try? file.resourceValues(forKeys: Set(keys)), facts.isRegularFile == true else { continue }
            let path = file.relativePath
            let stamp = Stamp(date: facts.contentModificationDate, size: facts.fileSize)
            stamps[path] = stamp
            if Self.pointer.contains(facts.fileSize ?? 0), !path.hasSuffix(".json"), !path.hasSuffix(".mdoc") {
                pointers[path] = old?.stamps[path] == stamp ? old?.pointers[path] : Pointer(at: file)
            }
            guard path.hasSuffix(".json") || path.hasSuffix(".mdoc") else { continue }
            texts[path] = old?.stamps[path] == stamp ? old?.texts[path] : try? String(contentsOf: file, encoding: .utf8)
        }
    }

    var paths: [String] { Array(stamps.keys) }
    /// The files that are only on the host, with what the project has in their place.
    func pointers(without files: LargeFiles) -> [String: String] { pointers.filter { !files.has($0.value) }.mapValues(\.text) }

    /// The texts that are other ones than in `old`; nil for one that is gone. Without an answer, more than texts changed.
    public func changes(since old: PreviewContent) -> [String: String?] {
        var found: [String: String?] = [:]
        for (path, text) in texts where old.texts[path] != text { found[path] = text }
        for path in old.texts.keys where texts[path] == nil { found.updateValue(nil, forKey: path) }
        return found
    }
    /// Files that are no texts came or went, such as a photo.
    public func hasOtherFiles(than old: PreviewContent) -> Bool {
        stamps.count - texts.count != old.stamps.count - old.texts.count || stamps.contains { texts[$0.key] == nil && old.stamps[$0.key] != $0.value }
    }
}

/// How much the photos of one page can cost with mobile data. Git LFS has only the full size of a photo.
@MainActor @Observable
public final class PhotoBudget {
    public static var most = 5_000_000
    /// The phone uses mobile data, or saves data.
    public var isOn = false
    /// A person wants the other photos too.
    public private(set) var isLifted = false
    /// The photos that a page did not get, with their sizes.
    public private(set) var waiting: [Pointer: Int] = [:]
    @ObservationIgnored private var given: [Pointer: Int] = [:]

    func allows(_ pointer: Pointer) -> Bool {
        if !isOn || isLifted || given[pointer] != nil { return true }
        guard given.values.reduce(pointer.size, +) <= Self.most else {
            waiting[pointer] = pointer.size
            return false
        }
        given[pointer] = pointer.size
        return true
    }

    /// Another page is on its way.
    public func restart() { (given, waiting) = ([:], [:]) }
    public func lift() { (isLifted, waiting) = (true, [:]) }
    /// The preview begins again.
    public func reset() {
        isLifted = false
        restart()
    }
}

/// What the preview needs of a website. It works away from the screen.
public final class PreviewSource: Sendable {
    public let bundle: PreviewBundle
    private let content: URL
    private let large: LargeFiles
    private let budget: PhotoBudget
    private let cache: URL

    init(bundle: PreviewBundle, content: URL, large: LargeFiles, budget: PhotoBudget) {
        (self.bundle, self.content, self.large, self.budget) = (bundle, content.resolvingSymlinksInPath(), large, budget)
        cache = Self.cache
    }

    private static let cache = URL.cachesDirectory.appending(path: "preview")
    /// The pictures of all websites. A preview makes the ones that it needs again.
    public static func forgetPictures() { try? FileManager.default.removeItem(at: cache) }

    public func read(after old: PreviewContent?) -> PreviewContent { PreviewContent(of: content, after: old) }

    /// The start of the renderer: all texts, all names, the sizes of the images, and the collections of others.
    public func start(_ now: PreviewContent) throws -> Data {
        guard let others = bundle.file("others.txt"), let sizes = bundle.file("sizes.json"),
            var known = try JSONSerialization.jsonObject(with: sizes) as? [String: Any]
        else { throw PreviewProblem.broken("sizes.json") }
        for path in now.paths where known[path] == nil && PreviewPicture.isPicture(path) {
            // A photo that is only on the host has the usual size until it is here.
            known[path] = file(path).flatMap(PreviewPicture.size) ?? [1600, 1200, "jpeg"]
        }
        return try JSONSerialization.data(
            withJSONObject: [
                "root": bundle.manifest.root, "pointers": now.pointers(without: large), "files": now.texts, "list": now.paths,
                "beside": bundle.manifest.files ?? [], "sizes": known,
                "others": String(decoding: others, as: UTF8.self),
                // An entry that the templates do not take, such as after a change of the model, is left out.
                "tolerant": true,
            ] as [String: Any])
    }

    /// A file of the content, by its path from the root. Nil for one that leaves it, and for one that is only on the host.
    private func file(_ path: String) -> URL? {
        guard let place = place(path) else { return nil }
        if let pointer = Pointer(at: place) { return large.has(pointer) ? large.place(of: pointer) : nil }
        return FileManager.default.fileExists(atPath: place.path) ? place : nil
    }
    private func place(_ path: String) -> URL? {
        let place = content.appending(path: path).standardizedFileURL.resolvingSymlinksInPath()
        return place.path.hasPrefix(content.path + "/") ? place : nil
    }

    /// What a template reads from the project: a file of the content, or one that the bundle has.
    public func read(_ path: String) -> Data? {
        let root = bundle.manifest.root + "/"
        guard path.hasPrefix(root) else { return bundle.file("files/" + path) }
        return file(String(path.dropFirst(root.count))).flatMap { try? Data(contentsOf: $0, options: .mappedIfSafe) }
    }

    /// Gets a file from Git LFS. False when that does not work, and when it waits because of mobile data.
    public func load(_ path: String) async -> Bool {
        let root = bundle.manifest.root + "/"
        guard path.hasPrefix(root), let pointer = place(String(path.dropFirst(root.count))).flatMap(Pointer.init(at:)) else { return true }
        if large.has(pointer) { return true }
        guard await budget.allows(pointer) else { return false }
        return (try? await large.load(pointer)) != nil
    }

    /// A picture of the content as a page needs it. It stays in the cache of the phone.
    public func picture(_ path: String, _ change: PreviewPicture) async -> (data: Data, type: String)? {
        guard await load(path), path.hasPrefix(bundle.manifest.root + "/"), let file = file(String(path.dropFirst(bundle.manifest.root.count + 1))) else {
            return nil
        }
        if path.lowercased().hasSuffix(".svg") { return (try? Data(contentsOf: file)).map { ($0, "image/svg+xml") } }
        let date = (try? FileManager.default.attributesOfItem(atPath: file.path)[.modificationDate] as? Date)?.timeIntervalSince1970 ?? 0
        let name = SHA256.hash(data: Data("\(file.path) \(date) \(change)".utf8)).prefix(16).map { String(format: "%02x", $0) }.joined()
        let kept = cache.appending(path: name)
        if let data = try? Data(contentsOf: kept) { return (data, PreviewPicture.type(of: data)) }
        guard let data = change.make(from: file) else { return nil }
        try? FileManager.default.createDirectory(at: cache, withIntermediateDirectories: true)
        try? data.write(to: kept, options: .atomic)
        return (data, PreviewPicture.type(of: data))
    }
}

extension Workspace {
    /// The preview with the templates that are on this phone; nil when there are none yet.
    public func preview() throws -> PreviewSource? {
        let (content, large, budget) = (content, largeFiles, photoBudget)
        return try (ownPreview.map(PreviewBundle.init(own:)) ?? PreviewBundle(reopened())).map {
            PreviewSource(bundle: $0, content: content, large: large, budget: budget)
        }
    }

    /// Asks the host for the templates. True when there are other ones now.
    /// The connection is one of its own: Publish does not wait for it, and it ends when nobody waits for the templates any more.
    public func updatePreview(_ work: Work? = nil) async throws -> Bool {
        if ownPreview != nil { return false }
        let own = Repository(try reopened())
        let before = await own.bundleCommit()
        offersPreview = try await own.fetchBundle(work)
        guard offersPreview else { throw PreviewProblem.missing }
        return await own.bundleCommit() != before
    }

    /// The path of the page of a document in the preview, also of one that is not published yet.
    public func previewPath(of part: Part, _ id: String?, language: String? = nil) -> String? {
        (try? engine.call("page", [part.name, id, language, false]) as String?) ?? nil
    }
}
