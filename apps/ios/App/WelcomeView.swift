import SwiftUI

/// The first screen of the app, while the phone has no website: what Mica does, the way to connect a website, and a demo.
struct WelcomeView: View {
    @Environment(AppModel.self) private var app
    /// An address that waits for its key: a person comes back from the Git host.
    @AppStorage("typed") private var typed = ""
    @State private var connects = false
    @State private var starts = false
    @State private var problem: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 32) {
                    VStack(spacing: 20) {
                        Image("wordmark").resizable().scaledToFit().frame(height: 36).accessibilityLabel("Mica")
                        Text("Your website, from your iPhone").text(.title).foregroundStyle(Color.ink).multilineTextAlignment(.center).accessibilityAddTraits(.isHeader)
                    }
                    .padding(.top, 48)
                    VStack(alignment: .leading, spacing: 20) {
                        point("files", "Change texts, prices and photos", "Each part of your website has its own form.")
                        point("wifi-off", "Work without a network", "Your changes stay on this phone until you publish them.")
                        point("send", "Publish when it is ready", "You see what changes before it goes to the website.")
                    }
                    if let problem { Notice(kind: .error, text: Text(verbatim: problem)) }
                    VStack(spacing: 12) {
                        Button("Connect a website") { connects = true }.buttonStyle(MicaButton(kind: .primary, isWide: true))
                        Button { start() } label: { if starts { ProgressView() } else { Text("Try the demo") } }.buttonStyle(MicaButton(isWide: true))
                        Help("You connect a website that uses Mica, on GitLab or GitHub. The demo needs nothing and stays on this phone.").multilineTextAlignment(.center)
                    }
                    .disabled(starts)
                }
                .padding(24).frame(maxWidth: 480).frame(maxWidth: .infinity)
            }
            .background(Color.ground)
            .navigationDestination(isPresented: $connects) { SetupView {} }
        }
        .onAppear { if !typed.isEmpty { connects = true } }
    }

    private func point(_ icon: String, _ title: LocalizedStringKey, _ text: LocalizedStringKey) -> some View {
        HStack(alignment: .top, spacing: 14) {
            Icon(icon, 24).foregroundStyle(Color.malachite)
            VStack(alignment: .leading, spacing: 2) { Text(title).text(.strong).foregroundStyle(Color.ink); Help(text) }
        }
        .frame(maxWidth: .infinity, alignment: .leading).accessibilityElement(children: .combine)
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
