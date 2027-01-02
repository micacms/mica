import Foundation
import MicaGit

/// The way between this device and the website.
extension Workspace {
    /// The app is on the screen again.
    public func refresh() async {
        forgetChanges()
        await readDrafts()
        watch()
        if waiting > 0 { await networkReturned() } else { _ = await update() }
    }

    func askHost(_ work: Work? = nil) async throws {
        try await network.fetch(work)
        offersPreview = await network.offersBundle() || ownPreview != nil
    }

    /// Gets what others published.
    public func update() async -> Outcome {
        guard !isBusy, !isUpdating, !isOutdated else { return .failed(String(localized: "The app is still busy.")) }
        isUpdating = true
        let work = Work(.update)
        // A person waits for Publish, and not for this.
        if self.work == nil { self.work = work }
        defer {
            isUpdating = false
            if self.work === work { self.work = nil }
        }
        let answer = await outcome(of: { try await askHost(work) })
        note(answer, online: true)
        if answer == .published { tries += 1 }
        // Publish gets the news itself. And without news nothing changes, so nobody has to wait.
        guard answer == .published, !isLocked, (try? await repository.hasNews()) != false, !isLocked else {
            await readDrafts()
            return answer
        }
        if await newsMustWait() { return answer }
        work.reach(.writing(0))
        return await exclusively {
            // A draft of a document that somebody else changed: Publish asks whose version wins.
            do { try await repository.catchUp() } catch SiteError.conflict {} catch SiteError.git(code: -13, _) {}
        }
    }

    /// The news from the host do not fit with a form that is not a file yet, such as one with a wrong value.
    /// A new model closes the form, and what is in it would be lost. And a form does not know what somebody else changed in its document since:
    /// its next save would take that away without a question. Once it is a draft, Git sees both changes.
    private func newsMustWait() async -> Bool {
        // What was not finished before the last start is a form again.
        await prepare()
        while true {
            saveAll()
            let forms = Set(unsaved)
            if forms.isEmpty { return false }
            let folders = open.allObjects.filter { forms.contains($0.draft) && ($0.id != nil || !$0.part.collection) }
                .map { inProject($0.part.collection ? "\($0.part.name)/\($0.id!)/" : "\($0.part.name)/") }
            guard (try? await repository.onHost(inProject(".mica/schema.json"))) == schema, let news = try? await repository.news(),
                !news.contains(where: { path in folders.contains { path.hasPrefix($0) } })
            else { return true }
            // Somebody can have typed in the meantime.
            saveAll()
            if Set(unsaved) == forms { return false }
        }
    }

    /// Sends all drafts to the website. `answers`: whose version wins, for each document in conflict.
    @discardableResult
    public func publish(_ answers: [Clash.ID: Winner] = [:]) async -> Outcome {
        guard !isPublishing, !isOutdated else { return .failed(String(localized: "The app is still busy.")) }
        begin()
        defer { end() }
        var names: [Clash.ID: Decisions.Name] = [:]
        if case .conflict(let clashes) = outcome { for one in clashes { names[one.id] = .init(title: one.title, label: one.label) } }
        let end = await publishDrafts(answers.isEmpty ? nil : seen.map { Decisions(seen: $0, winners: answers, names: names) })
        outcome = end
        if !answers.isEmpty { await readKept() }
        return end
    }

    private func begin() { (isPublishing, work) = (true, Work(.publish)) }
    private func end() { (isPublishing, work) = (false, nil) }

    private func publishDrafts(_ decisions: Decisions?) async -> Outcome {
        await prepare()
        while isBusy || isUpdating { try? await Task.sleep(for: .milliseconds(100)) }
        saveAll()
        if editors.values.contains(where: \.hasProblem) { return .failed(String(localized: "A document has a value that is not correct yet.")) }
        await readDrafts()
        let ready = drafts
        if let age, !ready.isEmpty || waiting > 0 { return .failed(age.words) }
        guard ready.allSatisfy(\.problems.isEmpty) else { return .failed(String(localized: "A document is not complete yet.")) }
        return await exclusively(online: true) {
            if !ready.isEmpty {
                try await dropUnusedPhotos()
                let changes = try await changes()
                let unused = unusedPhotos(changes)
                let photos = changes.filter { $0.path.hasPrefix(inProject("media/")) && !unused.contains($0) }
                let removed = String(localized: "removed")
                let title = ready.map {
                    $0.review.isRemoved
                        ? "\($0.label): \($0.review.title) (\(removed))" : $0.review.title == $0.label ? $0.label : "\($0.label): \($0.review.title)"
                }.joined(separator: ", ")
                try await repository.commit(
                    Set((ready.flatMap(\.files) + photos).map(\.path)).sorted(), message: "\(title.prefix(120))\n\nPublished-with: Mica\n", author: author,
                    mail: mail)
                added.subtract(photos.map { "/" + inContent($0.path) })
            }
            try await send(decisions)
        }
    }

