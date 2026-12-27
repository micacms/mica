import MicaContent
import UIKit
import UserNotifications

/// Tells the person how a publish ended that went on without the app on the screen. The messages come from this phone: there is no server.
@MainActor
enum Messages {
    private static let center = UNUserNotificationCenter.current()
    private static var taps: Taps?

    /// iOS wants to know who takes the taps before the start of the app is over.
    static func start(_ app: AppModel) {
        taps = Taps(app)
        center.delegate = taps
    }

    /// Nobody asked the person yet.
    static func canAsk() async -> Bool { await center.notificationSettings().authorizationStatus == .notDetermined }
    static func ask() async { _ = try? await center.requestAuthorization(options: [.alert, .sound]) }

    static func tell(_ website: Website, _ outcome: Outcome) {
        let content = UNMutableNotificationContent()
        content.title = website.name
        content.threadIdentifier = website.id
        switch outcome {
        case .waits: return
        case .published: content.body = String(localized: "Your change is published. The website shows it after its next build.")
        case .conflict: content.body = String(localized: "Somebody else changed the same thing. Choose a version.")
        case .refused, .broken, .failed: content.body = String(localized: "Your change is not on the website yet, but it is safe. Open Mica to see why.")
        }
        if outcome != .published { content.sound = .default }
        // A newer message about the same website takes the place of the old one.
        center.add(UNNotificationRequest(identifier: website.id, content: content, trigger: nil))
    }

    /// The person sees the app itself now.
    static func clear() { center.removeAllDeliveredNotifications() }

    private final class Taps: NSObject, UNUserNotificationCenterDelegate {
        private weak var app: AppModel?
        init(_ app: AppModel) { self.app = app }

        nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
            let id = response.notification.request.identifier
            await MainActor.run { app?.showPublish(of: id) }
        }
    }
}
