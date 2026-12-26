import MicaContent
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

/// The files of the website, as tiles or as a list with the place that uses each one. One that nothing uses can go.
struct LibraryView: View {
    let workspace: Workspace
    @State private var search = ""
    @State private var showsUnused = false
    @AppStorage("libraryIsList") private var isList = false
    @State private var uses: Uses?
    @State private var swiped: String?
    @State private var failure: String?
    @Environment(Shell.self) private var shell: Shell?

    var body: some View {
        // The list reads the files again when they change.
        let version = workspace.version
        let all = workspace.files
        let unused = all.filter { uses?.isUnused($0.path) == true }
        let shown = (showsUnused ? unused : all).filter { $0.fits(search, uses) }
        Page(title: String(localized: "Media"), isLarge: true) { Help("The images and files that the website has") } content: {
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            if let uses, !uses.isKnown { Notice(kind: .warning, text: Text("Mica cannot read a part of the content, so it does not know every use. No file can be deleted.")) }
            if all.count > 7 || !search.isEmpty { SearchInput(text: $search) }
            if showsUnused || !unused.isEmpty {
                HStack(spacing: 4) {
                    filter("All", all.count, isChosen: !showsUnused) { showsUnused = false }
                    filter("Not used", unused.count, isChosen: showsUnused) { showsUnused = true }
                }
            }
            if !isList, !shown.isEmpty {
                FileGrid(files: shown) { image in
                    NavigationLink { ImageView(workspace: workspace, image: image) } label: { FileTile(workspace: workspace, path: image.path, isImage: image.isImage) }.buttonStyle(.plain)
                        .contextMenu { if canRemove(image) { Button(role: .destructive) { Task { await remove(image) } } label: { Label("Delete", systemImage: "trash") } } }
                        .accessibilityLabel(Text(verbatim: uses?.descriptions(image.path).first ?? image.name))
                }
            } else if shown.isEmpty { if !workspace.knowsFiles { Waiting() } else if all.isEmpty { Nothing(title: "Nothing here yet") } else { Nothing(title: "Nothing found") } } else {
                Card {
                    LazyVStack(spacing: 0) {
                        ForEach(shown) { image in
                            if image != shown.first { Line() }
                            SwipeRow(id: image.path, open: $swiped, isOff: !canRemove(image), delete: { await remove(image) }) { row(image) }
                        }
                    }
                }
            }
        }
        .refreshable { _ = await workspace.update() }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button { swiped = nil; isList.toggle() } label: { Image(isList ? "layout-grid" : "list") }.accessibilityLabel(isList ? "Show as tiles" : "Show as a list")
            }
        }
        .disabled(workspace.isBusy)
        .task(id: version) { await workspace.library(); uses = try? await workspace.uses() }
    }

    private func canRemove(_ image: LibraryFile) -> Bool { uses?.isUnused(image.path) == true }

    private func remove(_ image: LibraryFile) async {
        do {
            let removed = try await workspace.remove(image)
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

    private func row(_ image: LibraryFile) -> some View {
        NavigationLink { ImageView(workspace: workspace, image: image) } label: {
            HStack(spacing: 12) {
                if image.isImage {
                    Picture(workspace: workspace, path: image.path, side: 200).frame(width: 64, height: 64).clipShape(.rect(cornerRadius: 6))
                        .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Color.line) }
                } else { FileMark(path: image.path).frame(width: 64, height: 64) }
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
        Page(title: image.name) { if !image.folder.isEmpty { Help(verbatim: image.folder) } } content: {
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            if !image.isImage { FileCard(workspace: workspace, path: image.path) } else { Color.surface.frame(height: 300).overlay { Picture(workspace: workspace, path: image.path, side: 1200, fills: false) }.clipShape(.rect(cornerRadius: 10))
                .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.line) }.accessibilityHidden(true) }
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
                        Button(image.isImage ? "Delete this image" : "Delete this file") { asks = true }.buttonStyle(MicaButton(kind: .danger, isWide: true)).disabled(workspace.isBusy)
                            .confirmationDialog("Delete “\(image.name)”?", isPresented: $asks, titleVisibility: .visible) {
                                Button("Delete", role: .destructive) { Task { do { try await workspace.remove(image); dismiss() } catch { failure = error.localizedDescription } } }
                            } message: { Text("It leaves the website when you publish.") }
                        Help(image.isImage ? "Nothing on the website uses this image." : "Nothing on the website uses this file.")
                    }
                }
            }
        }
        .task(id: version) { uses = try? await workspace.uses() }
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

