import Foundation
import MicaGit

/// What is saved and not published yet.
extension Workspace {
    func forgetChanges() {
        seenChanges = nil
        resets += 1
    }

    /// The files that differ from the last commit. Only the app writes here, so Git looks at all files once, and then at what the app wrote.
    func changes() async throws -> [FileChange] {
        let before = looking
        let task = Task {
            _ = try? await before?.value
            let paths = touched
            let known = seenChanges
            let now = resets
            touched = []
            do {
                let fresh = try await repository.changes(among: known == nil ? nil : Array(paths))
                var all = known ?? [:]
                for path in paths { all[path] = nil }
                for change in fresh { all[change.path] = change }
                if now == resets { seenChanges = all }
                return all.values.sorted { $0.path < $1.path }
            } catch {
                seenChanges = nil
                throw error
            }
        }
        looking = task
        return try await task.value
    }

    func putBackFiles(_ changes: [FileChange]) async throws {
        defer { touched.formUnion(changes.map(\.path)) }
        try await repository.discard(changes)
    }

    /// Lists what is not published yet. One run answers all who asked before it began.
    public func readDrafts() async {
        asked += 1
        let mine = asked
        while answered < mine {
            if let reading {
                await reading.value
                continue
            }
            let now = asked
            let task = Task {
                await listDrafts()
                answered = now
                reading = nil
            }
            reading = task
            await task.value
        }
    }

    private func listDrafts() async {
        // A new workspace has the folder now.
        guard !isOutdated else { return }
        let seen = justSaved
        guard let changes = try? await changes() else { return }
        defer {
            justSaved.subtract(seen)
            knowsDrafts = true
        }
        waiting = (try? await repository.waiting()) ?? 0
        if let host = try? await repository.hostCommit(), host != datedCommit {
            (lastChange, datedCommit) = (try? await repository.lastChange(in: root), host)
        }
        var files: [String: [FileChange]] = [:]
        var order: [String] = []
        for change in changes {
            guard let key = document(of: change.path) else { continue }
            if files[key] == nil { order.append(key) }
            files[key, default: []].append(change)
        }
        var found: [Draft] = []
        var removed: [String: String] = [:]
        for key in order {
            let pieces = key.split(separator: "/", maxSplits: 1).map(String.init)
            guard let part = parts.first(where: { $0.name == pieces[0] }) else { continue }
            let entry = pieces.count > 1 ? pieces[1] : nil
            if entry == Draft.order {
                let path = files[key]![0].path
                guard let before = try? await repository.committed([path]),
                    let review: Review = try? await reader.ask("reviewOrder", [part.name, before[path]], at: version)
                else { continue }
                found.append(Draft(id: key, kind: .order, part: part, entry: nil, review: review, files: files[key]!))
                continue
            }
            // All files of the entry: an unchanged text belongs to the published version too.
            let folder = content.appending(path: key)
            let names = ((try? FileManager.default.contentsOfDirectory(atPath: folder.path)) ?? []).map { inProject("\(key)/\($0)") }
            let paths = Set(names + files[key]!.map(\.path)).filter { path in
                let name = path.dropFirst(inProject(key).count + 1)
                return name == "index.json" || name.hasSuffix(".mdoc") && !name.contains("/")
            }.sorted()
            let now = version
            let before = (try? await repository.committed(paths)) ?? [:]
            let published = Dictionary(uniqueKeysWithValues: before.map { (inContent($0.key), $0.value) })
            guard let review: Review = try? await reader.ask("review", [part.name, entry, published], at: version) else { continue }
            let id = "\(part.name)/\(entry ?? "")"
            // Nothing to publish: the files get their old form back.
            if review.isSame == true, now == version, !isBusy, editors[id]?.isDirty != true, (try? write(published.mapValues { Data($0.utf8) })) != nil {
                editors[id]?.reload()
                continue
            }
            if review.isRemoved { removed[id] = before.values.joined(separator: "\n") }
            found.append(Draft(id: id, kind: .document, part: part, entry: entry, review: review, files: files[key]!))
        }
        // A deleted image belongs to the deleted entry that used it, or it is a change of its own.
        for change in changes where !change.isNew && change.path.hasPrefix(inProject("media/")) {
            let path = inContent(change.path)
            if let owner = found.firstIndex(where: { removed[$0.id]?.contains("/" + path) == true }) {
                let draft = found[owner]
                found[owner] = Draft(id: draft.id, kind: draft.kind, part: draft.part, entry: draft.entry, review: draft.review, files: draft.files + [change])
            } else {
                let review = Review(title: (path as NSString).lastPathComponent, isNew: false, isRemoved: change.isRemoved, changes: [])
                found.append(Draft(id: path, kind: .image, part: nil, entry: nil, review: review, files: [change]))
            }
        }
        for change in added.isEmpty ? [] : lonePhotos(changes) where added.contains("/" + inContent(change.path)) {
            let path = inContent(change.path)
            found.append(
                Draft(
                    id: path, kind: .image, part: nil, entry: nil,
                    review: Review(title: (path as NSString).lastPathComponent, isNew: true, isRemoved: false, changes: []), files: [change]))
        }
        let all = found.flatMap(\.files).map { ["path": inContent($0.path), "kind": $0.isNew ? "create" : $0.isRemoved ? "delete" : "update"] }
        let problems: [String: [Draft.Flaw]]? = all.isEmpty ? [:] : try? await reader.ask("check", [all], at: version)
        drafts = found.map { draft in
            var draft = draft
            guard let problems else {
                draft.problems = [Draft.Flaw(text: String(localized: "Mica could not check this change."), place: nil)]
                return draft
            }
            draft.problems = Set([draft.id] + draft.files.map { inContent($0.path) }).sorted().flatMap { problems[$0] ?? [] }
            // The model can lock a part while a draft of it waits. Publish has its own words for a website of another age.
            if age == nil, let locked = draft.part?.locked { draft.problems.insert(Draft.Flaw(text: locked, place: nil), at: 0) }
            return draft
        }
    }

