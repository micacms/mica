import MicaContent
import SwiftUI

/// What belongs to the website on the screen. What belongs to the app is in `AppView`.
struct SettingsView: View {
    let workspace: Workspace
    @Environment(AppModel.self) private var app
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Sheet { page.toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } } }
    }

    private var page: some View {
        Page(title: String(localized: "Settings of the website")) {
            if let website = app.website {
                Card {
                    NavigationLink {
                        StatusView(workspace: workspace)
                    } label: {
                        HStack(spacing: 8) {
                            Beside {
                                Text("Status").text(.body).foregroundStyle(Color.ink)
                            } second: {
                                StatusPill(kind: workspace.summary.kind, text: workspace.summary.text)
                            }
                            Chevron()
                        }
                    }
                    .buttonStyle(RowButton())
                    Line()
                    row("Connection") { ConnectionView(workspace: workspace, website: website) { dismiss() } }
                }
                if website.address != nil { AddressInput(website: website) }
            }
        }
    }

    private func row(_ title: LocalizedStringKey, @ViewBuilder _ page: @escaping () -> some View) -> some View {
        NavigationLink {
            page()
        } label: {
            HStack(spacing: 8) {
                Text(title).text(.body).foregroundStyle(Color.ink)
                Spacer(minLength: 0)
                Chevron()
            }
        }.buttonStyle(RowButton())
    }
}

/// The address of the website itself, for the links to its pages. The model has only the paths.
private struct AddressInput: View {
    let website: Website
    @Environment(AppModel.self) private var app
    @State private var text = ""

    private var isWrong: Bool { !text.isEmpty && AppModel.webAddress(text) == nil }

    var body: some View {
        Field(
            label: String(localized: "Address of the website"),
            help: String(localized: "The app then links to the pages of the website, shows its icon, and can see when a change is there."),
            issue: isWrong ? String(localized: "This is not a web address.") : nil
        ) {
            TextInput(text: $text, label: String(localized: "Address of the website"), prompt: "www.example.com", isWrong: isWrong, isLine: true)
                .textInputAutocapitalization(.never).autocorrectionDisabled().keyboardType(.URL).textContentType(.URL)
        }
        .onAppear { text = app.typedAddress(of: website) }
        .onChange(of: text) { app.setAddress(text, of: website) }
        // Not for each letter.
        .onDisappear { app.workspace?.watch() }
    }
}

/// Where the website is, and the key of this phone for it.
private struct ConnectionView: View {
    let workspace: Workspace
    let website: Website
    let done: () -> Void
    @Environment(AppModel.self) private var app

    var body: some View {
        Page(title: String(localized: "Connection")) {
            if let address = website.address {
                Field(label: String(localized: "Project on \(address.host.name)")) { CodeBox(text: address.path) }
                if let folder = Workspace.chosen(in: workspace.folder) { Field(label: String(localized: "Folder in the project")) { CodeBox(text: folder) } }
                if let line = try? app.publicLine(of: address) { KeyView(line: line, address: address) }
            } else {
                Text("The demo is on this phone only. It has no project and no key.").text(.body).foregroundStyle(Color.ink)
            }
            TakeOffButton(website: website, hasDrafts: !workspace.knowsDrafts || !workspace.drafts.isEmpty || workspace.waiting > 0, done: done)
        }
    }
}
