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
    /// The files that somebody chooses to delete together; nil without that.
    @State private var chosen: Set<String>?
    @State private var asks = false
    @State private var failure: String?
    @State private var picks: [PhotosPickerItem] = []
    @State private var way: Way?
    @State private var isAdding = false
    /// What came last, when it was more than one file or a file that the library had.
    @State private var news: LocalizedStringKey?
    @State private var opened: LibraryFile?
    @Environment(Shell.self) private var shell: Shell?
    @Environment(\.dynamicTypeSize) private var size
    @Namespace private var zoom

    private enum Way { case photos, camera, files }
    private func isOpen(_ one: Way) -> Binding<Bool> { Binding(get: { way == one }, set: { if !$0, way == one { way = nil } }) }

    var body: some View {
        // The list reads the files again when they change.
        let version = workspace.version
        let unused = workspace.files.filter { uses?.isUnused($0.path) == true }
        let shown = (showsUnused ? unused : workspace.files).filter { $0.fits(search, uses) }
        Group {
            if isList {
                ListPage(title: String(localized: "Media"), isLarge: true) {
                    notices
                    ForEach(shown) { row($0) }
                }
            } else {
                ScrollView {
                    VStack(spacing: 12) {
                        VStack(spacing: 12) { notices }.padding(.horizontal, 16)
                        FileGrid(files: shown) { tile($0) }
                    }
                }
                .background(Color.ground).messages()
                .navigationTitle("Media").navigationBarTitleDisplayMode(.large)
            }
        }
        .overlay { if shown.isEmpty { empty } }
        .safeAreaBar(edge: .top) {
            if showsUnused {
                HStack {
                    Text("Not used: \(unused.count)").font(.subheadline)
                    Spacer(minLength: 0)
                    Button("Show all") { showsUnused = false }.font(.subheadline.weight(.semibold))
                }.padding(.horizontal, 20).padding(.vertical, 8)
            }
        }
        .safeAreaBar(edge: .bottom) { if let chosen { deletion(chosen) } }
        .searchable(text: $search, placement: .navigationBarDrawer(displayMode: .always)).autocorrectionDisabled()
        .refreshable { _ = await workspace.update() }
        .toolbar { if chosen == nil { tools(unused.count) } else { ToolbarItem(placement: .confirmationAction) { Button("Done") { chosen = nil } } } }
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
        .navigationDestination(item: $opened) { one in
            if isList {
                ImageView(workspace: workspace, image: one)
            } else {
                ImageView(workspace: workspace, image: one).navigationTransition(.zoom(sourceID: one.path, in: zoom))
            }
        }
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

    private func remove(_ files: [LibraryFile]) {
        chosen = nil
        Task {
            var removed: [() async throws -> Void] = []
            failure = nil
            for file in files {
                do {
                    let one = try await workspace.remove(file)
                    removed.append { try await workspace.putBack(one) }
                } catch { failure = error.localizedDescription }
            }
            guard !removed.isEmpty else { return }
            let back = removed
            shell?.offer(removed.count == 1 ? String(localized: "“\(files[0].name)” deleted") : String(localized: "\(removed.count) files deleted")) {
                Task { for one in back.reversed() { try? await one() } }
            }
        }
    }

    // MARK: The parts of the page

    @ViewBuilder private var notices: some View {
        if let failure { Notice(kind: .error, text: Text(verbatim: failure)).bare() }
        if let news { Notice(kind: .success, text: Text(news)).bare() }
        if let age = workspace.age {
            Notice(kind: .warning, text: Text(verbatim: age.words)).bare()
        } else if let uses, !uses.isKnown {
            Notice(kind: .warning, text: Text("Mica cannot read a part of the content, so it does not know every use. No file can be deleted.")).bare()
        }
    }

    @ViewBuilder private var empty: some View {
        if !workspace.knowsFiles {
            Waiting()
        } else if !search.isEmpty {
            ContentUnavailableView.search(text: search)
        } else if showsUnused {
            ContentUnavailableView("The website uses all its files", systemImage: "checkmark.circle")
        } else {
            ContentUnavailableView("Nothing here yet", systemImage: "photo.on.rectangle", description: Text("The images and files that the website has"))
        }
    }

    @ToolbarContentBuilder private func tools(_ unused: Int) -> some ToolbarContent {
        ToolbarItem(placement: .topBarTrailing) {
            Menu("View", systemImage: "ellipsis") {
                Picker("View", selection: $isList) {
                    Label("Tiles", systemImage: "square.grid.2x2").tag(false)
                    Label("List", systemImage: "list.bullet").tag(true)
                }.pickerStyle(.inline).labelsHidden()
                if unused > 0 {
                    Toggle("Only files that nothing uses", systemImage: "tray", isOn: $showsUnused)
                    if workspace.age == nil {
                        Button("Choose files to delete", systemImage: "checkmark.circle") {
                            showsUnused = true
                            chosen = []
                        }
                    }
                }
            }
        }
        if workspace.age == nil {
            ToolbarSpacer(.fixed, placement: .topBarTrailing)
            ToolbarItem(placement: .topBarTrailing) {
                if isAdding {
                    ProgressView()
                } else {
                    Menu("Add", systemImage: "plus") {
                        Button("Photos from this iPhone", systemImage: "photo.on.rectangle") { way = .photos }
                        if UIImagePickerController.isSourceTypeAvailable(.camera) { Button("Take photo", systemImage: "camera") { way = .camera } }
                        Button("File from this iPhone", systemImage: "folder") { way = .files }
                    }
                }
            }
        }
    }

    private func deletion(_ paths: Set<String>) -> some View {
        Button(role: .destructive) {
            asks = true
        } label: {
            if paths.isEmpty { Text("Choose files to delete") } else { Text("Delete \(paths.count) files") }
        }
        .mainButton().tint(Color.danger).disabled(paths.isEmpty).padding(.horizontal, 20).padding(.bottom, 8)
        .confirmationDialog("Delete \(paths.count) files?", isPresented: $asks, titleVisibility: .visible) {
            Button("Delete", role: .destructive) { remove(workspace.files.filter { paths.contains($0.path) }) }
        } message: {
            Text("They leave the website when you publish.")
        }
    }

    /// A tap opens the file, or takes it into the choice.
    private func tap(_ image: LibraryFile) {
        guard var now = chosen else {
            hideKeyboard()
            opened = image
            return
        }
        guard canRemove(image) else { return }
        if now.remove(image.path) == nil { now.insert(image.path) }
        chosen = now
    }

    @ViewBuilder private func mark(_ image: LibraryFile) -> some View {
        if let chosen {
            let isOn = chosen.contains(image.path)
            Image(systemName: isOn ? "checkmark.circle.fill" : "circle").font(.title3).foregroundStyle(isOn ? Color.onMalachite : .white, Color.malachite)
                .shadow(radius: 2)
        }
    }

    private func tile(_ image: LibraryFile) -> some View {
        Button {
            tap(image)
        } label: {
            FileTile(workspace: workspace, path: image.path, isImage: image.isImage).overlay(alignment: .bottomTrailing) { mark(image).padding(6) }
        }
        .buttonStyle(.plain).matchedTransitionSource(id: image.path, in: zoom)
        .contextMenu { if canRemove(image) { Button("Delete", systemImage: "trash", role: .destructive) { remove([image]) } } }
        .accessibilityLabel(Text(verbatim: uses?.descriptions(image.path).first ?? image.name))
        .accessibilityAddTraits(chosen?.contains(image.path) == true ? .isSelected : [])
    }

    private func row(_ image: LibraryFile) -> some View {
        Button {
            tap(image)
        } label: {
            HStack(spacing: 12) {
                FileTile(workspace: workspace, path: image.path, isImage: image.isImage, isSmall: true)
                    .frame(width: 56, height: 56).clipShape(.rect(cornerRadius: 8))
                VStack(alignment: .leading, spacing: 2) {
                    Text(verbatim: image.name).foregroundStyle(Color.ink).lineLimit(size.isAccessibilitySize ? 3 : 1).truncationMode(.middle)
                    if let words = place(image) { Text(verbatim: words).font(.subheadline).foregroundStyle(Color.inkSubtle).lineLimit(1) }
                }
                Spacer(minLength: 0)
                if chosen == nil {
                    Image(systemName: "chevron.forward").font(.footnote.weight(.semibold)).foregroundStyle(.tertiary)
                } else {
                    mark(image)
                }
            }.foregroundStyle(Color.ink)
        }
        .swipeActions { if canRemove(image) { Button("Delete", systemImage: "trash") { remove([image]) }.tint(.danger) } }
    }

    private func place(_ image: LibraryFile) -> String? {
        guard let uses else { return image.folder.isEmpty ? nil : image.folder }
        let places = uses.places(image.path)
        if places.count == 1 { return places[0].title }
        if places.count > 1 { return String(localized: "Used in \(places.count) places") }
        return uses.isKnown ? String(localized: "Not used") : nil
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