    private func send(_ decisions: Decisions?) async throws {
        let isOwn = try await repository.waiting() > 0
        try await repository.publish(decisions, work) { [weak self] in try await self?.checkTogether($0) }
        guard isOwn else { return }
        keepSent(Sent(commit: try await repository.hostCommit(), date: .now))
        watch()
    }

    private struct Broken: Error { let documents: [String] }

    /// Two changes that are correct each can be wrong together, such as a link to an entry that somebody deleted. Here the files have both.
    private func checkTogether(_ changes: [FileChange]) async throws {
        version += 1
        let now = try String(contentsOf: content.appending(path: ".mica/schema.json"), encoding: .utf8)
        // The others can have brought another model, and that is the one of the website now.
        let reader = now == schema ? reader : Reader(content: content, schema: now, language: language)
        // The website can have moved to another form of the content since. What this app wrote does not fit there.
        if let age = try await reader.knownAge() { throw EngineError(message: age.words) }
        let all = changes.filter { root.isEmpty || $0.path.hasPrefix("\(root)/") }.map {
            ["path": inContent($0.path), "kind": $0.isNew ? "create" : $0.isRemoved ? "delete" : "update"]
        }
        let problems: [String: [Draft.Flaw]] = try await reader.ask("check", [all], at: version)
        // A draft that nobody published can be unfinished. It does not go out.
        let drafts = Set(try await repository.changes(among: nil).compactMap { document(of: $0.path) })
        var found: [String] = []
        for (key, flaws) in problems.sorted(by: { $0.key < $1.key }) where !drafts.contains(key.hasSuffix("/") ? String(key.dropLast()) : key) {
            let name = await name(
                of: inProject(key.hasSuffix("/") ? "\(key)index.json" : key.hasSuffix(".json") || key.hasPrefix("media/") ? key : "\(key)/index.json"))
            found += Set(flaws.map(\.text)).sorted().map { "\(name): \($0)" }
        }
        if !found.isEmpty { throw Broken(documents: found) }
    }

    /// Sends what waits for a network. Drafts stay drafts.
    public func send() async {
        guard waiting > 0, age == nil, !isLocked, !isUpdating else { return }
        begin()
        defer { end() }
        await sendWaiting()
    }

    /// The website can show less than what is on the host, and everything is sent: its build can have failed.
    public var canPublishAgain: Bool {
        sent != nil && sent?.state != .shown && drafts.isEmpty && waiting == 0 && !isOutdated && age == nil
    }

    /// Sends a commit without a change, so that the host builds the website again. It is a normal push, so each host understands it.
    /// When somebody else published in the meantime, the host builds that, and nothing more has to go out.
    public func publishAgain() async {
        guard !isPublishing, canPublishAgain else { return }
        begin()
        defer { end() }
        while isBusy || isUpdating { try? await Task.sleep(for: .milliseconds(100)) }
        // The news that came in the meantime can change the answer.
        guard canPublishAgain else { return }
        let end = await exclusively {
            try await repository.commit([], message: "\(String(localized: "Publish again"))\n\nPublished-with: Mica\n", author: author, mail: mail)
        }
        if end == .published { await sendWaiting() } else { outcome = end }
    }

    private func sendWaiting() async {
        await prepare()
        saveAll()
        if !unsaved.isEmpty {
            // The way to the host brings its news too.
            let answer = await self.outcome(of: { try await askHost(work) })
            note(answer, online: true)
            guard answer == .published else {
                outcome = answer
                return
            }
            if await newsMustWait() { return }
        }
        outcome = await exclusively(online: true) { try await send(nil) }
    }

    /// The network is back. The first try can come too early, so there are a few.
    public func networkReturned() async {
        tries += 1
        if waiting == 0, connection != nil { _ = await update() }
        for pause in [0, 2, 5, 10] {
            guard waiting > 0 else { return }
            try? await Task.sleep(for: .seconds(pause))
            await send()
            if case .waits = outcome { continue }
            if !isLocked, !isUpdating { return }
        }
    }