/// The files of the website that a field takes, to choose one. Those of the document come first. A photo or a file of this iPhone can join them.
struct FilePicker: View {
    let workspace: Workspace
    /// The types that the field takes, such as `image` and `pdf`.
    let types: [String]
    /// The folder of the document in the library.
    let own: String
    /// The files that the field has already.
    let taken: Set<String>
    let choose: (LibraryFile) -> Void
    /// Puts a photo into the library, and uses it.
    let load: (Data) -> Void
    /// Puts a file into the library, and uses it.
    let open: (URL) -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var search = ""
    @State private var uses: Uses?
    @State private var item: PhotosPickerItem?
    @State private var loading: Task<Void, Never>?
    @State private var hasFailed = false
    @State private var failure: String?
    @State private var opens = false

    private var takesImages: Bool { types.contains("image") }
    private var takesFiles: Bool { types.contains { $0 != "image" } }
    private var contentTypes: [UTType] {
        types.compactMap { switch $0 { case "image": .image; case "csv": .commaSeparatedText; default: UTType(filenameExtension: $0) } }
    }

    var body: some View {
        let all = workspace.files.filter { !taken.contains($0.path) && $0.type.map(types.contains) == true }, shown = all.filter { $0.fits(search, uses) }
        let first = shown.filter { !own.isEmpty && $0.path.hasPrefix(own) }, others = shown.filter { own.isEmpty || !$0.path.hasPrefix(own) }
        Sheet {
        Page(title: takesFiles ? String(localized: "Files of the website") : String(localized: "Images of the website")) {
            if takesImages {
                PhotosPicker(selection: $item, matching: .images) {
                    HStack(spacing: 8) { if loading != nil { ProgressView() } else { Icon("plus") }; Text("Add a photo from this iPhone") }
                }
                .buttonStyle(MicaButton(isWide: true)).disabled(loading != nil)
            }
            if takesFiles { Button { opens = true } label: { Titled("plus", "Add a file from this iPhone") }.buttonStyle(MicaButton(isWide: true)).disabled(loading != nil) }
            if hasFailed { Notice(kind: .error, text: Text("Mica cannot read this photo.")) }
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            if all.count > 7 || !search.isEmpty { SearchInput(text: $search) }
            if shown.isEmpty { if workspace.knowsFiles { Nothing(title: all.isEmpty ? "Nothing here yet" : "Nothing found") } else { Waiting() } }
            if !first.isEmpty { section("For this entry", first) }
            if !others.isEmpty { section(first.isEmpty ? nil : takesFiles ? "All others" : "All other images", others) }
        }
        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } } }
        .fileImporter(isPresented: $opens, allowedContentTypes: contentTypes) { answer in
            switch answer {
            case .success(let url): open(url); dismiss()
            case .failure(let error): failure = error.localizedDescription
            }
        }
        }
        .task { await workspace.library(); uses = try? await workspace.uses() }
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

    private func pick(_ file: LibraryFile) { choose(file); dismiss() }

    /// First the images as pictures, then the other files as a list.
    private func section(_ title: LocalizedStringKey?, _ all: [LibraryFile]) -> some View {
        let images = all.filter(\.isImage), files = all.filter { !$0.isImage }
        return VStack(alignment: .leading, spacing: 8) {
            if let title { Text(title).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader) }
            if !images.isEmpty { grid(images) }
            if !files.isEmpty {
                Card {
                    ForEach(files) { file in
                        if file != files.first { Line() }
                        Button { pick(file) } label: {
                            HStack(spacing: 12) {
                                FileMark(path: file.path).frame(width: 44, height: 44)
                                VStack(alignment: .leading, spacing: 1) {
                                    Text(verbatim: file.name).text(.body).foregroundStyle(Color.ink).lineLimit(2)
                                    if let place = uses?.places(file.path).first?.title ?? (file.folder.isEmpty ? nil : file.folder) { Text(verbatim: place).text(.help).foregroundStyle(Color.inkSubtle).lineLimit(1) }
                                }
                                .multilineTextAlignment(.leading)
                            }
                        }
                        .buttonStyle(RowButton())
                    }
                }
            }
        }
    }

    private func grid(_ images: [LibraryFile]) -> some View {
        FileGrid(files: images) { image in
            Button { pick(image) } label: { FileTile(workspace: workspace, path: image.path, isImage: true) }.buttonStyle(.plain)
                .accessibilityLabel(Text(verbatim: uses?.descriptions(image.path).first ?? image.name))
        }
    }
}

private extension LibraryFile {
    /// A file name says little: the search also reads where the image is used, and its descriptions.
    func fits(_ search: String, _ uses: Uses?) -> Bool {
        guard !search.isEmpty else { return true }
        let words = [name, folder] + (uses?.places(path).map(\.title) ?? []) + (uses?.descriptions(path) ?? [])
        return words.joined(separator: " ").localizedStandardContains(search)
    }
}
