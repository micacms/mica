import MicaContent
import Network
import SwiftUI

@main
struct MicaPhoneApp: App {
    @State private var app: AppModel
    @Environment(\.scenePhase) private var phase

    init() {
        let app = AppModel()
        _app = State(initialValue: app)
        Messages.start(app)
    }

    var body: some Scene {
        WindowGroup {
            Group {
                if let workspace = app.workspace {
                    // The bars keep the names of the language that they started in.
                    MainView(workspace: workspace, shell: app.shell).id([AnyHashable(ObjectIdentifier(workspace)), app.spoken])
                } else if let website = app.website {
                    BrokenView(website: website)
                } else {
                    WelcomeView()
                }
            }
            .environment(app)
            .environment(\.locale, Speech.shared.locale)
            .tint(Color.malachite)
            .task {
                for await path in NWPathMonitor() {
                    app.hasNetwork = path.status == .satisfied
                    app.savesData = path.isExpensive || path.isConstrained
                }
            }
            .task { for await path in NWPathMonitor() where path.status == .satisfied { app.each { await $0.networkReturned() } } }
            .onChange(of: phase, initial: true) { _, now in
                if now == .active { Task { await app.wake() } } else { app.saveAll() }
                if now == .background { Background.finish(app) }
            }
            .onReceive(NotificationCenter.default.publisher(for: UIApplication.didReceiveMemoryWarningNotification)) { _ in app.freeMemory() }
            .onChange(of: app.outdated, initial: true) { _, website in if let website { app.open(website) } }
        }
        .backgroundTask(.appRefresh(Background.id)) { await Background.wake(app) }
    }
}