    /// Something waits, and the app can send it without a person.
    public var canSend: Bool {
        switch outcome {
        case .conflict, .refused, .broken: false
        default: waiting > 0 && !isOutdated && age == nil
        }
    }

    /// Finishes what a person published, before the app stops.
    public func finish() async {
        await settle()
        await readDrafts()
        if waiting > 0 { await networkReturned() }
        // Another try can still run.
        await settle()
    }

    public func saveAll() { for editor in open.allObjects where !editor.isPiece { editor.save() } }

    /// One action on the project at a time. After it, the screens show the files as they are now.
    @discardableResult
    func exclusively(online: Bool = false, _ action: () async throws -> Void) async -> Outcome {
        guard !isBusy else { return .failed(String(localized: "The app is still busy.")) }
        isBusy = true
        defer { isBusy = false }
        let outcome = await outcome(of: action)
        note(outcome, online: online)
        // Git changed the files.
        forgetChanges()
        guard (try? String(contentsOf: content.appending(path: ".mica/schema.json"), encoding: .utf8)) == schema else {
            isOutdated = true
            return outcome
        }
        version += 1
        for editor in editors.values { editor.reload() }
        Task { await readTitles() }
        await readDrafts()
        return outcome
    }

    func outcome(of action: () async throws -> Void) async -> Outcome {
        var outcome = Outcome.published
        do { try await action() } catch let error as SiteError {
            switch error {
            case .conflict(let paths):
                outcome = .conflict(await clashes(paths))
            case .offline(let detail): outcome = .waits(detail)
            case .refused(let detail): outcome = .refused(detail, .other)
            case .signedOut(let detail): outcome = .refused(detail, .signedOut)
            case .readOnly(let detail): outcome = .refused(detail, .readOnly)
            case .rule(let detail): outcome = .refused(detail, .rule)
            case .unknownHost: outcome = .refused(String(localized: "The Git host has an unknown key."), .other)
            case .git(let code, let message): outcome = .failed("\(message) (\(code))")
            }
        } catch let broken as Broken { outcome = .broken(broken.documents) } catch { outcome = .failed(error.localizedDescription) }
        return outcome
    }

    /// The documents of these paths, with what differs between the two versions.
    private func clashes(_ paths: [String]) async -> [Clash] {
        // The order of a list is one file, and each other document is a folder.
        let keys = paths.map { path in document(of: path).flatMap { $0.hasSuffix("/\(Draft.order)") ? nil : $0 } }
        let ids = zip(paths, keys).map { $1.map(inProject) ?? $0 }.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }
        let versions = try? await repository.versions(of: ids)
        seen = versions?.seen
        var found: [Clash] = []
        for id in ids {
            let one = versions?.all[id]
            let path = inContent(id)
            let pieces = path.split(separator: "/", maxSplits: 1).map(String.init)
            let part = parts.first { $0.name == pieces.first }
            let texts = { (side: Versions.Side?) in Dictionary(uniqueKeysWithValues: (side?.texts ?? [:]).map { (self.inContent($0.key), $0.value) }) }
            var review: Review?
            if let part, one != nil {
                let theirs = texts(one?.theirs)
                let mine = texts(one?.mine)
                review =
                    pieces.last == Draft.order
                    ? try? await reader.ask("reviewOrder", [part.name, theirs[path], mine[path] as Any? ?? NSNull()], at: version)
                    : try? await reader.ask("versions", [part.name, part.collection ? pieces.last : nil, theirs, mine], at: version)
            }
            found.append(
                Clash(
                    id: id, title: review?.title ?? (path as NSString).lastPathComponent, label: part?.label ?? String(localized: "Media"),
                    changes: review?.changes ?? [],
                    remover: one.flatMap { !$0.mine.isThere ? .mine : !$0.theirs.isThere ? .theirs : nil }, other: one?.other))
        }
        return found
    }

    func note(_ outcome: Outcome, online: Bool) {
        let isAnswer: Bool
        let text: String
        switch outcome {
        case .published, .conflict, .broken:
            if online { (connection, isSignedOut) = (nil, false) }
            return
        case .waits(let detail), .refused(let detail, _): (isAnswer, text) = (true, detail)
        case .failed(let detail): (isAnswer, text) = (false, detail)
        }
        if online, case .refused(_, .signedOut) = outcome { isSignedOut = true }
        if online, isAnswer { connection = Problem(date: connection?.date ?? .now, text: text) }
        // The same problem again, as on each try without a network, is one line.
        if problems.first?.text == text { problems.removeFirst() }
        problems = Array(([Problem(date: .now, text: text)] + problems).prefix(20))
    }
}
