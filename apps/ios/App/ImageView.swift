import MicaContent
import SwiftUI

/// One image or file, and the way to each place that uses it.
struct ImageView: View {
    let workspace: Workspace
    let image: LibraryFile
    @Environment(\.dismiss) private var dismiss
    @Environment(Shell.self) private var shell: Shell?
    @State private var uses: Uses?
    @State private var asks = false
    @State private var failure: String?
    /// A copy with the name of the file, as soon as it is on this phone.
    @State private var shared: URL?

    var body: some View {
        let version = workspace.version
        let places = uses?.places(image.path) ?? []
        ListPage(title: image.name) {
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)).bare() }
            if image.isImage {
                Section {
                    Zoomable(workspace: workspace, path: image.path) {
                        Color.clear.frame(height: 320).overlay { Picture(workspace: workspace, path: image.path, side: 1200, fills: false) }
                    }.bare()
                }
            } else {
                FileCard(workspace: workspace, path: image.path)
            }
            if !places.isEmpty { Section("Used in") { ForEach(places, id: \.self) { link($0) } } }
            Section {
                if !image.folder.isEmpty { LabeledContent("Folder") { Text(verbatim: image.folder) } }
                if let size = workspace.size(image.path) {
                    LabeledContent("Size") { Text(verbatim: size.formatted(.byteCount(style: .file).locale(Speech.shared.locale))) }
                }
            }
            if uses?.isUnused(image.path) == true {
                Section {
                    Button(role: .destructive) {
                        asks = true
                    } label: {
                        Text(image.isImage ? "Delete this image" : "Delete this file").foregroundStyle(Color.danger).frame(maxWidth: .infinity)
                    }
                    .disabled(workspace.isBusy)
                    .confirmationDialog("Delete “\(image.name)”?", isPresented: $asks, titleVisibility: .visible) {
                        Button("Delete", role: .destructive, action: remove)
                    } message: {
                        Text("It leaves the website when you publish.")
                    }
                } footer: {
                    Text(image.isImage ? "Nothing on the website uses this image." : "Nothing on the website uses this file.")
                }
            }
        }
        .toolbar {
            // The look at another file has its own way to share it.
            if let shared { ToolbarItem(placement: .topBarTrailing) { ShareLink(item: shared) } }
        }
        .task { if image.isImage { shared = await workspace.preview(image.path) } }
        .task(id: version) { uses = try? await workspace.uses() }
    }

    private func remove() {
        Task {
            do {
                let removed = try await workspace.remove(image)
                shell?.offer(String(localized: "“\(image.name)” deleted")) { Task { try? await workspace.putBack(removed) } }
                dismiss()
            } catch { failure = error.localizedDescription }
        }
    }

    @ViewBuilder private func link(_ place: Uses.Place) -> some View {
        if let part = workspace.parts.first(where: { $0.name == place.part }) {
            NavigationLink {
                EditorView(workspace: workspace, part: part, id: place.id)
            } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: place.title)
                    if place.id != nil { Text(verbatim: part.label).font(.subheadline).foregroundStyle(Color.inkSubtle) }
                }
            }
        }
    }
}
