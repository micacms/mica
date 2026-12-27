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
    @State private var picks: [PhotosPickerItem] = []
    @State private var way: Way?
    @State private var isAdding = false
    /// What came last, when it was more than one file or a file that the library had.
    @State private var news: LocalizedStringKey?
    @State private var opened: LibraryFile?
    @Environment(Shell.self) private var shell: Shell?
    @Environment(\.dynamicTypeSize) private var size

    private enum Way { case photos, camera, files }
    private func isOpen(_ one: Way) -> Binding<Bool> { Binding(get: { way == one }, set: { if !$0, way == one { way = nil } }) }

    var body: some View {
        // The list reads the files again when they change.
        let version = workspace.version
        let all = workspace.files
        let unused = all.filter { uses?.isUnused($0.path) == true }
        let shown = (showsUnused ? unused : all).filter { $0.fits(search, uses) }
        Page(title: String(localized: "Media"), isLarge: true) {
            Help("The images and files that the website has")
        } content: {
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)) }
            if let news { Notice(kind: .success, text: Text(news)) }
            if let age = workspace.age {
                Notice(kind: .warning, text: Text(verbatim: age.words))
            } else if let uses, !uses.isKnown {
                Notice(kind: .warning, text: Text("Mica cannot read a part of the content, so it does not know every use. No file can be deleted."))
            }
            if all.count > 7 || !search.isEmpty { SearchInput(text: $search) }
            if showsUnused || !unused.isEmpty {
                HStack(spacing: 4) {
                    filter("All", all.count, isChosen: !showsUnused) { showsUnused = false }
                    filter("Not used", unused.count, isChosen: showsUnused) { showsUnused = true }
                }
            }
            if !isList, !shown.isEmpty {
                FileGrid(files: shown) { image in
                    NavigationLink {
                        ImageView(workspace: workspace, image: image)
                    } label: {
                        FileTile(workspace: workspace, path: image.path, isImage: image.isImage)
                    }.buttonStyle(.plain)
                        .contextMenu {
                            if canRemove(image) {
                                Button(role: .destructive) {
                                    Task { await remove(image) }
                                } label: {
                                    Label("Delete", systemImage: "trash")
                                }
                            }
                        }
                        .accessibilityLabel(Text(verbatim: uses?.descriptions(image.path).first ?? image.name))
                }
            } else if shown.isEmpty {
                if !workspace.knowsFiles { Waiting() } else if all.isEmpty { Nothing(title: "Nothing here yet") } else { Nothing(title: "Nothing found") }
            } else {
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
                Button {
                    swiped = nil
                    isList.toggle()
                } label: {
                    Image(isList ? "layout-grid" : "list")
                }.accessibilityLabel(isList ? "Show as tiles" : "Show as a list")
            }
            if workspace.age == nil {
                ToolbarItem(placement: .topBarTrailing) {
                    Menu {
                        Button {
                            way = .photos
                        } label: {
                            Label("Photos from this iPhone", systemImage: "photo.on.rectangle")
                        }
                        if UIImagePickerController.isSourceTypeAvailable(.camera) {
                            Button {
                                way = .camera
                            } label: {
                                Label("Take photo", systemImage: "camera")
                            }
                        }
                        Button {
                            way = .files
                        } label: {
                            Label("File from this iPhone", systemImage: "folder")
                        }
                    } label: {
                        if isAdding { ProgressView() } else { Image("plus") }
                    }
                    .accessibilityLabel("Add").disabled(isAdding)
                }
            }
        }
        .photosPicker(isPresented: isOpen(.photos), selection: $picks, maxSelectionCount: 20, matching: .images)
        .fileImporter(
            isPresented: isOpen(.files), allowedContentTypes: FilePicker.contentTypes(["image", "pdf", "gpx", "kml", "geojson", "zip", "csv"]),
            allowsMultipleSelection: true
        ) { answer in
            switch answer {
            case .success(let files): add(files.map { file in { try await workspace.addToLibrary(file: file) } })
            case .failure(let error): failure = error.localizedDescription
            }
        }
        .fullScreenCover(isPresented: isOpen(.camera)) {
            Camera { image in
                if let data = image.jpegData(compressionQuality: 0.95) { add([{ try await workspace.addToLibrary(photo: data, name: Self.photoName()) }]) }
            }.ignoresSafeArea()
        }
        .onChange(of: picks) { _, chosen in
            guard !chosen.isEmpty else { return }
            picks = []
            add(
                chosen.map { photo in
                    {
                        guard let data = try? await photo.loadTransferable(type: Data.self) else {
                            throw EngineError(message: String(localized: "Mica cannot read this photo."))
                        }
                        return try await workspace.addToLibrary(photo: data, name: Self.photoName())
                    }
                })
        }
        .navigationDestination(item: $opened) { ImageView(workspace: workspace, image: $0) }
        .disabled(workspace.isBusy)
        .task(id: version) {
            await workspace.library()
            uses = try? await workspace.uses()
        }
    }

    /// iOS does not tell the name of a photo, and the day says more than a number.
    static func photoName(_ day: String? = nil) -> String {
        "photo-" + (day ?? Date.now.formatted(Date.ISO8601FormatStyle(timeZone: .current).year().month().day()))
    }

    /// One after the other. One file opens at once; of more files, people see what nothing uses yet.
    private func add(_ files: [() async throws -> (path: String, isNew: Bool)]) {
        isAdding = true
        (failure, news) = (nil, nil)
        Task {
            var done: [(path: String, isNew: Bool)] = []
            for file in files { do { done.append(try await file()) } catch { failure = error.localizedDescription } }
            let all = await workspace.library()
            let new = done.count(where: \.isNew)
            isAdding = false
            if new < done.count {
                news = done.count == 1 ? "The website has this file already." : "\(new) added. The website had the others already."
            } else if new > 1 {
                news = "\(new) added"
                search = ""
                showsUnused = true
            }
            if files.count == 1, let one = done.first { opened = all.first { $0.path == one.path } }
        }
    }

    private func canRemove(_ image: LibraryFile) -> Bool { workspace.age == nil && uses?.isUnused(image.path) == true }

    private func remove(_ image: LibraryFile) async {
        do {
            let removed = try await workspace.remove(image)
            failure = nil
            shell?.offer(String(localized: "“\(image.name)” deleted")) { Task { try? await workspace.putBack(removed) } }
        } catch { failure = error.localizedDescription }
    }

    private func filter(_ title: LocalizedStringKey, _ count: Int, isChosen: Bool, _ choose: @escaping () -> Void) -> some View {
        Button {
            hideKeyboard()
            swiped = nil
            choose()
        } label: {
            HStack(spacing: 6) {
                Text(title)
                Text(verbatim: "\(count)").monospacedDigit()
            }
            .text(.label).foregroundStyle(isChosen ? Color.onMalachite : .ink)
            .padding(.horizontal, 12).frame(minHeight: 32).background(isChosen ? Color.malachite : .clear, in: .capsule)
            .frame(minHeight: 44).contentShape(.rect)
        }
        .accessibilityAddTraits(isChosen ? .isSelected : [])
    }

    private func row(_ image: LibraryFile) -> some View {
        NavigationLink {
            ImageView(workspace: workspace, image: image)
        } label: {
            HStack(spacing: 12) {
                if image.isImage {
                    Picture(workspace: workspace, path: image.path, side: 200).frame(width: 64, height: 64).clipShape(.rect(cornerRadius: 6))
                        .overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Color.line) }
                } else {
                    FileMark(path: image.path).frame(width: 64, height: 64)
                }
                VStack(alignment: .leading, spacing: 1) {
                    Text(verbatim: image.name).text(.body).foregroundStyle(Color.ink).lineLimit(size.isAccessibilitySize ? 3 : 1).truncationMode(.middle)
                    if !image.folder.isEmpty, uses?.places(image.path).isEmpty != false {
                        Text(verbatim: image.folder).text(.help).foregroundStyle(Color.inkSubtle).lineLimit(1)
                    }
                    if let uses {
                        let places = uses.places(image.path)
                        if places.count == 1 {
                            Text(verbatim: places[0].title).text(.help).foregroundStyle(Color.inkMuted).lineLimit(1)
                        } else if places.count > 1 {
                            Text("Used in \(places.count) places").text(.help).foregroundStyle(Color.inkMuted)
                        } else if uses.isKnown {
                            Text("Not used").text(.help).foregroundStyle(Color.inkMuted)
                        }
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

extension LibraryFile {
    /// A file name says little: the search also reads where the image is used, and its descriptions.
    func fits(_ search: String, _ uses: Uses?) -> Bool {
        guard !search.isEmpty else { return true }
        let words = [name, folder] + (uses?.places(path).map(\.title) ?? []) + (uses?.descriptions(path) ?? [])
        return words.joined(separator: " ").localizedStandardContains(search)
    }
}
