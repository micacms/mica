import Foundation
import ImageIO

extension Photo {
    /// When and where somebody took a photo, as far as the photo says it.
    public struct Facts: Equatable, Sendable {
        /// The day at the place of the photo, such as `2026-12-27`: it can be another one than here.
        public let day: String?
        public let date: Date?
        public let place: Place?
        public init(day: String?, date: Date?, place: Place?) { (self.day, self.date, self.place) = (day, date, place) }

        /// Of a photo that somebody takes at this moment.
        public static var now: Facts {
            Facts(day: Date.now.formatted(Date.ISO8601FormatStyle(timeZone: .current).year().month().day()), date: .now, place: nil)
        }
    }

    public static func facts(of data: Data) -> Facts {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil), let all = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any]
        else { return Facts(day: nil, date: nil, place: nil) }
        let camera = all[kCGImagePropertyExifDictionary] as? [CFString: Any]
        let map = all[kCGImagePropertyGPSDictionary] as? [CFString: Any]
        var day: String?
        var date: Date?
        // `2026:12:27 14:05:00`, and the time zone in a field of its own
        if let text = camera?[kCGImagePropertyExifDateTimeOriginal] as? String, let parts = text.wholeMatch(of: #/(\d{4}):(\d\d):(\d\d) (\d\d:\d\d:\d\d).*/#),
            parts.1 != "0000"
        {
            let start = "\(parts.1)-\(parts.2)-\(parts.3)"
            let zone = camera?[kCGImagePropertyExifOffsetTimeOriginal] as? String
            date =
                zone.flatMap { Moment.date("\(start)T\(parts.4)\($0)") }
                ?? (try? Date(
                    "\(start)T\(parts.4)", strategy: Date.ISO8601FormatStyle(timeZone: .current).year().month().day().time(includingFractionalSeconds: false)))
            day = date == nil ? nil : start
        }
        var place: Place?
        if let latitude = map?[kCGImagePropertyGPSLatitude] as? Double, let longitude = map?[kCGImagePropertyGPSLongitude] as? Double,
            latitude != 0 || longitude != 0, abs(latitude) <= 90, abs(longitude) <= 180
        {
            // The number has no sign: the letter says which half of the earth it is.
            place = Place(
                latitude: map?[kCGImagePropertyGPSLatitudeRef] as? String == "S" ? -abs(latitude) : latitude,
                longitude: map?[kCGImagePropertyGPSLongitudeRef] as? String == "W" ? -abs(longitude) : longitude)
        }
        return Facts(day: day, date: date, place: place)
    }
}

extension Editor {
    /// Writes what a photo says into the date and the place of the entry, when these are empty.
    public func fill(from facts: Photo.Facts) {
        if let node = part.date.flatMap(node), node.text?.isEmpty != false, !node.locked, let day = facts.day, let date = facts.date,
            node.earliest.map({ day >= $0.prefix(10) }) != false, node.latest.map({ day <= $0.prefix(10) }) != false
        {
            set(node, node.withTime == true ? Moment.text(date) : day)
            fromPhoto.insert(node.id)
        }
        if let node = part.place.flatMap(node), node.latitude == nil, !node.locked, let place = facts.place {
            setPlace(node, latitude: place.latitude, longitude: place.longitude)
            fromPhoto.insert(node.id)
        }
    }

    /// The first picture of the entry, such as `/media/team/anna.jpg`.
    public var picture: String? { part.photo.flatMap(node)?.files?.first { $0.isImage }?.path }
}
