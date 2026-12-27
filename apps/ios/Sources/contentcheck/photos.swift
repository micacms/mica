import Foundation
import ImageIO
import MicaContent
import UniformTypeIdentifiers

/// A small photo as a camera writes it.
func cameraPhoto(
    taken: String?, zone: String? = nil, _ latitude: Double? = nil, _ north: String = "N", _ longitude: Double = 0, _ east: String = "E", green: Double = 0.5
) -> Data {
    let context = CGContext(
        data: nil, width: 40, height: 30, bitsPerComponent: 8, bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
        bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    context.setFillColor(CGColor(red: 0.1, green: green, blue: 0.4, alpha: 1))
    context.fill(CGRect(x: 0, y: 0, width: 40, height: 30))
    var camera: [CFString: Any] = [:]
    var facts: [CFString: Any] = [:]
    camera[kCGImagePropertyExifDateTimeOriginal] = taken
    camera[kCGImagePropertyExifOffsetTimeOriginal] = zone
    if !camera.isEmpty { facts[kCGImagePropertyExifDictionary] = camera }
    if let latitude {
        facts[kCGImagePropertyGPSDictionary] =
            [
                kCGImagePropertyGPSLatitude: latitude, kCGImagePropertyGPSLatitudeRef: north, kCGImagePropertyGPSLongitude: longitude,
                kCGImagePropertyGPSLongitudeRef: east,
            ] as [CFString: Any]
    }
    let out = NSMutableData()
    let target = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(target, context.makeImage()!, facts as CFDictionary)
    CGImageDestinationFinalize(target)
    return out as Data
}

/// A new entry that starts with a photo. `talks` has a date with a time and a place, and no field for a picture.
@MainActor func photoEntry(_ site: Workspace, _ talks: Part) async throws {
    let hut = cameraPhoto(taken: "2026:12:27 14:05:00", zone: "+01:00", 46.5, "N", 7.9, "E")
    let facts = Photo.facts(of: hut)
    expect(
        "a photo says when and where",
        facts.day == "2026-12-27" && facts.date == Moment.date("2026-12-27T14:05:00+01:00") && facts.place == Place(latitude: 46.5, longitude: 7.9), "\(facts)")
    let far = Photo.facts(of: cameraPhoto(taken: "2026:12:27 23:30:00", zone: "-10:00", 33.9, "S", 18.4, "W"))
    expect(
        "the day and the half of the earth are those of the photo", far.day == "2026-12-27" && far.place == Place(latitude: -33.9, longitude: -18.4), "\(far)")
    expect(
        "a photo without facts gives none",
        Photo.facts(of: cameraPhoto(taken: nil)) == Photo.Facts(day: nil, date: nil, place: nil) && Photo.facts(of: Data("no".utf8)).date == nil)

    func part(_ name: String) -> Part { site.parts.first { $0.name == name }! }
    let posts = part("posts")
    expect(
        "the model says which fields a photo can fill",
        talks.date == "start" && posts.date == "date" && posts.photo == "cover" && posts.place == "place" && part("people").photo == "portrait"
            && part("people").date == nil, "\(posts)")

    let one = try site.editor(posts, "")
    await one.start { (hut, facts) }
    expect(
        "the new entry has the photo, its day and its place, marked",
        one.picture != nil && one.node("date")?.text == "2026-12-27" && one.node("place")?.latitude == 46.5 && one.fromPhoto == ["date", "place"]
            && one.id == nil, "\(one.fileProblem?.text ?? "-") \(one.node("date")?.text ?? "-")")
    let kept = try Data(contentsOf: site.file(one.picture!))
    expect("the file of the photo does not have the place", Photo.facts(of: kept).place == nil)
    site.postpone(one)
    let two = try site.editor(posts, "")
    await two.start { (cameraPhoto(taken: nil, green: 0.9), .now) }
    site.postpone(two)
    site.postpone(two)
    expect("two entries wait for their title, each with its photo", site.unfinished.count == 2 && one.picture != two.picture, "\(site.unfinished.count)")
    one.set(one.node("date")!, "2026-12-26")
    one.setPlace(one.node("place")!, latitude: 46.6, longitude: 7.8)
    expect("a changed value is not from the photo any more", one.fromPhoto.isEmpty)
    one.fill(from: facts)
    expect("a photo does not change what is there", one.node("date")?.text == "2026-12-26" && one.node("place")?.latitude == 46.6)

    // A photo from iCloud needs time, and the person closes the form
    let slow = try site.editor(posts, "")
    async let comes: Void = slow.start {
        try await Task.sleep(for: .milliseconds(300))
        return (cameraPhoto(taken: nil, green: 0.7), facts)
    }
    try await Task.sleep(for: .milliseconds(50))
    expect("a photo that is on its way counts", slow.isLoading && slow.isUntouched)
    site.postpone(slow)
    await comes
    expect(
        "it comes also after the form is closed",
        slow.picture != nil && slow.node("date")?.text == "2026-12-27" && !slow.isLoading && site.unfinished.count == 3,
        "\(slow.fileProblem?.text ?? "-") \(site.unfinished.count)")
    _ = await site.abandon(slow)
    let left = try site.editor(posts, "")
    async let late: Void = left.start {
        try await Task.sleep(for: .milliseconds(200))
        return (cameraPhoto(taken: nil, green: 0.6), facts)
    }
    try await Task.sleep(for: .milliseconds(50))
    _ = await site.abandon(left)
    await late
    expect("a photo does not come into a discarded entry", left.picture == nil && site.unfinished.count == 2)

    // Publish of something else leaves both alone
    await site.readDrafts()
    let end = await site.publish()
    expect(
        "the photos stay on the phone while something else goes out",
        end == .published && [one, two].allSatisfy { FileManager.default.fileExists(atPath: site.file($0.picture!).path) }, "\(end)")
    let again = try Workspace(folder: site.folder, remote: .device, author: "You")
    await again.prepare()
    expect(
        "after another start they are there",
        again.unfinished.count == 2 && again.unfinished.allSatisfy { $0.picture.map { FileManager.default.fileExists(atPath: again.file($0).path) } == true },
        "\(again.unfinished.map(\.picture))")

    let place = try site.editor(talks, "")
    place.fill(from: facts)
    expect(
        "a field with a time gets the moment, and a place gets the place",
        place.node("start")?.text.flatMap(Moment.date) == facts.date && place.node("place")?.latitude == 46.5 && place.fromPhoto == ["start", "place"],
        "\(place.fromPhoto)")
    _ = await site.abandon(place)
    let gone = two.picture!
    _ = await site.abandon(one)
    _ = await site.abandon(two)
    expect("a discarded entry takes its photo along", site.unfinished.isEmpty && !FileManager.default.fileExists(atPath: site.file(gone).path))
}
