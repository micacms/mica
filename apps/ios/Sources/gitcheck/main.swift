import Foundation
import MicaGit

// Checks the Git part against a test server. Start it with scripts/check.sh.
let arg = CommandLine.arguments
if arg[1] == "key" {
    let key = DeployKey()
    try key.rawRepresentation.write(to: URL(filePath: arg[2]))
    print(key.publicLine)
    exit(0)
}
let key = try DeployKey(rawRepresentation: Data(contentsOf: URL(filePath: arg[2])))
let url = arg[3], offlineUrl = arg[4], print256 = arg[5], bare = arg[6], other = URL(filePath: arg[7])
let folder = URL(filePath: arg[8])
let price = "content/pricing/men/index.json", home = "content/home/index.json", photo = "content/media/anna.jpg"
let me = (name: "Test Phone", email: "phone@example.invalid")
let remote = Remote(url: url, hostFingerprints: [print256], key: key)
var failed = 0

func expect(_ name: String, _ ok: Bool, _ detail: String = "") {
    print(ok ? "ok    \(name)" : "FAIL  \(name) \(detail)")
    if !ok { failed += 1 }
}
@discardableResult func git(_ arguments: [String], in dir: URL) -> String {
    let process = Process(), pipe = Pipe()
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

// A wrong host key and a wrong deploy key
do {
    _ = try Site.clone(Remote(url: url, hostFingerprints: ["wrong"], key: key), to: folder.appendingPathExtension("a"))
    expect("a host with another key is refused", false)
} catch { expect("a host with another key is refused", error as? SiteError == .unknownHost, "\(error)") }
do {
    _ = try Site.clone(Remote(url: url, hostFingerprints: [print256], key: DeployKey()), to: folder.appendingPathExtension("b"))
    expect("an unknown deploy key is refused", false)
} catch { expect("an unknown deploy key is refused", true); print("      \(error)") }

// Clone
let start = Date()
var site = try Site.clone(remote, to: folder)
expect("clone", FileManager.default.fileExists(atPath: folder.appending(path: price).path))
expect("the clone has only the newest state", site.isShallow)
print("      \(String(format: "%.2f", Date().timeIntervalSince(start))) s")

// Change a price
try replaceFirst(price, folder, anyPrice, #""price": 41"#)
try site.commit([price], message: "Change a price", author: me)
expect("one commit waits", try site.waiting() == 1)
try await site.publish()
expect("the price is on the host", onHost(price) == (try read(price)).trimmingCharacters(in: .whitespacesAndNewlines))
expect("the commit changes one line", git(["diff", "--numstat", "main~1", "main"], in: URL(filePath: bare)).hasPrefix("1\t1\t"),
       git(["diff", "--numstat", "main~1", "main"], in: URL(filePath: bare)))

// Replace a photo
let newPhoto = try Data(contentsOf: folder.appending(path: "content/media/shop.jpg"))
try newPhoto.write(to: folder.appending(path: photo))
try site.commit([photo], message: "Replace a photo", author: me)
try await site.publish()
expect("the photo is on the host", git(["rev-parse", "main:\(photo)"], in: URL(filePath: bare)) == git(["rev-parse", "main:content/media/shop.jpg"], in: URL(filePath: bare)))

// No network: the commit stays, also after the app starts again
let offline = Remote(url: offlineUrl, hostFingerprints: [print256], key: key)
git(["remote", "set-url", "origin", offlineUrl], in: folder)
site = try Site.open(folder, remote: offline)
try replaceFirst(price, folder, anyPrice, #""price": 42"#)
try site.commit([price], message: "Change a price without a network", author: me)
do { try await site.publish(); expect("publish without a network fails", false) } catch {
    expect("publish without a network fails", true); print("      \(error)")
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

// Somebody else changed the same price
try replaceFirst(price, folder, anyPrice, #""price": 43"#)
try site.commit([price], message: "Change the same price", author: me)
try somebodyElse(price, anyPrice, #""price": 99"#)
do { try await site.publish(); expect("the same price gives a conflict", false) } catch {
    expect("the same price gives a conflict", error as? SiteError == .conflict([price]), "\(error)")
}
expect("the host keeps the other price", onHost(price).contains(#""price": 99"#))
expect("the phone keeps its price", try read(price).contains(#""price": 43"#) && site.waiting() == 1)

// A rule of the project refuses the push
let hook = URL(filePath: bare).appending(path: "hooks/pre-receive")
try "#!/bin/sh\necho Only pull requests >&2\nexit 1\n".write(to: hook, atomically: true, encoding: .utf8)
try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: hook.path)
do { try await site.publish(winner: .mine); expect("a rule of the project refuses the change", false) } catch {
    if case SiteError.rule = error { expect("a rule of the project refuses the change", try site.waiting() == 1) } else { expect("a rule of the project refuses the change", false, "\(error)") }
}
try FileManager.default.removeItem(at: hook)

expect("git finds no damage on the phone", git(["fsck", "--no-dangling"], in: folder).range(of: "error|missing|broken", options: .regularExpression) == nil, git(["fsck"], in: folder))
expect("git finds no damage on the host", git(["fsck", "--no-dangling"], in: URL(filePath: bare)).range(of: "error|missing|broken", options: .regularExpression) == nil)
print(failed == 0 ? "All checks passed." : "\(failed) checks failed.")
exit(failed == 0 ? 0 : 1)
