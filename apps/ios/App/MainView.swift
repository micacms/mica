import MicaContent
import SwiftUI

struct MainView: View {
    let workspace: Workspace
    @State private var shell = Shell()
    /// An entry that a photo from the share menu started.
    @State private var started: Started?
    @State private var problem: String?
    @Environment(AppModel.self) private var app

    private struct Started: Identifiable {
        let editor: Editor
        var id: ObjectIdentifier { ObjectIdentifier(editor) }
    }

    var body: some View {
        TabView(selection: $shell.tab) {
            NavigationStack { WebsiteView(workspace: workspace) }
                .tabItem {
                    Image("files")
                    Text("Content")
                }.tag(Shell.Tab.content)
            NavigationStack { LibraryView(workspace: workspace) }
                .tabItem {
                    Image("image")
                    Text("Media")
                }.tag(Shell.Tab.images)
            NavigationStack { PublishView(workspace: workspace) }
                .tabItem {
                    Image("send")
                    Text("Publish")
                }.tag(Shell.Tab.publish)
                .badge(workspace.drafts.count)
        }
        .environment(shell)
        .onChange(of: app.asksForPublish, initial: true) { _, asks in
            if asks {
                shell.tab = .publish
                app.asksForPublish = false
            }
        }
        .onChange(of: app.arrival != nil, initial: true) { _, has in
            if has {
                show(app.arrival)
                app.arrival = nil
            }
        }
        .sheet(item: $started) { NewEntryView(workspace: workspace, part: $0.editor.part, start: .unfinished($0.editor)) }
        .alert("The photo did not come into Mica.", isPresented: Binding(get: { problem != nil }, set: { if !$0 { problem = nil } })) {
            Button("OK") {}
        } message: {
            Text(verbatim: problem ?? "")
        }
        .sensoryFeedback(trigger: workspace.outcome) { _, now in
            switch now {
            case .published: .success
            case nil: nil
            default: .warning
            }
        }
    }
}

extension MainView {
    fileprivate func show(_ arrival: AppModel.Arrival?) {
        switch arrival {
        case .entry(let editor):
            shell.tab = .content
            started = Started(editor: editor)
        case .entries(let part):
            shell.tab = .content
            shell.part = part
        case .library: shell.tab = .images
        case .problem(let text): problem = text
        case nil: break
        }
    }
}

/// The parts of the website, as the model names them.
struct WebsiteView: View {
    let workspace: Workspace
    @State private var showsSettings = false
    @Environment(Shell.self) private var shell: Shell?
    @Environment(AppModel.self) private var app

    private var name: String { workspace.label ?? String(localized: "Your website") }

    var body: some View {
        let summary = workspace.summary
        Page(title: name, isLarge: true) {
            Group {
                if summary.kind == .draft || summary.kind == .error, let shell {
                    Button {
                        shell.tab = .publish
                    } label: {
                        pill(summary)
                    }
                } else {
                    NavigationLink {
                        StatusView(workspace: workspace)
                    } label: {
                        pill(summary)
                    }
                }
            }
            .buttonStyle(.plain)
            if app.website?.address == nil { Help("This is a demo. Change what you like: it all stays on this phone.") }
        } content: {
            section("Content", "files", workspace.parts.filter(\.collection))
            section("Settings", "sliders-horizontal", workspace.parts.filter { !$0.collection })
            if let link = app.link() { PageLink(url: link, title: "Open the website") }
        }
        .toolbar {
            if #available(iOS 26, *) {
                ToolbarItem(placement: .topBarLeading) { WebsitesButton() }.sharedBackgroundVisibility(.hidden)
            } else {
                ToolbarItem(placement: .topBarLeading) { WebsitesButton() }
            }
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    showsSettings = true
                } label: {
                    Image("settings")
                }.accessibilityLabel("Settings of the website")
            }
        }
        .navigationDestination(for: Part.self) { part in
            if part.collection { EntriesView(workspace: workspace, part: part) } else { EditorView(workspace: workspace, part: part, id: nil) }
        }
        .navigationDestination(item: Binding(get: { shell?.part }, set: { shell?.part = $0 })) { EntriesView(workspace: workspace, part: $0) }
        .refreshable { _ = await workspace.update() }
        .sheet(isPresented: $showsSettings) { SettingsView(workspace: workspace) }
    }

    private func pill(_ summary: (kind: StatusPill.Kind, text: LocalizedStringKey)) -> some View {
        HStack(spacing: 6) {
            StatusPill(kind: summary.kind, text: summary.text)
            Chevron()
        }.frame(minHeight: 44).contentShape(.rect)
    }

    @ViewBuilder private func section(_ title: LocalizedStringKey, _ icon: String, _ parts: [Part]) -> some View {
        if !parts.isEmpty {
            VStack(alignment: .leading, spacing: 8) {
                Text(title).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader)
                Card {
                    ForEach(parts) { part in
                        if part != parts.first { Line() }
                        NavigationLink(value: part) { row(part, icon) }.buttonStyle(RowButton())
                    }
                }
            }
        }
    }

    private func row(_ part: Part, _ icon: String) -> some View {
        let count = workspace.drafts.count { $0.part == part }
        return HStack(spacing: 12) {
            Icon(icon, 20).foregroundStyle(Color.inkMuted)
            VStack(alignment: .leading, spacing: 1) {
                Text(verbatim: part.label).text(.strong).foregroundStyle(Color.ink)
                if let help = part.help { Help(verbatim: help) }
            }
            Spacer(minLength: 0)
            if count > 0 {
                if part.collection { Count(number: count).accessibilityLabel("\(count) not published") } else { StatusPill(kind: .draft, text: "Changed") }
            }
            Chevron()
        }
        .multilineTextAlignment(.leading)
    }
}

/// A link to a page of the website, in the browser.
struct PageLink: View {
    let url: URL
    var title: LocalizedStringKey = "Open on the website"
    var body: some View {
        Link(destination: url) { Titled("external-link", title) }.buttonStyle(MicaButton(kind: .ghost)).accessibilityHint("Opens the browser")
    }
}
