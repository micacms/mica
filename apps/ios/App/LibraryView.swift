import MicaContent
import PhotosUI
import SwiftUI

/// The images of the website: where each one is used, and a swipe for one that nothing uses.
struct LibraryView: View {
    let workspace: Workspace
    @State private var search = ""
    @State private var showsUnused = false
    @State private var uses: Uses?
    @State private var swiped: String?
    @State private var failure: String?
    @Environment(Shell.self) private var shell: Shell?

    var body: some View {
        // The list reads the files again when they change.
        let version = workspace.version
        let all = workspace.images()
        let unused = all.filter { uses?.isUnused($0.path) == true }
        let shown = (showsUnused ? unused : all).filter { $0.fits(search, uses) }
        Page(title: String(localized: "Images"), isLarge: true) { Help("The images that the website has") } content: {
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            if let uses, !uses.isKnown { Notice(kind: .warning, text: Text("Mica cannot read a part of the content, so it does not know every use. No image can be deleted.")) }
            if all.count > 7 || !search.isEmpty { SearchInput(text: $search) }
            if showsUnused || !unused.isEmpty {
                HStack(spacing: 4) {
                    filter("All", all.count, isChosen: !showsUnused) { showsUnused = false }
                    filter("Not used", unused.count, isChosen: showsUnused) { showsUnused = true }
                }
            }
            if shown.isEmpty { if all.isEmpty { Nothing(title: "Nothing here yet") } else { Nothing(title: "Nothing found") } } else {
                Card {
                    LazyVStack(spacing: 0) {
                        ForEach(shown) { image in
                            if image != shown.first { Line() }
                            SwipeRow(id: image.path, open: $swiped, isOff: !canRemove(image), delete: { remove(image) }) { row(image) }
                        }
                    }
                }
            }
        }
        .refreshable { _ = await workspace.update() }
        .disabled(workspace.isBusy)
        .task(id: version) { uses = try? workspace.uses() }
    }

    private func canRemove(_ image: LibraryImage) -> Bool { !workspace.photosLocked && uses?.isUnused(image.path) == true }

    private func remove(_ image: LibraryImage) {
        do {
            let removed = try workspace.remove(image)
            failure = nil
            shell?.offer(String(localized: "“\(image.name)” deleted")) { Task { try? await workspace.putBack(removed) } }
        } catch { failure = error.localizedDescription }
    }

    private func filter(_ title: LocalizedStringKey, _ count: Int, isChosen: Bool, _ choose: @escaping () -> Void) -> some View {
        Button { hideKeyboard(); swiped = nil; choose() } label: {
            HStack(spacing: 6) { Text(title); Text(verbatim: "\(count)").monospacedDigit() }
                .text(.label).foregroundStyle(isChosen ? Color.onMalachite : .ink)
                .padding(.horizontal, 12).frame(minHeight: 32).background(isChosen ? Color.malachite : .clear, in: .capsule)
                .frame(minHeight: 44).contentShape(.rect)
        }
        .accessibilityAddTraits(isChosen ? .isSelected : [])
    }

    private func row(_ image: LibraryImage) -> some View {
        NavigationLink { ImageView(workspace: workspace, image: image) } label: {
            HStack(spacing: 12) {
                Picture(file: workspace.file(image.path), side: 200).frame(width: 64, height: 64).clipShape(.rect(cornerRadius: 6))
                    .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Color.line) }
                VStack(alignment: .leading, spacing: 1) {
                    Text(verbatim: image.name).text(.body).foregroundStyle(Color.ink).lineLimit(1).truncationMode(.middle)
                    if !image.folder.isEmpty, uses?.places(image.path).isEmpty != false { Text(verbatim: image.folder).text(.help).foregroundStyle(Color.inkSubtle).lineLimit(1) }
                    if let uses {
                        let places = uses.places(image.path)
                        if places.count == 1 { Text(verbatim: places[0].title).text(.help).foregroundStyle(Color.inkMuted).lineLimit(1) }
                        else if places.count > 1 { Text("Used in \(places.count) places").text(.help).foregroundStyle(Color.inkMuted) }
                        else if uses.isKnown { Text("Not used").text(.help).foregroundStyle(Color.inkMuted) }
                    }
                }
                Spacer(minLength: 0)
                Chevron()
            }
            .multilineTextAlignment(.leading)
        }
        .buttonStyle(RowButton())
    }
}

/// One image, and the way to each place that uses it.
struct ImageView: View {
    let workspace: Workspace
    let image: LibraryImage
    @Environment(\.dismiss) private var dismiss
    @State private var uses: Uses?
    @State private var asks = false
    @State private var failure: String?

