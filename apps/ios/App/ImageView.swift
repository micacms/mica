import MicaContent
import SwiftUI

/// One image or file, and the way to each place that uses it.
struct ImageView: View {
    let workspace: Workspace
    let image: LibraryFile
    @Environment(\.dismiss) private var dismiss
    @State private var uses: Uses?
    @State private var asks = false
    @State private var failure: String?

    var body: some View {
        let version = workspace.version
        Page(title: image.name) {
            if !image.folder.isEmpty { Help(verbatim: image.folder) }
        } content: {
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            if !image.isImage {
                FileCard(workspace: workspace, path: image.path)
            } else {
                Zoomable(workspace: workspace, path: image.path) {
                    Color.surface.frame(height: 300).overlay { Picture(workspace: workspace, path: image.path, side: 1200, fills: false) }.clipShape(
                        .rect(cornerRadius: 10)
                    )
                    .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.line) }
                }
            }
            if let uses {
                let places = uses.places(image.path)
                if !places.isEmpty {
                    VStack(alignment: .leading, spacing: 8) {
                        Text("Used in").text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader)
                        Card {
                            ForEach(places, id: \.self) { place in
                                if place != places.first { Line() }
                                link(place)
                            }
                        }
                    }
                } else if uses.isUnused(image.path) {
                    VStack(alignment: .leading, spacing: 6) {
                        Button(image.isImage ? "Delete this image" : "Delete this file") { asks = true }.buttonStyle(MicaButton(kind: .danger, isWide: true))
                            .disabled(workspace.isBusy)
                            .confirmationDialog("Delete “\(image.name)”?", isPresented: $asks, titleVisibility: .visible) {
                                Button("Delete", role: .destructive) {
                                    Task {
                                        do {
                                            try await workspace.remove(image)
                                            dismiss()
                                        } catch { failure = error.localizedDescription }
                                    }
                                }
                            } message: {
                                Text("It leaves the website when you publish.")
                            }
                        Help(image.isImage ? "Nothing on the website uses this image." : "Nothing on the website uses this file.")
                    }
                }
            }
        }
        .task(id: version) { uses = try? await workspace.uses() }
    }

    @ViewBuilder private func link(_ place: Uses.Place) -> some View {
        if let part = workspace.parts.first(where: { $0.name == place.part }) {
            NavigationLink {
                EditorView(workspace: workspace, part: part, id: place.id)
            } label: {
                HStack {
                    Text(verbatim: place.title).text(.body).foregroundStyle(Color.ink)
                    Spacer(minLength: 0)
                    Chevron()
                }.multilineTextAlignment(.leading)
            }
            .buttonStyle(RowButton())
        }
    }
}
