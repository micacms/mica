import Foundation

/// A place on the earth, in degrees.
public struct Place: Hashable, Sendable {
    public let latitude: Double, longitude: Double
    public init(latitude: Double, longitude: Double) { (self.latitude, self.longitude) = (latitude, longitude) }

    /// The way through the air, in metres.
    public func distance(to other: Place) -> Double {
        let up = (other.latitude - latitude) * .pi / 180
        let across = (other.longitude - longitude) * .pi / 180
        let a = pow(sin(up / 2), 2) + cos(latitude * .pi / 180) * cos(other.latitude * .pi / 180) * pow(sin(across / 2), 2)
        return 2 * 6_371_000 * asin(min(1, sqrt(a)))
    }
}

/// Where somebody looks for entries: around a place, as far as `metres`; nil for the whole list, with the nearest first.
public struct Nearby: Equatable, Sendable {
    public let center: Place
    public let metres: Double?
    /// Around the person; else around a place on the map.
    public let isHere: Bool
    public init(center: Place, metres: Double?, isHere: Bool) { (self.center, self.metres, self.isHere) = (center, metres, isHere) }

    /// Those in the circle, the nearest first. Without a circle, those without a place come last.
    public func sorted(_ entries: [Entry]) -> [Entry] {
        let all = entries.enumerated().map { (entry: $1, position: $0, way: $1.place.map(center.distance) ?? .infinity) }
        return all.filter { metres == nil || $0.way <= metres! }.sorted { ($0.way, $0.position) < ($1.way, $1.position) }.map(\.entry)
    }
}
