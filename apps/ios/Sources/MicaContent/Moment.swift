import Foundation

/// A moment as a date field stores it, such as `2026-12-25T18:00:00+01:00`. The Mica editor writes fractions of a second, and a person can leave the seconds out.
public enum Moment {
    public static func date(_ text: String) -> Date? {
        if let date = format(.withInternetDateTime).date(from: text) ?? format([.withInternetDateTime, .withFractionalSeconds]).date(from: text) {
            return date
        }
        guard let minutes = text.firstMatch(of: #/^(.+T\d\d:\d\d)(Z|[+-]\d\d:?\d\d)$/#) else { return nil }
        return format(.withInternetDateTime).date(from: "\(minutes.1):00\(minutes.2)")
    }

    public static func text(_ date: Date) -> String { format(.withInternetDateTime).string(from: date) }

    private static func format(_ options: ISO8601DateFormatter.Options) -> ISO8601DateFormatter {
        let format = ISO8601DateFormatter()
        format.formatOptions = options
        format.timeZone = .current
        return format
    }
}
