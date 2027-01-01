import MicaContent
import SwiftUI

/// A page that a link opens, by the names in the model. It stays correct when the website opens again with another model.
enum Route: Hashable, Codable {
    /// A collection or a singleton.
    case part(String)
    case entry(String, String?)
    /// A row or a block in a document.
    case place(String, String?, String)
    case file(String)
    case status
}

/// Where a person is in a website, and the last thing that they can take back.
@MainActor @Observable
final class Shell {
    enum Tab: String { case content, media, changes, search }
    struct Step: Identifiable {
        let id = UUID()
        let text: String
        /// False as soon as something else changed that the way back needs.
        let isValid: () -> Bool
        let back: () -> Void
    }

    var tab = Tab.content
    /// The pages behind the first one of each tab.
    var content: [Route] = []
    var media: [Route] = []
    var changes: [Route] = []
    var search: [Route] = []
    private(set) var step: Step?

    /// Shows a page of the content by itself, for what came from the share menu.
    func show(_ route: Route) { (tab, content) = (.content, [route]) }

    /// The way back of a change in the rows of a form, until another change can give their places to other rows.
    func offer(_ text: String, in editor: Editor, _ back: @escaping () -> Void) {
        let shape = editor.shape
        offer(text, while: { [weak editor] in editor?.shape == shape }, back)
    }

    /// Offers the way back for a few seconds. `isValid` can read an object, but no `@State`: during a draw, that gives an old value.
    func offer(_ text: String, while isValid: @escaping () -> Bool = { true }, _ back: @escaping () -> Void) {
        let new = Step(text: text, isValid: isValid, back: back)
        withAnimation(.easeOut(duration: 0.2)) { step = new }
        UIAccessibility.post(notification: .announcement, argument: text)
        Task {
            // VoiceOver needs time to come to the button.
            try? await Task.sleep(for: .seconds(UIAccessibility.isVoiceOverRunning ? 20 : 6))
            if step?.id == new.id { withAnimation(.easeOut(duration: 0.2)) { step = nil } }
        }
    }

    func takeBack() {
        let last = step
        withdraw()
        if last?.isValid() == true { last?.back() }
    }

    func withdraw() { if step != nil { withAnimation(.easeOut(duration: 0.2)) { step = nil } } }

    // MARK: The next start of the app

    private struct Saved: Codable { let tab: String, content: [Route] }

    var saved: Data? { try? JSONEncoder().encode(Saved(tab: tab.rawValue, content: content)) }
    convenience init(_ saved: Data?) {
        self.init()
        guard let saved = saved.flatMap({ try? JSONDecoder().decode(Saved.self, from: $0) }) else { return }
        // The start of a search or of the media library is no place to come back to.
        tab = saved.tab == Tab.changes.rawValue ? .changes : .content
        content = saved.content
    }
}

struct StepBack: View {
    let step: Shell.Step
    let back: () -> Void
    var body: some View {
        HStack(spacing: 8) {
            Text(verbatim: step.text).font(.subheadline).lineLimit(2)
            Spacer(minLength: 0)
            Button("Undo", action: back).font(.subheadline.weight(.semibold)).tint(.malachite).frame(minHeight: 44).padding(.horizontal, 8).contentShape(.rect)
        }
        .padding(.leading, 20).padding(.trailing, 12).padding(.vertical, 2)
        .glassEffect(.regular.interactive(), in: .capsule)
        .padding(.horizontal, 16).padding(.bottom, 8).frame(maxWidth: 560)
        .transition(.move(edge: .bottom).combined(with: .opacity))
    }
}

extension View {
    /// The pages of a website that links open by a route.
    func routes(_ workspace: Workspace) -> some View {
        navigationDestination(for: Route.self) { RouteView(workspace: workspace, route: $0) }
    }
}

private struct RouteView: View {
    let workspace: Workspace
    let route: Route

    var body: some View {
        switch route {
        case .part(let name):
            if let part = part(name) {
                if part.collection { EntriesView(workspace: workspace, part: part) } else { EditorView(workspace: workspace, part: part, id: nil) }
            } else {
                gone
            }
        case .entry(let name, let id): if let part = part(name) { EditorView(workspace: workspace, part: part, id: id) } else { gone }
        case .place(let name, let id, let place): if let part = part(name) { EditorView(workspace: workspace, part: part, id: id, place: place) } else { gone }
        case .file(let path): FileView(workspace: workspace, path: path)
        case .status: StatusView(workspace: workspace)
        }
    }

    private func part(_ name: String) -> Part? { workspace.parts.first { $0.name == name } }
    private var gone: some View {
        ContentUnavailableView("This is not here any more", systemImage: "questionmark.folder").background(Color.ground)
    }
}

/// A file of the library. It stays on the screen when somebody deletes or renames it there.
private struct FileView: View {
    let workspace: Workspace
    let path: String
    @State private var file: LibraryFile?

    var body: some View {
        Group {
            if let file { ImageView(workspace: workspace, image: file) } else { Color.ground }
        }
        .task {
            if workspace.files.isEmpty { _ = await workspace.library() }
            file = file ?? workspace.files.first { $0.path == path }
        }
    }
}