    var body: some View {
        let version = workspace.version
        Page(title: image.name) { if !image.folder.isEmpty { Help(verbatim: image.folder) } } content: {
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            Color.surface.frame(height: 300).overlay { Picture(file: workspace.file(image.path), side: 1200, fills: false) }.clipShape(.rect(cornerRadius: 10))
                .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.line) }.accessibilityHidden(true)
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
                } else if uses.isUnused(image.path), !workspace.photosLocked {
                    VStack(alignment: .leading, spacing: 6) {
                        Button("Delete this image") { asks = true }.buttonStyle(MicaButton(kind: .danger, isWide: true)).disabled(workspace.isBusy)
                            .confirmationDialog("Delete “\(image.name)”?", isPresented: $asks, titleVisibility: .visible) {
                                Button("Delete", role: .destructive) { do { try workspace.remove(image); dismiss() } catch { failure = error.localizedDescription } }
                            } message: { Text("It leaves the website when you publish.") }
                        Help("Nothing on the website uses this image.")
                    }
                }
            }
        }
        .task(id: version) { uses = try? workspace.uses() }
    }

    @ViewBuilder private func link(_ place: Uses.Place) -> some View {
        if let part = workspace.parts.first(where: { $0.name == place.part }) {
            NavigationLink { EditorView(workspace: workspace, part: part, id: place.id) } label: {
                HStack { Text(verbatim: place.title).text(.body).foregroundStyle(Color.ink); Spacer(minLength: 0); Chevron() }.multilineTextAlignment(.leading)
            }
            .buttonStyle(RowButton())
        }
    }
}

/// The images of the website, to choose one for a field. Those of the document come first. A photo of this iPhone can join them.
struct ImagePicker: View {
    let workspace: Workspace
    /// The folder of the document in the library.
    let own: String
    /// The images that the field has already.
    let taken: Set<String>
    /// Gives the image, and its descriptions in other places.
    let choose: (LibraryImage, [String]) -> Void
    /// Puts a photo into the library, and uses it.
    let load: (Data) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""
    @State private var uses: Uses?
    @State private var item: PhotosPickerItem?
    @State private var loading: Task<Void, Never>?
    @State private var hasFailed = false

    var body: some View {
        let all = workspace.images().filter { !taken.contains($0.path) }, shown = all.filter { $0.fits(search, uses) }
        let first = shown.filter { !own.isEmpty && $0.path.hasPrefix(own) }, others = shown.filter { own.isEmpty || !$0.path.hasPrefix(own) }
        Sheet {
        Page(title: String(localized: "Images of the website")) {
            PhotosPicker(selection: $item, matching: .images) {
                HStack(spacing: 8) { if loading != nil { ProgressView() } else { Icon("plus") }; Text("Add a photo from this iPhone") }
            }
            .buttonStyle(MicaButton(isWide: true)).disabled(loading != nil)
            if hasFailed { Notice(kind: .error, text: Text("Mica cannot read this photo.")) }
            if all.count > 7 || !search.isEmpty { SearchInput(text: $search) }
            if shown.isEmpty { Nothing(title: all.isEmpty ? "Nothing here yet" : "Nothing found") }
            if !first.isEmpty { grid("For this entry", first) }
            if !others.isEmpty { grid(first.isEmpty ? nil : "All other images", others) }
        }
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        }
        .task { uses = try? workspace.uses() }
        .onChange(of: item) { _, chosen in
            guard let chosen else { return }
            item = nil
            hasFailed = false
            loading = Task {
                // A photo in iCloud needs the network, and a person can go on before it is here.
                let data = try? await chosen.loadTransferable(type: Data.self)
                guard !Task.isCancelled else { return }
                if let data { load(data); dismiss() } else { hasFailed = true }
                loading = nil
            }
        }
        .onDisappear { loading?.cancel() }
    }

    private func grid(_ title: LocalizedStringKey?, _ images: [LibraryImage]) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let title { Text(title).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader) }
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 8)], spacing: 12) {
                ForEach(images) { image in
                    Button { choose(image, uses?.descriptions(image.path) ?? []); dismiss() } label: {
                        VStack(alignment: .leading, spacing: 4) {
                            Color.surface.aspectRatio(1, contentMode: .fit).overlay { Picture(file: workspace.file(image.path), side: 360) }
                                .clipShape(.rect(cornerRadius: 6)).overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Color.line) }
                            Text(verbatim: image.name).text(.help).foregroundStyle(Color.inkMuted).lineLimit(1).truncationMode(.middle)
                        }
                        .contentShape(.rect)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(Text(verbatim: uses?.descriptions(image.path).first ?? image.name))
                }
            }
        }
    }
}

private extension LibraryImage {
    /// A file name says little: the search also reads where the image is used, and its descriptions.
    func fits(_ search: String, _ uses: Uses?) -> Bool {
        guard !search.isEmpty else { return true }
        let words = [name, folder] + (uses?.places(path).map(\.title) ?? []) + (uses?.descriptions(path) ?? [])
        return words.joined(separator: " ").localizedStandardContains(search)
    }
}
