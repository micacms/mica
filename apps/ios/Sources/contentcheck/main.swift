import CoreGraphics
import Foundation
import ImageIO
import MicaContent
import UniformTypeIdentifiers

// Checks the content part without a screen: `forms <clone>` for any website, `run …` for the whole way to the host.
// Start both with scripts/check.sh and scripts/check-forms.sh.
var failed = 0
@MainActor func expect(_ name: String, _ ok: Bool, _ detail: String = "") {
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
func all(_ nodes: [Node]) -> [Node] { nodes.flatMap { [$0] + all($0.nodes ?? []) + ($0.rows ?? []).flatMap { all($0.nodes) } } }

/// Writes a value again in every document. A save must not change a file whose content is the same.
@MainActor func forms(_ folder: URL) async throws {
    let none = Remote(url: "", hostFingerprints: [], key: DeployKey())
    let site = try Workspace(folder: folder, remote: none, author: "Test")
    var kinds: [String: Int] = [:], documents = 0
    for part in site.parts {
        let list = part.collection ? try site.entries(of: part) : nil
        if let list, !list.unreadable.isEmpty { expect("\(part.name): every entry can be read", false, "\(list.unreadable)") }
        for id in list?.entries.map({ Optional($0.id) }) ?? [nil] {
            let editor = try site.editor(part, id)
            for node in all(editor.form.nodes) { kinds[node.kind, default: 0] += 1 }
            if part.locked != nil { continue }
            documents += 1
            if let text = all(editor.form.nodes).first(where: { ["text", "textarea"].contains($0.kind) && $0.text != nil && !$0.locked }) {
                editor.set(text, text.text! + "x")
                editor.set(text, text.text!)
            } else if let first = editor.form.nodes.first(where: { $0.kind == "number" && $0.number != nil }) { editor.set(first, first.number!) }
            editor.save()
            if editor.hasProblem || editor.problem != nil { expect("\(part.name)/\(id ?? "") can be saved", false, editor.problem ?? "\(all(editor.form.nodes).compactMap(\.issue))") }
        }
    }
    print("      \(site.parts.count) parts, \(documents) documents, fields: \(kinds.sorted { $0.value > $1.value }.map { "\($0.key) \($0.value)" }.joined(separator: ", "))")
    let status = git(["diff", "--stat"], in: folder)
    expect("a save without a change changes no file", status.isEmpty, "\n" + status + "\n" + String(git(["diff"], in: folder).prefix(1500)))
}

/// A photo as a phone makes it: large, turned, and with the place.
func phonePhoto() -> Data {
    let context = CGContext(data: nil, width: 4000, height: 3000, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.displayP3)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    context.setFillColor(CGColor(red: 0.1, green: 0.5, blue: 0.4, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: 4000, height: 3000))
    let out = NSMutableData()
    let target = CGImageDestinationCreateWithData(out, UTType.heic.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(target, context.makeImage()!, [
        kCGImagePropertyOrientation: 6,
        kCGImagePropertyGPSDictionary: [kCGImagePropertyGPSLatitude: 47.37, kCGImagePropertyGPSLongitude: 8.54],
    ] as CFDictionary)
    CGImageDestinationFinalize(target)
    return out as Data
}

@MainActor func run(_ arg: [String]) async throws {
    let key = try DeployKey(rawRepresentation: Data(contentsOf: URL(filePath: arg[0])))
    let url = arg[1], offlineUrl = arg[2], bare = URL(filePath: arg[4]), other = URL(filePath: arg[5]), folder = URL(filePath: arg[6])
    let remote = Remote(url: url, hostFingerprints: [arg[3]], key: key)
    try Workspace.clone(remote, to: folder)
    let site = try Workspace(folder: folder, remote: remote, author: "Test Person")
    func part(_ name: String) -> Part { site.parts.first { $0.name == name }! }
    func onHost(_ path: String) -> String { git(["show", "main:content/\(path)"], in: bare) }
    func price(_ editor: Editor, _ row: Int = 0) -> Node { editor.form.nodes.first { $0.id == "items" }!.rows![0].nodes.first { $0.kind == "repeater" }!.rows![row].number! }
    func somebodyElse(_ path: String, _ old: String, _ new: String) throws {
        git(["pull", "-q", "--rebase"], in: other)
        let file = other.appending(path: "content/\(path)")
        let text = try String(contentsOf: file, encoding: .utf8)
        guard let range = text.range(of: old, options: .regularExpression) else { fatalError("no \(old)") }
        try text.replacingCharacters(in: range, with: new).write(to: file, atomically: true, encoding: .utf8)
        git(["commit", "-qam", "Somebody else"], in: other)
        git(["push", "-q"], in: other)
    }
    let prices = "pricing/men/index.json", firstPrice = #""price": [0-9.]+"#
    expect("the model gives the parts", site.parts.map(\.name) == ["team", "pricing", "home", "settings"], "\(site.parts.map(\.name))")
    expect("a list has titles and the listed fields", try site.entries(of: part("team")).entries.contains { $0.title == "Anna Example" && $0.summary == "Owner" && $0.thumbnail == "/media/anna.jpg" })

    // Change a price
    let list = try site.editor(part("pricing"), "men")
    let row = list.form.nodes.first { $0.id == "items" }!.rows![0].nodes.first { $0.kind == "repeater" }!.rows![2]
    expect("a row has its title, its note and its price", row.title == "Haircut" && row.summary == "Students" && row.number?.number == 32 && row.number?.unit == "CHF", "\(row)")
    list.set(price(list), 45.0)
    list.save()
    await site.readDrafts()
    expect("the draft says what changed", site.drafts.count == 1 && site.drafts[0].review.changes.map { "\($0.label): \($0.before) → \($0.after)" } == ["Hair › Cut, wash, dry › Price: 99 CHF → 45 CHF"], "\(site.drafts)")
    expect("publish", await site.publish() == .published)
    expect("the commit changes one line", git(["diff", "--numstat", "main~1", "main"], in: bare) == "1\t1\tcontent/\(prices)", git(["diff", "--numstat", "main~1", "main"], in: bare))
    print("      " + git(["log", "-1", "--format=%an | %s | %b", "main"], in: bare).replacingOccurrences(of: "\n", with: " "))
    expect("no draft is left", site.drafts.isEmpty && site.waiting == 0)

    // Status
    let status = await site.status()
    expect("the status has the publication, its author and the last contact", status?.published.first?.title == "Prices: Men" && status?.published.first?.author == "Test Person" && status?.unsent.isEmpty == true && status?.branch == "main" && abs(status?.lastSync?.timeIntervalSinceNow ?? -99) < 60, "\(String(describing: status))")
    expect("the status counts the content", status?.entries == 3 && status?.media == 2 && (status?.mediaBytes ?? 0) > 1000 && (status?.bytes ?? 0) > (status?.mediaBytes ?? 0) && status?.core.isEmpty == false, "\(String(describing: status))")
    expect("a contact that worked leaves no problem", site.connection == nil && site.problems.isEmpty)

    // Values that are not correct
    let settings = try site.editor(part("settings"), nil)
    let web = all(settings.form.nodes).first { $0.id == "contact.mapsUrl" }!
    settings.set(web, "not an address")
    settings.save()
    await site.readDrafts()
    expect("a wrong web address is not saved, and the field says why", settings.hasProblem && site.drafts.isEmpty && all(settings.form.nodes).first { $0.id == web.id }!.issue != nil)
    settings.set(web, web.text)
    settings.save()
    list.set(price(list), nil)
    list.save()
    await site.readDrafts()
    if case .failed = await site.publish() { expect("an empty price is a draft, but is not published", site.drafts.first?.review.problems.count == 1, "\(site.drafts)") } else { expect("an empty price is not published", false) }
    await site.discard(site.drafts[0])
    let restored = try site.editor(part("pricing"), "men")
    expect("discard brings the published price back", site.drafts.isEmpty && price(restored).number == 45)

    expect("the ID of a saved entry is locked", restored.form.nodes.first { $0.kind == "id" }!.locked)

    // Photos
    let person = try site.editor(part("team"), "anna")
    func photo() -> Node { person.form.nodes.first { $0.kind == "media" }! }
    await person.setPhoto(photo(), 0, phonePhoto())
    await person.setPhoto(photo(), 0, phonePhoto())
    person.save()
    expect("publish a photo", await site.publish() == .published)
    let path = photo().files![0].path!
    expect("the photo is new, and the description stays", path != "/media/anna.jpg" && photo().files![0].alt == "Anna, owner", path)
    expect("only the last photo is on the host", git(["diff", "--name-status", "main~1", "main"], in: bare).split(separator: "\n").count == 2, git(["diff", "--name-status", "main~1", "main"], in: bare))
    let source = CGImageSourceCreateWithURL(folder.appending(path: "content\(path)") as CFURL, nil)!
    let facts = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as! [CFString: Any]
    expect("the photo is a JPEG, upright, smaller, without the place", CGImageSourceGetType(source)! as String == "public.jpeg" && facts[kCGImagePropertyPixelWidth] as? Int == 1800 && facts[kCGImagePropertyPixelHeight] as? Int == 2400 && facts[kCGImagePropertyGPSDictionary] == nil, "\(facts)")

    // Rows and new entries
    let again = try site.editor(part("pricing"), "men")
    func services() -> Node { again.form.nodes.first { $0.id == "items" }!.rows![0].nodes.first { $0.kind == "repeater" }! }
    again.addRow(services())
    again.set(services().rows![4].nodes[0], "Shave")
    again.set(services().rows![4].number!, 20.5)
    again.moveRow(services(), from: 4, to: 0)
    expect("a new row moves to the top", services().rows![0].title == "Shave" && services().rows![0].number?.number == 20.5 && services().rows!.count == 5)
    again.removeRow(services(), 1)
    let new = try site.editor(part("team"), "")
    new.set(new.form.nodes.first { $0.id == "name" }!, "Zoë Müller")
    expect("the ID follows the name", new.form.nodes.first { $0.kind == "id" }!.text == "zoe-mueller", new.form.nodes.first { $0.kind == "id" }!.text ?? "-")
    new.set(new.form.nodes.first { $0.id == "role" }!, "Barber")
    await new.setPhoto(new.form.nodes.first { $0.kind == "media" }!, 0, phonePhoto())
    new.save()
    if case .failed = await site.publish() { expect("a photo needs a description", true) } else { expect("a photo needs a description", false) }
    new.setAlt(new.form.nodes.first { $0.kind == "media" }!, 0, "Zoë")
    expect("publish both", await site.publish() == .published, "\(site.drafts)")
    expect("the new entry is on the host", onHost("team/\(new.id ?? "-")/index.json").contains("Zoë Müller"))

    // No network
    git(["remote", "set-url", "origin", offlineUrl], in: folder)
    let late = try Workspace(folder: folder, remote: Remote(url: offlineUrl, hostFingerprints: [arg[3]], key: key), author: "Test Person")
    let offline = try late.editor(part("pricing"), "men")
    offline.set(price(offline), 46.0)
    if case .waits = await late.publish() { expect("without a network the change waits", late.waiting == 1 && late.drafts.isEmpty) } else { expect("without a network the change waits", false) }
    await late.send()
    if case .waits = late.outcome { expect("it still waits after a try that is too early", late.waiting == 1) } else { expect("it still waits after a try that is too early", false) }
    let offlineStatus = await late.status()
    expect("the status says why it waits, and what waits", late.connection != nil && late.problems.count == 1 && offlineStatus?.unsent.count == 1, "\(late.problems)")
    git(["remote", "set-url", "origin", url], in: folder)
    let back = try Workspace(folder: folder, remote: remote, author: "Test Person")
    await back.readDrafts()
    await back.networkReturned()
    expect("the network is back: the app sends it by itself, and says so", back.outcome == .published && back.waiting == 0 && onHost(prices).contains(#""price": 46"#), "\(String(describing: back.outcome))")
    let next = try back.editor(part("home"), nil)
    next.set(all(next.form.nodes).first { $0.id == "hero.tagline" }!, "A newer change")
    next.save()
    expect("a newer change takes the old message away", back.outcome == nil)
    await back.readDrafts()
    if let draft = back.drafts.first { await back.discard(draft) }

    // Somebody else changed the same price
    for (winner, mine, theirs, result) in [(Winner.mine, 51.0, 61, "51"), (.theirs, 52.0, 62, "62")] {
        let one = try Workspace(folder: folder, remote: remote, author: "Test Person")
        let editor = try one.editor(part("pricing"), "men")
        try somebodyElse(prices, firstPrice, #""price": \#(theirs)"#)
        try somebodyElse("home/index.json", #""tagline": "[^"]*""#, #""tagline": "Else \#(theirs)""#)
        editor.set(price(editor), mine)
        let answer = await one.publish()
        expect("the same price asks whose version wins", answer == .conflict(["Prices: Men"]), "\(answer)")
        expect("nothing is lost before the answer", onHost(prices).contains(#""price": \#(theirs)"#) && price(editor).number == mine && one.waiting > 0)
        let end = await one.publish(winner: winner)
        expect("\(winner) wins", end == .published && onHost(prices).contains(#""price": \#(result)"#) && price(editor).number == Double(result), "\(end)")
        expect("the other change is there too", onHost("home/index.json").contains("Else \(theirs)") && one.waiting == 0 && one.drafts.isEmpty)
    }

    // Get what others published, with a draft of another document and of the same one
    let last = try Workspace(folder: folder, remote: remote, author: "Test Person")
    let open = try last.editor(part("home"), nil)
    try somebodyElse("home/index.json", #""tagline": "[^"]*""#, #""tagline": "Fresh""#)
    expect("update", await last.update() == .published)
    expect("an open form shows the new text", all(open.form.nodes).first { $0.id == "hero.tagline" }?.text == "Fresh")
    try somebodyElse("home/index.json", #""tagline": "[^"]*""#, #""tagline": "Newer""#)
    open.set(all(open.form.nodes).first { $0.id == "hero.tagline" }!, "My draft")
    expect("update keeps a draft", await last.update() == .published && all(open.form.nodes).first { $0.id == "hero.tagline" }?.text == "My draft" && last.drafts.count == 1)
    expect("git finds no damage", git(["fsck", "--no-dangling"], in: folder).range(of: "error|missing|broken", options: .regularExpression) == nil)
}

let arg = CommandLine.arguments
if arg[1] == "forms" { try await forms(URL(filePath: arg[2])) } else { try await run(Array(arg.dropFirst(2))) }
print(failed == 0 ? "All checks passed." : "\(failed) checks failed.")
exit(failed == 0 ? 0 : 1)
