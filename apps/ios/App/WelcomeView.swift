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
                    VStack(spacing: 16) {
                        Image("wordmark").resizable().scaledToFit().frame(height: 40).accessibilityLabel("Mica")
                        Text("Your website, wherever you are").font(.largeTitle.bold()).accessibilityAddTraits(.isHeader)
                        Text("Mica is the editor for websites built with Astro. This app puts it in your pocket.").foregroundStyle(Color.inkSubtle)
                    }
                    .multilineTextAlignment(.center).padding(.top, 24)
                    Benefits()
                    if let problem { Notice(kind: .error, text: Text(verbatim: problem)) }
                    Text("You connect a website that uses Mica, on GitLab or GitHub. The demo needs nothing and stays on this phone.")
                        .font(.footnote).foregroundStyle(Color.inkSubtle).multilineTextAlignment(.center)
                }
                .padding(24).frame(maxWidth: 480).frame(maxWidth: .infinity)
            }
            .scrollBounceBehavior(.basedOnSize).background(Color.ground)
            .safeAreaInset(edge: .bottom, spacing: 0) {
                VStack(spacing: 4) {
                    Button("Connect a website") { connects = true }.mainButton()
                    Button {
                        start()
                    } label: {
                        Group { if starts { Working("Starting the demo…", tint: .ink) } else { Text("Try the demo").fontWeight(.medium) } }
                            .frame(maxWidth: .infinity, minHeight: 44).contentShape(.rect)
                    }.buttonStyle(.borderless)
                }
                .allowsHitTesting(!starts).padding(.horizontal, 24).padding(.top, 12).frame(maxWidth: 480)
                // The page has much text: none of it shows through the buttons.
                .frame(maxWidth: .infinity).background(Color.ground).overlay(alignment: .top) { Divider() }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu("More", systemImage: "ellipsis") {
                        Button("Settings", systemImage: "gear") { showsApp = true }
                        PageLink(url: AppModel.home, title: "More about Mica on mica.build")
                    }
                }
            }
            .sheet(isPresented: $showsApp) { SettingsView(workspace: nil) }
            .navigationDestination(isPresented: $connects) { ConnectView {} }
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
