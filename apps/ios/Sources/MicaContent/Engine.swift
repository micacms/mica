import Foundation
import JavaScriptCore

public struct EngineError: LocalizedError {
    public let message: String
    public init(message: String) { self.message = message }
    public var errorDescription: String? { message }
}

/// Mica's core in the JavaScript engine of the system. It reads the content folder and nothing else. Only its owner uses it.
final class Engine: @unchecked Sendable {
    /// The documents of the last `look`, read in parallel before the core asks for them one by one. Each goes away with its first use.
    private final class Texts: @unchecked Sendable {
        private var texts: [String: String] = [:]
        private let lock = NSLock()
        func take(_ path: String) -> String? { lock.withLock { texts.removeValue(forKey: path) } }
        func read(_ paths: [String], in content: URL) {
            let folder = content.path
            // A text that nobody asked for is old by now.
            lock.withLock { texts = [:] }
            DispatchQueue.concurrentPerform(iterations: (paths.count + 63) / 64) { part in
                let some = paths[part * 64..<min(paths.count, part * 64 + 64)].compactMap { path in
                    (try? String(contentsOfFile: "\(folder)/\(path)", encoding: .utf8)).map { (path, $0) }
                }
                lock.withLock { for (path, text) in some { texts[path] = text } }
            }
        }
    }

    private let context = JSContext()!
    let content: URL

    init(content: URL) throws {
        self.content = content
        #if DEBUG
            context.isInspectable = true
        #endif
        let native = JSValue(newObjectIn: context)!
        let texts = Texts()
        let read: @convention(block) (String) -> Any = { path in
            if let text = texts.take(path) { return text }
            return (try? String(contentsOf: content.appending(path: path), encoding: .utf8)) ?? NSNull()
        }
        let list: @convention(block) (String) -> [[String: String]] = { path in
            let items = (try? FileManager.default.contentsOfDirectory(at: content.appending(path: path), includingPropertiesForKeys: [.isDirectoryKey])) ?? []
            return items.map { ["name": $0.lastPathComponent, "type": $0.hasDirectoryPath ? "directory" : "file"] }
        }
        let exists: @convention(block) (String) -> Bool = { FileManager.default.fileExists(atPath: content.appending(path: $0).path) }
        let look: @convention(block) ([String]) -> String = { Self.look(at: $0, in: content) }
        let fetch: @convention(block) ([String]) -> Void = { texts.read($0, in: content) }
        native.setObject(fetch, forKeyedSubscript: "fetch" as NSString)
        native.setObject(look, forKeyedSubscript: "look" as NSString)
        // The engine has no web functions: the core needs an address parser, Base64 and random bytes.
        let address: @convention(block) (String) -> Any = { text in
            guard let url = URL(string: text), let scheme = url.scheme?.lowercased() else { return NSNull() }
            if ["http", "https"].contains(scheme), url.host() == nil { return NSNull() }
            let host = url.host() ?? ""
            let port = url.port.map { ":\($0)" } ?? ""
            return ["href": url.absoluteString, "protocol": "\(scheme):", "hostname": host, "origin": "\(scheme)://\(host)\(port)"]
        }
        let random: @convention(block) (Int) -> [UInt8] = { count in (0..<count).map { _ in UInt8.random(in: .min ... .max) } }
        let base64: @convention(block) (String) -> Any = { text in
            Data(base64Encoded: text).flatMap { String(data: $0, encoding: .isoLatin1) } ?? NSNull()
        }
        // The start of a file can end inside a letter.
        let utf8: @convention(block) ([Int], Bool, Bool) -> Any = { bytes, isStrict, isPart in
            var data = Data(bytes.map { UInt8(truncatingIfNeeded: $0) })
            for _ in 0..<(isPart ? 4 : 1) {
                if let text = String(data: data, encoding: .utf8) { return text }
                data = data.dropLast()
            }
            return isStrict ? NSNull() : String(decoding: bytes.map { UInt8(truncatingIfNeeded: $0) }, as: UTF8.self)
        }
        native.setObject(utf8, forKeyedSubscript: "utf8" as NSString)
        native.setObject(base64, forKeyedSubscript: "base64" as NSString)
        native.setObject(read, forKeyedSubscript: "read" as NSString)
        native.setObject(list, forKeyedSubscript: "list" as NSString)
        native.setObject(exists, forKeyedSubscript: "exists" as NSString)
        native.setObject(address, forKeyedSubscript: "address" as NSString)
        native.setObject(random, forKeyedSubscript: "random" as NSString)
        context.setObject(native, forKeyedSubscript: "native" as NSString)
        context.evaluateScript(
            """
            globalThis.URL = class { constructor(text) { const parts = native.address(text); if (!parts) throw new TypeError("Invalid URL"); Object.assign(this, parts); } };
            globalThis.TextDecoder = class {
              constructor(_, options) { this.fatal = options?.fatal === true; }
              decode(bytes, options) { const text = native.utf8([...bytes], this.fatal, options?.stream === true); if (text === null) throw new TypeError("Not UTF-8"); return text; }
            };
            globalThis.atob = (text) => native.base64(text + "=".repeat((4 - text.length % 4) % 4));
            globalThis.crypto = { getRandomValues: (array) => { array.set(native.random(array.length)); return array; } };
            """)
        let file = Bundle.module.url(forResource: "mica", withExtension: "js")!
        context.evaluateScript(try String(contentsOf: file, encoding: .utf8), withSourceURL: file)
        if let problem = context.exception { throw EngineError(message: "\(problem)") }
    }

