import MicaContent
import SwiftUI

/// The icon of the website: the other websites on this phone, and the settings.
struct WebsitesMenu: View {
    @Environment(AppModel.self) private var app
    @State private var adds = false
    @State private var showsSettings = false
    @State private var problem: String?

    var body: some View {
        Menu {
            Picker(
                "Websites", selection: Binding(get: { app.current }, set: { id in if let one = app.websites.first(where: { $0.id == id }) { app.show(one) } })
            ) {
                ForEach(app.websites) { website in
                    // iOS shows the second text below the first one.
                    Button {
                    } label: {
                        Text(verbatim: website.name)
                        state(of: website)
                    }.tag(Optional(website.id))
                }
            }.pickerStyle(.inline)
            Button("Add a website", systemImage: "plus") { adds = true }
            if !app.websites.contains(where: { $0.address == nil }) { Button("Try the demo", systemImage: "play") { startDemo() } }
            Divider()
            Button("Settings", systemImage: "gear") { showsSettings = true }
        } label: {
            HStack(spacing: 6) {
                if let website = app.website { SiteIconView(website: website, side: 36) }
                Image(systemName: "chevron.down").font(.footnote.weight(.semibold)).foregroundStyle(.secondary)
            }
            .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Websites and settings")
        .sheet(isPresented: $adds) { SetupSheet() }
        .sheet(isPresented: $showsSettings) { SettingsView(workspace: app.workspace) }
        .alert("The demo does not start", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
            Button("OK") {}
        } message: {
            Text(verbatim: problem ?? "")
        }
    }

    private func state(of website: Website) -> Text {
        if let summary = app.workspace(of: website)?.summary { return Text(summary.text) }
        if app.problems[website.id] != nil { return Text("Needs your attention") }
        return website.address == nil ? Text("Demo, only on this phone") : Text(verbatim: website.id)
    }

    private func startDemo() { Task { do { try await app.startDemo() } catch { problem = AppModel.words(error) } } }
}
