import Foundation
import MicaGit

// Checks the Git part against a test server, over SSH or over HTTP. Start it with scripts/check.sh or scripts/check-web.sh.
let arg = CommandLine.arguments
if arg[1] == "key" {
    let key = DeployKey()
    try key.rawRepresentation.write(to: URL(filePath: arg[2]))
    print(key.publicLine)
    exit(0)
}
let url = arg[3]
let isWeb = url.hasPrefix("http")
let key = isWeb ? DeployKey() : try DeployKey(rawRepresentation: Data(contentsOf: URL(filePath: arg[2])))
let offlineUrl = arg[4]
let print256 = arg[5]
let bare = arg[6]
let other = URL(filePath: arg[7])
let folder = URL(filePath: arg[8])
let price = "content/pricing/men/index.json"
let home = "content/home/index.json"
let photo = "content/media/anna.jpg"
let me = (name: "Test Phone", email: "phone@example.invalid")
func way(_ url: String) -> Remote { isWeb ? Remote(url: url, token: arg[2]) : Remote(url: url, hostFingerprints: [print256], key: key) }
let remote = way(url)
var failed = 0

func expect(_ name: String, _ ok: Bool, _ detail: String = "") {
    print(ok ? "ok    \(name)" : "FAIL  \(name) \(detail)")
    if !ok { failed += 1 }
}
@discardableResult func git(_ arguments: [String], in dir: URL) -> String {
    let process = Process()
    let pipe = Pipe()
    process.executableURL = URL(filePath: "/usr/bin/git")
    process.arguments = ["-C", dir.path] + arguments
    process.standardOutput = pipe
    process.standardError = pipe
    try! process.run()
    let out = pipe.fileHandleForReading.readDataToEndOfFile()
    process.waitUntilExit()
    return String(decoding: out, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
}
func onHost(_ path: String) -> String { git(["show", "main:\(path)"], in: URL(filePath: bare)) }
func read(_ path: String, _ dir: URL = folder) throws -> String { try String(contentsOf: dir.appending(path: path), encoding: .utf8) }
func replaceFirst(_ path: String, _ dir: URL = folder, _ pattern: String, _ text: String) throws {
    var all = try read(path, dir)
    guard let range = all.range(of: pattern, options: .regularExpression) else { fatalError("no \(pattern) in \(path)") }
    all.replaceSubrange(range, with: text)
    try all.write(to: dir.appending(path: path), atomically: true, encoding: .utf8)
}
func somebodyElse(_ path: String, _ pattern: String, _ text: String) throws {
    git(["pull", "-q", "--rebase"], in: other)
    try replaceFirst(path, other, pattern, text)
    git(["commit", "-qam", "Somebody else"], in: other)
    git(["push", "-q"], in: other)
}
let anyPrice = #""price": *"?[0-9.]+"?"#

if isWeb {
    // An access that somebody took back
    do {
        _ = try Site.clone(Remote(url: url, token: "old"), to: folder.appendingPathExtension("a"))
        expect("an old access is refused", false)
    } catch { if case SiteError.signedOut = error { expect("an old access is refused", true) } else { expect("an old access is refused", false, "\(error)") } }
    do {
        _ = try Site.clone(Remote(url: url.replacingOccurrences(of: "site", with: "nothing"), token: arg[2]), to: folder.appendingPathExtension("b"))
        expect("a project that is not there is refused", false)
    } catch { expect("a project that is not there is refused", (error as? SiteError)?.detail.contains("not found") == true, "\(error)") }
} else {
    // A wrong host key and a wrong deploy key
    do {
        _ = try Site.clone(Remote(url: url, hostFingerprints: ["wrong"], key: key), to: folder.appendingPathExtension("a"))
        expect("a host with another key is refused", false)
    } catch { expect("a host with another key is refused", error as? SiteError == .unknownHost, "\(error)") }
    do {
        _ = try Site.clone(Remote(url: url, hostFingerprints: [print256], key: DeployKey()), to: folder.appendingPathExtension("b"))
        expect("an unknown deploy key is refused", false)
    } catch {
        expect("an unknown deploy key is refused", true)
        print("      \(error)")
    }
}

// Clone
do {
    _ = try Site.clone(remote, to: folder.appendingPathExtension("c")) { _ in false }
    expect("a person can end a clone", false)
} catch {
    expect(
        "a person can end a clone, and nothing stays",
        error is CancellationError && !FileManager.default.fileExists(atPath: folder.appendingPathExtension("c").path), "\(error)")
}
let start = Date()
var steps: [Step] = []
var site = try Site.clone(remote, to: folder) {
    steps.append($0)
    return true
}
expect(
    "a clone tells how far it is",
    steps.contains { if case .receiving(1, let bytes) = $0 { bytes > 0 } else { false } } && steps.last == .writing(1), "\(steps.suffix(3))")
expect("clone", FileManager.default.fileExists(atPath: folder.appending(path: price).path))
expect("the clone has only the newest state", site.isShallow)
expect("so it does not know when the content changed", try site.lastChange(in: "content") == nil)
print("      \(String(format: "%.2f", Date().timeIntervalSince(start))) s")

// The templates of the website, at a ref that is no branch
expect("nobody knows about templates before the first question", site.offersBundle)
expect("a host without templates is no error", try !site.fetchBundle() && site.bundleCommit() == nil && !site.offersBundle)
for folder in ["content", "content/pricing"] {
    let made = git(["-c", "user.name=CI", "-c", "user.email=ci@example.invalid", "commit-tree", "main:\(folder)", "-m", "Preview"], in: URL(filePath: bare))
    git(["update-ref", "refs/mica/previews/main", made], in: URL(filePath: bare))
    let known = site.bundleCommit()
    try site.fetch()
    expect("the usual question says that there are templates, and does not get them", site.offersBundle && site.bundleCommit() == known)
    let same = site
    let ended = await Task { () -> Error? in
        withUnsafeCurrentTask { $0?.cancel() }
        do { _ = try same.fetchBundle() } catch { return error }
        return nil
    }.value
    expect("who closes the preview ends the download", ended is CancellationError && site.bundleCommit() == known, "\(String(describing: ended))")
    expect("the templates come with a question of their own: \(folder)", try site.fetchBundle() && site.bundleCommit() == made, made)
    let file = folder == "content" ? "pricing/men/index.json" : "men/index.json"
    expect("and their files are there", site.bundleFile(file, of: made) == (try Data(contentsOf: site.folder.appending(path: price))))
}
expect("the website does not change with them", try site.waiting() == 0 && git(["status", "--porcelain"], in: folder).isEmpty && site.isShallow)

// Change a price
try replaceFirst(price, folder, anyPrice, #""price": 41"#)
try site.commit([price], message: "Change a price", author: me)
expect("one commit waits", try site.waiting() == 1)
let (heard, ear) = AsyncStream.makeStream(of: Step.self)
try await site.publish(report: { ear.yield($0) })
ear.finish()
let way = await heard.reduce(into: [Step]()) { $0.append($1) }
expect(
    "a publish tells how far it is",
    way.first == .checking && way.last == .answering
        && way.contains { if case .sending(let bytes, let all) = $0 { bytes > 0 && bytes <= all } else { false } }, "\(way)")
expect("the price is on the host", onHost(price) == (try read(price)).trimmingCharacters(in: .whitespacesAndNewlines))
expect(
    "the commit changes one line", git(["diff", "--numstat", "main~1", "main"], in: URL(filePath: bare)).hasPrefix("1\t1\t"),
    git(["diff", "--numstat", "main~1", "main"], in: URL(filePath: bare)))

// Replace a photo
let newPhoto = try Data(contentsOf: folder.appending(path: "content/media/shop.jpg"))
try newPhoto.write(to: folder.appending(path: photo))
try site.commit([photo], message: "Replace a photo", author: me)
try await site.publish()
expect(
    "the photo is on the host",
    git(["rev-parse", "main:\(photo)"], in: URL(filePath: bare)) == git(["rev-parse", "main:content/media/shop.jpg"], in: URL(filePath: bare)))

// No network: the commit stays, also after the app starts again
let offline = way(offlineUrl)
git(["remote", "set-url", "origin", offlineUrl], in: folder)
site = try Site.open(folder, remote: offline)
try replaceFirst(price, folder, anyPrice, #""price": 42"#)
try site.commit([price], message: "Change a price without a network", author: me)
do {
    try await site.publish()
    expect("publish without a network fails", false)
} catch {
    expect("publish without a network fails", true)
    print("      \(error)")
}
expect("the change waits", try site.waiting() == 1)
git(["remote", "set-url", "origin", url], in: folder)
site = try Site.open(folder, remote: remote)

// Somebody else changed another file
try somebodyElse(home, #""title": *"[^"]*"#, #""title": "Changed by somebody else"#)
try await site.publish()
expect("both changes are on the host", onHost(home).contains("Changed by somebody else") && onHost(price).contains(#""price": 42"#))
expect("the phone has the other change", try read(home).contains("Changed by somebody else"))
expect("nothing waits", try site.waiting() == 0)

// The last change of the content, for the list of the websites
let newest = try site.lastChange(in: "content")
expect("the phone knows the last change", newest?.author == me.name && abs(newest?.date.timeIntervalSinceNow ?? -99) < 60, "\(String(describing: newest))")
git(["pull", "-q", "--rebase"], in: other)
try "code".write(to: other.appending(path: "code.txt"), atomically: true, encoding: .utf8)
git(["add", "-A"], in: other)
git(["commit", "-qm", "Code"], in: other)
git(["push", "-q"], in: other)
try site.fetch()
expect("a change of the code does not count", try site.hasNews() && site.lastChange(in: "content") == newest)
try somebodyElse("content/.mica/schema.json", "\n$", "\n\n")
try site.fetch()
expect("a change of the model does not count", try site.lastChange(in: "content") == newest)
try site.catchUp()

// Somebody else changed the same price
try replaceFirst(price, folder, anyPrice, #""price": 43"#)
try site.commit([price], message: "Change the same price", author: me)
try somebodyElse(price, anyPrice, #""price": 99"#)
do {
    try await site.publish()
    expect("the same price gives a conflict", false)
} catch {
    expect("the same price gives a conflict", error as? SiteError == .conflict([price]), "\(error)")
}
let both = try site.versions(of: [price])
expect(
    "both versions of it are there, with who published the other one",
    both.all[price]?.mine.texts[price]?.contains(#""price": 43"#) == true && both.all[price]?.theirs.texts[price]?.contains(#""price": 99"#) == true
        && both.all[price]?.other?.author == "Somebody Else", "\(both)")
do {
    try await site.publish(Decisions(seen: "another state", winners: [price: .mine]))
    expect("an answer for another state of the host does not count", false)
} catch {
    expect("an answer for another state of the host does not count", error as? SiteError == .conflict([price]), "\(error)")
}
expect("the host keeps the other price", onHost(price).contains(#""price": 99"#))
expect("the phone keeps its price", try read(price).contains(#""price": 43"#) && site.waiting() == 1)

// A rule of the project refuses the push
let hook = URL(filePath: bare).appending(path: "hooks/pre-receive")
try "#!/bin/sh\necho Only pull requests >&2\nexit 1\n".write(to: hook, atomically: true, encoding: .utf8)
try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: hook.path)
do {
    try await site.publish(Decisions(seen: site.versions(of: [price]).seen, winners: [price: .mine]))
    expect("a rule of the project refuses the change", false)
} catch {
    if case SiteError.rule = error {
        expect("a rule of the project refuses the change", try site.waiting() == 1)
    } else {
        expect("a rule of the project refuses the change", false, "\(error)")
    }
}
let refused = try String(contentsOf: folder.appending(path: price), encoding: .utf8)
try site.takeBack()
expect(
    "the refused change can be a draft again",
    try site.waiting() == 0 && site.changes().map(\.path) == [price] && String(contentsOf: folder.appending(path: price), encoding: .utf8) == refused)
try site.commit([price], message: "Again", author: me)
try FileManager.default.removeItem(at: hook)
try await site.publish(Decisions(seen: site.versions(of: [price]).seen, winners: [price: .mine]))

// Somebody takes the last commit back, or changes it, while a change waits here
let mine = git(["rev-parse", "main"], in: URL(filePath: bare))
git(["update-ref", "refs/heads/main", "main~1"], in: URL(filePath: bare))
try site.fetch()
expect("a commit that somebody took back does not wait", try site.waiting() == 0 && site.hasNews())
try site.catchUp()
expect(
    "and leaves the phone",
    try !site.hasNews() && site.position().commit == git(["rev-parse", "main"], in: URL(filePath: bare)) && !read(price).contains(#""price": 43"#))
try replaceFirst(price, folder, anyPrice, #""price": 51"#)
try site.commit([price], message: "Waits", author: me)
let tree = git(["rev-parse", "main^{tree}"], in: URL(filePath: bare))
let amended = git(["-c", "user.name=x", "-c", "user.email=x@example.invalid", "commit-tree", "-m", "Another history", tree], in: URL(filePath: bare))
git(["update-ref", "refs/heads/main", amended], in: URL(filePath: bare))
try await site.publish()
expect(
    "a change goes on top of another history, alone",
    onHost(price).contains(#""price": 51"#) && git(["rev-list", "--count", "main"], in: URL(filePath: bare)) == "2" && mine != amended,
    git(["log", "--oneline", "main"], in: URL(filePath: bare)))

// The next checks start with this price
try replaceFirst(price, folder, anyPrice, #""price": 99"#)
try site.commit([price], message: "As before", author: me)
try await site.publish()

// A key that can only read, and a host that is silent
let switches = URL(filePath: bare).deletingLastPathComponent()
try Site.checkWriting(remote)
expect("the key can write", true)
try Data().write(to: switches.appending(path: "readonly"))
do {
    try Site.checkWriting(remote)
    expect("a key that can only read shows at once", false)
} catch {
    if case SiteError.readOnly = error {
        expect("a key that can only read shows at once", true)
    } else {
        expect("a key that can only read shows at once", false, "\(error)")
    }
}
try FileManager.default.removeItem(at: switches.appending(path: "readonly"))
try Data().write(to: switches.appending(path: "silent"))
Site.patience = (2, 2)
let asked = Date.now
do {
    _ = try Site.open(folder, remote: remote)
    try Site.checkWriting(remote)
    expect("a silent host is no network", false)
} catch {
    if case SiteError.offline = error {
        expect("a silent host is no network", -asked.timeIntervalSinceNow < 12, "\(-asked.timeIntervalSinceNow)")
    } else {
        expect("a silent host is no network", false, "\(error)")
    }
    print("      \(error), after \(Int(-asked.timeIntervalSinceNow)) s")
}
try FileManager.default.removeItem(at: switches.appending(path: "silent"))
Site.patience = (15, 60)
_ = try Site.open(folder, remote: remote)

/// The ways to a host over SSH.
func doors() throws {
    // `localhost` has two addresses, as gitlab.com, and the server listens only at one of them. The other address must not end the connection.
    do {
        let twice = Remote(url: url.replacingOccurrences(of: "127.0.0.1", with: "localhost"), hostFingerprints: [print256], key: key)
        for _ in 0..<5 { try Site.checkWriting(twice) }
        expect("a host with two addresses, of which one does not answer", true)
    } catch { expect("a host with two addresses, of which one does not answer", false, "\(error)") }

    // A network that closes the port of SSH: the same host has another door
    func throughOtherDoor(_ closed: String) -> (error: Error?, seconds: Double) {
        let start = Date.now
        do { try Site.checkWriting(Remote(url: closed, hostFingerprints: [print256], key: key)) } catch { return (error, -start.timeIntervalSinceNow) }
        return (nil, -start.timeIntervalSinceNow)
    }
    Door.others = ["127.0.0.1": Door(host: "127.0.0.1", port: URL(string: url)!.port!)]
    let refusing = throughOtherDoor(offlineUrl)
    expect("a closed port: the app takes the other door at once", refusing.error == nil && refusing.seconds < 3, "\(refusing)")
    Door.others = ["localhost": Door(host: "127.0.0.1", port: URL(string: url)!.port!)]
    // It takes connections and says nothing, as some networks do.
    let mute = socket(AF_INET, SOCK_STREAM, 0)
    var place = sockaddr_in(
        sin_len: UInt8(MemoryLayout<sockaddr_in>.size), sin_family: sa_family_t(AF_INET), sin_port: 0, sin_addr: in_addr(s_addr: inet_addr("127.0.0.1")),
        sin_zero: (0, 0, 0, 0, 0, 0, 0, 0))
    var length = socklen_t(MemoryLayout<sockaddr_in>.size)
    withUnsafeMutablePointer(to: &place) {
        $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            _ = bind(mute, $0, length)
            listen(mute, 5)
            getsockname(mute, $0, &length)
        }
    }
    let muteUrl = url.replacingOccurrences(of: "127.0.0.1:\(URL(string: url)!.port!)", with: "localhost:\(UInt16(bigEndian: place.sin_port))")
    let silent = throughOtherDoor(muteUrl)
    expect("a port that says nothing: the app takes the other door soon", silent.error == nil && silent.seconds < 7, "\(silent)")
    let known = throughOtherDoor(muteUrl)
    expect("and the next time it goes there first", known.error == nil && known.seconds < 2, "\(known)")
    close(mute)
    let wrong = Remote(url: muteUrl, hostFingerprints: ["wrong"], key: key)
    do {
        try Site.checkWriting(wrong)
        expect("the other door needs the key of the host too", false)
    } catch { expect("the other door needs the key of the host too", error as? SiteError == .unknownHost, "\(error)") }
    Door.others = [:]
}
if !isWeb { try doors() }

expect(
    "git finds no damage on the phone", git(["fsck", "--no-dangling"], in: folder).range(of: "error|missing|broken", options: .regularExpression) == nil,
    git(["fsck"], in: folder))
expect(
    "git finds no damage on the host",
    git(["fsck", "--no-dangling"], in: URL(filePath: bare)).range(of: "error|missing|broken", options: .regularExpression) == nil)
print(failed == 0 ? "All checks passed." : "\(failed) checks failed.")
exit(failed == 0 ? 0 : 1)