    /// The folders and documents of the parts of a website. It asks the file system only once for each file: see `native.look` in the bridge.
    private static func look(at parts: [String], in content: URL) -> String {
        var found = ""
        var isFirst = true
        let start = content.path.utf8.count + 1
        var roots = parts.map { strdup(content.path + "/" + $0) } + [nil]
        defer { for root in roots { free(root) } }
        guard let walk = fts_open(&roots, FTS_PHYSICAL | FTS_NOCHDIR, nil) else { return "" }
        defer { fts_close(walk) }
        while let item = fts_read(walk) {
            let kind = Int32(item.pointee.fts_info)
            let level = item.pointee.fts_level
            guard level > 0, kind == FTS_D || kind == FTS_F else { continue }
            let path = String(
                decoding: UnsafeRawBufferPointer(start: item.pointee.fts_path + start, count: Int(item.pointee.fts_pathlen) - start), as: UTF8.self)
            if kind == FTS_D {
                // The files of an entry are in its own folder. What is deeper is no document.
                if level > 1 { _ = fts_set(walk, item, FTS_SKIP) }
            }
            let stat = item.pointee.fts_statp.pointee
            if !isFirst { found += "\0" }
            isFirst = false
            found += path
            found += "\0"
            if kind == FTS_F { found += "\(stat.st_mtimespec.tv_sec).\(stat.st_mtimespec.tv_nsec) \(stat.st_size) \(stat.st_ino)" }
        }
        return found
    }

    func call<Answer: Decodable>(_ action: String, _ arguments: [Any?]) throws -> Answer {
        let list = arguments.map { $0 ?? NSNull() }
        // The system stops the app for a value that JSON does not have, such as an endless number.
        guard JSONSerialization.isValidJSONObject(list) else { throw EngineError(message: "\(action) got a value that is not JSON.") }
        let json = String(decoding: try JSONSerialization.data(withJSONObject: list), as: UTF8.self)
        var outcome: Result<String, EngineError>?
        let done: @convention(block) (JSValue, String) -> Void = { error, answer in
            outcome = error.isNull ? .success(answer) : .failure(EngineError(message: error.toString()))
        }
        context.exception = nil
        context.objectForKeyedSubscript("mica").call(withArguments: [action, json, unsafeBitCast(done, to: AnyObject.self)])
        if let problem = context.exception { throw EngineError(message: "\(problem)") }
        guard let outcome else { throw EngineError(message: "\(action) did not finish.") }
        return try JSONDecoder().decode(Answer.self, from: Data(outcome.get().utf8))
    }

    func run(_ action: String, _ arguments: [Any?]) throws {
        struct Nothing: Decodable { init(from decoder: Decoder) {} }
        let _: Nothing = try call(action, arguments)
    }
}
