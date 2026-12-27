import SwiftUI

/// The first screen of the app, while the phone has no website: what the app does, the way to connect a website, and a demo.
struct WelcomeView: View {
    @Environment(AppModel.self) private var app
    /// An address that waits for its key: a person comes back from the Git host.
    @AppStorage("typed") private var typed = ""
    @State private var connects = false
    @State private var starts = false
    @State private var showsApp = false
    @State private var problem: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 32) {
                    VStack(spacing: 20) {
                        Image("wordmark").resizable().scaledToFit().frame(height: 36).accessibilityLabel("Mica")
                        Text("Your website, wherever you are").text(.title).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                        Text("Mica is the editor for websites built with Astro. This app puts it in your pocket.").text(.body).foregroundStyle(Color.inkMuted)
                    }
                    .multilineTextAlignment(.center).padding(.top, 24)
                    Benefits()
                    if let problem { Notice(kind: .error, text: Text(verbatim: problem)) }
                    VStack(spacing: 12) {
                        Button("Connect a website") { connects = true }.buttonStyle(MicaButton(kind: .primary, isWide: true))
                        Button {
                            start()
                        } label: {
                            if starts { Working("Starting the demo…", tint: .ink) } else { Text("Try the demo") }
                        }.buttonStyle(MicaButton(isWide: true))
                        Help("You connect a website that uses Mica, on GitLab or GitHub. The demo needs nothing and stays on this phone.")
                            .multilineTextAlignment(.center)
                        PageLink(url: AppModel.home, title: "More about Mica on mica.build")
                    }
                    .allowsHitTesting(!starts)
                }
                .padding(24).frame(maxWidth: 480).frame(maxWidth: .infinity)
            }
            .background(Color.ground)
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        showsApp = true
                    } label: {
                        Image("settings")
                    }.accessibilityLabel("This app")
                }
            }
            .sheet(isPresented: $showsApp) { AppView() }
            .navigationDestination(isPresented: $connects) { SetupView {} }
        }
        .onAppear { if !typed.isEmpty { connects = true } }
    }

    private func start() {
        starts = true
        problem = nil
        Task {
            do { try await app.startDemo() } catch { problem = AppModel.words(error) }
            starts = false
        }
    }
}
