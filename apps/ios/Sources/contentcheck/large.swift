import Foundation
import MicaContent
import MicaGit

/// The images in Git LFS, against the server of scripts/check-lfs.sh. `start` is a clone with the real git-lfs.
@MainActor func large(_ arg: [String]) async throws {
    let key = try DeployKey(rawRepresentation: Data(contentsOf: URL(filePath: arg[0])))
    let bare = URL(filePath: arg[3])
    let start = URL(filePath: arg[4])
    let server = URL(filePath: arg[5])
    let folder = URL(filePath: arg[6])
    let remote = Remote(url: arg[1], hostFingerprints: [arg[2]], key: key)
    func mode(_ name: String?) throws {
        let file = server.appending(path: "mode")
        if let name { try name.write(to: file, atomically: true, encoding: .utf8) } else { try? FileManager.default.removeItem(at: file) }
    }
    func raw(_ path: String) -> URL { folder.appending(path: "content\(path)") }
    func here(_ url: URL) -> Bool { FileManager.default.fileExists(atPath: url.path) }
    func head() -> String { git(["rev-parse", "main"], in: bare) }

    try Workspace.clone(remote, to: folder)
    let site = try Workspace(folder: folder, remote: remote, author: "Test Person")
    let team = site.parts.first { $0.name == "team" }!
    let anna = "/media/anna.jpg"
    let original = try Data(contentsOf: start.appending(path: "content/media/anna.jpg"))

    // The preview with mobile data
    site.ownPreview = URL(filePath: #filePath).deletingLastPathComponent().appending(path: "../../Demo/preview").standardizedFileURL
    let source = try site.preview()!
    let largePhoto = source.bundle.manifest.root + anna
    (PhotoBudget.most, site.photoBudget.isOn) = (original.count - 1, true)
    let isHeld = await !source.load(largePhoto)
    expect("with mobile data, a large photo waits, and its size is known", isHeld && site.photoBudget.waiting.values.first == original.count)
    PhotoBudget.most = original.count
    site.photoBudget.restart()
    try mode("wrong")
    _ = await source.load(largePhoto)
    expect("a small one does not wait", site.photoBudget.waiting.isEmpty)
    (PhotoBudget.most, _) = (0, site.photoBudget.restart())
    _ = await source.load(largePhoto)
    site.photoBudget.lift()
    let isAllowed = await source.load(largePhoto)
    expect("a person can get the others too: only the host stops this one", !isAllowed && site.photoBudget.waiting.isEmpty)
    site.photoBudget.isOn = false
    try mode(nil)

    // Download
    expect("the clone brings the pointer and not the image", Pointer(at: raw(anna))?.size == original.count && !here(site.file(anna)))
    let status = await site.status()
    expect("the status counts the size of the images, and not of the pointers", (status?.mediaBytes ?? 0) > original.count, "\(status?.mediaBytes ?? 0)")
    try mode("wrong")
    await site.load(anna)
    expect("an image with other bytes does not stay", !here(site.file(anna)) && site.arrived == 0 && !site.problems.isEmpty, "\(site.problems)")
    try mode("expired")
    async let one: Void = site.load(anna)
    async let two: Void = site.load(anna)
    _ = await (one, two)
    expect("the image arrives, also after the access ended", (try? Data(contentsOf: site.file(anna))) == original, "\(site.problems)")
    let shown = await site.preview(anna)
    expect(
        "a look at a file has its bytes and its name, not the pointer",
        shown?.lastPathComponent == "anna.jpg" && shown.flatMap { try? Data(contentsOf: $0) } == original && site.size(anna) == original.count)
    expect("Git sees no change", git(["status", "--short"], in: folder).isEmpty, git(["status", "--short"], in: folder))

    // Upload
    let person = try site.editor(team, "anna")
    func photo() -> Node { person.form.nodes.first { $0.kind == "media" }! }
    await person.setPhoto(photo(), 0, phonePhoto())
    person.setAlt(photo(), 0, "Anna")
    person.save()
    let first = photo().files![0].path!
    let firstBytes = try Data(contentsOf: site.file(first))
    expect(
        "a new photo is a pointer in the project, and the app shows the photo", Pointer(at: raw(first)) == Pointer(of: firstBytes) && firstBytes.count > 10_000,
        "\(firstBytes.count)")
    await person.setPhoto(photo(), 0, phonePhoto())
    expect("the library has the same photo once", photo().files![0].path == first)
    let before = head()
    try mode("drop")
    let dropped = await site.publish()
    if case .waits = dropped {
        expect("a lost connection during the upload: the change waits, and nothing is on the host", head() == before && site.waiting == 1)
    } else {
        expect("a lost connection during the upload: the change waits", false, "\(dropped)")
    }

    // A second photo before the first one is on the host
    await person.setPhoto(photo(), 0, phonePhoto(0.8))
    person.setAlt(photo(), 0, "Anna")
    person.save()
    let second = photo().files![0].path!
    let secondBytes = try Data(contentsOf: site.file(second))
    try mode("full")
    // The screens show this while it runs.
    let watched = Task {
        while site.work == nil { await Task.yield() }
        return site.work!
    }
    let full = await site.publish()
    let work = await watched.value
    if case .sending(let bytes, let all) = work.step {
        expect("the app knows how much of the photos is out", bytes > 0 && bytes <= all && all >= secondBytes.count && work.part < 0.93, "\(bytes) \(all)")
    } else {
        expect("the app knows how much of the photos is out", false, "\(work.step)")
    }
    expect("and shows nothing after the end", site.work == nil)
    if case .refused(let text, _) = full {
        expect("a host without space says so, and nothing is on the host", text.contains("No space") && head() == before && site.waiting == 2, text)
    } else {
        expect("a host without space says so", false, "\(full)")
    }
    try mode(nil)
    await site.send()
    expect("the next try sends all", site.outcome == .published && site.waiting == 0 && head() != before, "\(String(describing: site.outcome))")
    expect(
        "the host has the photo of each commit",
        [firstBytes, secondBytes].allSatisfy { (try? Data(contentsOf: server.appending(path: Pointer(of: $0).id))) == $0 })
    expect("the commit has the pointer", git(["show", "main:content\(second)"], in: bare).hasPrefix("version https://git-lfs"))
    git(["pull", "-q"], in: start)
    expect("a normal clone with git-lfs gets the same bytes", (try? Data(contentsOf: start.appending(path: "content\(second)"))) == secondBytes)
    expect("and git-lfs finds no damage", git(["lfs", "fsck"], in: start).contains("OK"), git(["lfs", "fsck"], in: start))

    // Drafts
    await person.setPhoto(photo(), 0, phonePhoto(0.3))
    person.save()
    let third = photo().files![0].path!
    let thirdFile = site.file(third)
    await site.readDrafts()
    for draft in site.drafts { await site.discard(draft) }
    expect(
        "a discard takes the new photo away and brings the old one back",
        !here(raw(third)) && photo().files![0].path == second && site.drafts.isEmpty && git(["status", "--short"], in: folder).isEmpty,
        git(["status", "--short"], in: folder))

    // The space on the phone
    let old = [FileAttributeKey.modificationDate: Date.now - 2 * 86400]
    for file in [thirdFile, site.file(second)] { try FileManager.default.setAttributes(old, ofItemAtPath: file.path) }
    let next = try Workspace(folder: folder, remote: remote, author: "Test Person")
    for _ in 0..<50 where here(thirdFile) { try await Task.sleep(for: .milliseconds(100)) }
    expect("the next start deletes a photo that nobody needs, and keeps the others", !here(thirdFile) && here(next.file(second)))

    // Many images at once ask for one access, also when the host says no
    func asks() -> Int { ((try? String(contentsOf: server.appending(path: "asks"), encoding: .utf8)) ?? "").split(separator: "\n").count }
    let unknown = (0..<20).map { MicaGit.Pointer(of: Data("image \($0)".utf8)) }
    let elsewhere = folder.appendingPathExtension("other")
    func failures(_ files: LargeFiles) async -> Int {
        await withTaskGroup(of: Bool.self) { group in
            for one in unknown {
                group.addTask {
                    do {
                        try await files.load(one)
                        return false
                    } catch { return true }
                }
            }
            var count = 0
            for await hasFailed in group where hasFailed { count += 1 }
            return count
        }
    }
    let files = LargeFiles(folder: elsewhere, remote: remote)
    let deny = server.appending(path: "deny")
    try Data().write(to: deny)
    var start0 = asks()
    let refused = await failures(files)
    expect("20 images ask a host that refuses only once", refused == 20 && asks() - start0 <= 2, "\(refused), \(asks() - start0)")
    try FileManager.default.removeItem(at: deny)
    start0 = asks()
    let missing = await failures(files)
    expect("and then one access is for all", missing == 20 && asks() - start0 == 1, "\(missing), \(asks() - start0)")

    // A website that goes off the phone
    let known = Pointer(of: original)
    let late = Task { try? await files.load(known) }
    await files.close()
    await late.value
    try? await files.load(known)
    expect("a download does not make the folder again", !here(elsewhere))

    // The network goes away and comes back
    git(["remote", "set-url", "origin", "ssh://git@127.0.0.1:2298/x.git"], in: folder)
    _ = await next.update()
    let lost = next.connection != nil
    let tries = next.tries
    git(["remote", "set-url", "origin", arg[1]], in: folder)
    await next.networkReturned()
    expect("the network is back: the status is right again, and images get another try", lost && next.connection == nil && next.tries > tries)
}
