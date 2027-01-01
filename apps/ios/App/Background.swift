import BackgroundTasks
import UIKit

/// Sends what is published while the app is not on the screen.
@MainActor
enum Background {
    /// As in Info.plist.
    nonisolated static let id = "build.mica.app.send"

    /// The app leaves the screen. iOS gives it a short time to finish, often about half a minute.
    static func finish(_ app: AppModel) {
        guard app.hasWork || app.isConnecting else { return }
        var time = UIBackgroundTaskIdentifier.invalid
        func end() {
            plan(app)
            UIApplication.shared.endBackgroundTask(time)
            time = .invalid
        }
        time = UIApplication.shared.beginBackgroundTask(withName: "Publish") { MainActor.assumeIsolated { end() } }
        guard time != .invalid else { return plan(app) }
        Task {
            await app.send()
            // A download cannot go on later: it starts from the beginning.
            while app.isConnecting, time != .invalid { try? await Task.sleep(for: .milliseconds(200)) }
            if time != .invalid { end() }
        }
    }

    /// iOS started the app because a change waits.
    static func wake(_ app: AppModel) async {
        var isDone = false
        Task {
            await app.send()
            isDone = true
        }
        // iOS ends this when the time is over. A transfer that still runs then must not hold the answer.
        while !isDone, !Task.isCancelled { try? await Task.sleep(for: .milliseconds(200)) }
        plan(app)
    }

    /// Asks iOS for another start when a change still waits. iOS decides when.
    private static func plan(_ app: AppModel) {
        guard app.hasWork else { return BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: id) }
        try? BGTaskScheduler.shared.submit(BGAppRefreshTaskRequest(identifier: id))
    }
}