    func inContent(_ path: String) -> String { String(path.dropFirst(root.isEmpty ? 0 : root.count + 1)) }
    func inProject(_ path: String) -> String { root.isEmpty ? path : "\(root)/\(path)" }

    /// `pricing/herren` for `content/pricing/herren/index.json`; nil for a file that is not a document of the model.
    func document(of path: String) -> String? {
        guard root.isEmpty || path.hasPrefix("\(root)/") else { return nil }
        let pieces = path.dropFirst(root.isEmpty ? 0 : root.count + 1).split(separator: "/").map(String.init)
        guard let part = parts.first(where: { $0.name == pieces.first }) else { return nil }
        // A document can have more files in folders of its own.
        if part.collection { return pieces.count > 2 || pieces.count == 2 && pieces[1] == Draft.order ? "\(pieces[0])/\(pieces[1])" : nil }
        return pieces.count > 1 ? pieces[0] : nil
    }

    @discardableResult
    public func discard(_ draft: Draft) async -> Outcome {
        await exclusively {
            try await putBackFiles(draft.files)
            if draft.kind == .image { added.remove("/" + draft.id) }
            if draft.kind == .document {
                editors[draft.id]?.forget()
                if draft.review.isNew { editors[draft.id] = nil }
            }
            try await dropUnusedPhotos()
            // An entry that comes back needs its photos.
            let texts = draft.files.compactMap { try? String(contentsOf: content.appending(path: inContent($0.path)), encoding: .utf8) }
            try await putBackFiles(
                changes().filter { change in
                    change.isRemoved && document(of: change.path) == nil && texts.contains { $0.contains("/" + inContent(change.path)) }
                })
        }
    }

    /// A photo that was chosen and then replaced again is not part of the change. One in a form that is not saved stays.
    @discardableResult
    func dropUnusedPhotos() async throws -> [String: Data] {
        struct Use: Decodable { let path: String }
        let open: [Use] = try engine.call("filesOf", [unsaved])
        let inForms = Set(open.map(\.path))
        let unused = try await unusedPhotos(changes()).filter { !inForms.contains("/" + inContent($0.path)) }
        let dropped = files(in: unused.map { inContent($0.path) })
        try await putBackFiles(unused)
        return dropped
    }

    /// The new photos that no changed document uses, and that nobody put into the library by hand.
    func unusedPhotos(_ changes: [FileChange]) -> [FileChange] { lonePhotos(changes).filter { !added.contains("/" + inContent($0.path)) } }

    func lonePhotos(_ changes: [FileChange]) -> [FileChange] {
        let texts = changes.filter { document(of: $0.path) != nil }.compactMap {
            try? String(contentsOf: content.appending(path: inContent($0.path)), encoding: .utf8)
        }
        return changes.filter { change in
            change.isNew && change.path.hasPrefix(inProject("media/")) && !texts.contains { $0.contains("/" + inContent(change.path)) }
        }
    }
}
