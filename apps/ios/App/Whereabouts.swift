import CoreLocation
import MicaContent
import SwiftUI

/// Where this phone is. It asks for permission when somebody uses it for the first time, and looks only then.
@MainActor @Observable
final class Whereabouts: NSObject, CLLocationManagerDelegate {
    static let shared = Whereabouts()
    enum Problem { case denied, unknown }

    private(set) var isLooking = false
    private(set) var problem: Problem?
    @ObservationIgnored var last: CLLocation?
    @ObservationIgnored private var searches = 0
    @ObservationIgnored private lazy var manager = {
        let manager = CLLocationManager()
        manager.delegate = self
        return manager
    }()

    /// By how many metres a place can be wrong that came from this phone a moment ago; nil when it is good enough.
    func blur(of place: Place) -> Double? {
        last.flatMap { $0.horizontalAccuracy > 50 && Place($0.coordinate).distance(to: place) < 1 ? $0.horizontalAccuracy : nil }
    }

    var isAllowed: Bool { [.authorizedWhenInUse, .authorizedAlways].contains(manager.authorizationStatus) }

    /// Where the phone was a few minutes ago at most, for a suggestion. It never asks for permission, and it does not let people wait.
    func recent() async -> Place? {
        guard isAllowed else { return nil }
        if let known = last ?? manager.location, known.timestamp.timeIntervalSinceNow > -600, known.horizontalAccuracy >= 0 { return Place(known.coordinate) }
        return await find(exact: false).map { Place($0.coordinate) }
    }

    /// `exact` waits longer for a place that is good enough for a pin; else a kilometre is enough. Without a better one, it gives what it has.
    func find(exact: Bool) async -> CLLocation? {
        let goal = exact ? 15.0 : 1000
        problem = nil
        if let last, isFresh(last), last.horizontalAccuracy <= goal { return last }
        searches += 1
        isLooking = true
        defer {
            searches -= 1
            if searches == 0 {
                isLooking = false
                manager.stopUpdatingLocation()
            }
        }
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() }
        while manager.authorizationStatus == .notDetermined { guard await wait() else { return nil } }
        guard isAllowed else {
            problem = .denied
            return nil
        }
        manager.desiredAccuracy = exact ? kCLLocationAccuracyBest : kCLLocationAccuracyHundredMeters
        manager.startUpdatingLocation()
        let end = Date.now.addingTimeInterval(exact ? 15 : 8)
        while Date.now < end {
            if let last, isFresh(last), last.horizontalAccuracy <= goal { return last }
            guard await wait() else { return nil }
        }
        if let last, isFresh(last) { return last }
        problem = .unknown
        return nil
    }

    private func isFresh(_ one: CLLocation) -> Bool { one.timestamp.timeIntervalSinceNow > -60 && one.horizontalAccuracy >= 0 }
    /// False when nobody waits for the answer any more.
    private func wait() async -> Bool { (try? await Task.sleep(for: .milliseconds(200))) != nil }

    // The manager answers on the thread that made it.
    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        MainActor.assumeIsolated { if let new = locations.last { last = new } }
    }
    /// It keeps trying until the time is over.
    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: any Error) {}
}

extension Place {
    init(_ coordinate: CLLocationCoordinate2D) { self.init(latitude: coordinate.latitude, longitude: coordinate.longitude) }
    var coordinate: CLLocationCoordinate2D { .init(latitude: latitude, longitude: longitude) }
}

struct LocationProblem: View {
    let problem: Whereabouts.Problem
    @Environment(\.openURL) private var openURL

    var body: some View {
        switch problem {
        case .denied:
            Notice(kind: .warning, text: Text("Mica is not allowed to know where you are."), detail: nil) {
                Button("Open Settings") { if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) } }.buttonStyle(MicaButton())
            }
        case .unknown: Notice(kind: .warning, text: Text("This iPhone does not find its location. Try again where you can see the sky."))
        }
    }
}

/// Writes the location of the phone into a field for a place.
struct HereButton: View {
    let title: LocalizedStringKey
    let use: (CLLocation) -> Void
    @State private var looks = false
    @State private var problem: Whereabouts.Problem?

    var body: some View {
        Button {
            hideKeyboard()
            looks = true
            Task {
                if let here = await Whereabouts.shared.find(exact: true) { use(here) }
                (looks, problem) = (false, Whereabouts.shared.problem)
            }
        } label: {
            HStack(spacing: 8) {
                if looks { ProgressView().controlSize(.small) } else { Icon("locate-fixed") }
                Text(looks ? "Looking for your location…" : title)
            }
        }
        .buttonStyle(MicaButton()).disabled(looks)
        if let problem { LocationProblem(problem: problem) }
    }
}
