import Foundation

/// Reads the whole content, away from the main thread. It has an engine of its own, which keeps the content in memory and
/// reads again only the files that changed.
actor Reader {
    let content: URL, schema: String
    private var language: String
    private var engine: Engine?
    private var age: Age?
    /// The version of the files that the engine has in its memory.
    var seen = -1
    private var answers: [String: any Sendable] = [:]
    private var index = SearchIndex()
    /// The version of the files that the index has.
    private var indexed = -1

    init(content: URL, schema: String, language: String) {
        self.content = content
        self.schema = schema
        self.language = language
    }

    /// The answer for a version of the files. The same question again costs nothing.
    func ask<Answer: Decodable & Sendable>(_ action: String, _ arguments: sending [Any?] = [], at version: Int) throws -> Answer {
        let key = arguments.isEmpty ? action : arguments.count == 1 && arguments[0] is String ? "\(action) \(arguments[0]!)" : nil
        if version > seen { answers = [:] } else if let key, let kept = answers[key], let answer = kept as? Answer { return answer }
        let engine = try ready()
        if version > seen {
            try engine.run("look", [])
            seen = version
        }
        let answer: Answer = try engine.call(action, arguments)
        if let key { answers[key] = answer }
        return answer
    }

    /// Where the words are, in all documents and in the names of the files. Only the first question reads everything.
    func search(_ words: String, files: [LibraryFile], at version: Int) throws -> Found {
        if max(version, seen) > indexed {
            index.take(try ask("texts", at: version) as SearchIndex.Texts)
            // The index has it now.
            answers["texts"] = nil
            indexed = seen
        }
        return index.find(words, files: files)
    }

    /// Another language. What was answered before is in the old one.
    func speak(_ language: String) throws {
        self.language = language
        answers = [:]
        try engine?.run("speak", [language])
    }

    /// Whether the website has its content in another form than this app.
    func knownAge() throws -> Age? {
        _ = try ready()
        return age
    }

    private func ready() throws -> Engine {
        if let engine { return engine }
        let new = try Engine(content: content)
        let model: Model = try new.call("open", [schema, language])
        age = model.age
        engine = new
        return new
    }
}
