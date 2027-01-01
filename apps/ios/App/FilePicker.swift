import MicaContent
import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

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
    static func contentTypes(_ types: [String]) -> [UTType] {
        types.compactMap {
            switch $0 {
            case "image": .image
            case "csv": .commaSeparatedText
            default: UTType(filenameExtension: $0)
            }
        }
    }

    var body: some View {
        let all = workspace.files.filter { !taken.contains($0.path) && $0.type.map(types.contains) == true }
        let shown = all.filter { $0.fits(search, uses) }
        let first = shown.filter { !own.isEmpty && $0.path.hasPrefix(own) }
        let others = shown.filter { own.isEmpty || !$0.path.hasPrefix(own) }
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if hasFailed { Notice(kind: .error, text: Text("Mica cannot read this photo.")).padding(.horizontal, 16) }
                    if let failure { Notice(kind: .error, text: Text(verbatim: failure)).padding(.horizontal, 16) }
                    if !first.isEmpty { section("For this entry", first) }
                    if !others.isEmpty { section(first.isEmpty ? nil : takesFiles ? "All others" : "All other images", others) }
                }
            }
            .background(Color.ground)
            .overlay {
                if shown.isEmpty {
                    if !workspace.knowsFiles {
                        Waiting()
                    } else if !search.isEmpty {
                        ContentUnavailableView.search(text: search)
                    } else {
                        ContentUnavailableView("Nothing here yet", systemImage: "photo.on.rectangle")
                    }
                }
            }
            .safeAreaBar(edge: .bottom) {
                VStack(spacing: 8) {
                    if takesImages {
                        PhotosPicker(selection: $item, matching: .images) { [isBusy = loading != nil] in
                            Label {
                                Text("Add a photo from this iPhone")
                            } icon: {
                                if isBusy { ProgressView() } else { Image(systemName: "photo.badge.plus") }
                            }
                        }
                    }
                    if takesFiles { Button("Add a file from this iPhone", systemImage: "doc.badge.plus") { opens = true } }
                }
                .buttonStyle(.glass).buttonSizing(.flexible).controlSize(.large).disabled(loading != nil).padding(.horizontal, 20).padding(.bottom, 8)
            }
            .searchable(text: $search, placement: .navigationBarDrawer(displayMode: all.count > 7 ? .always : .automatic)).autocorrectionDisabled()
            .navigationTitle(takesFiles ? "Files of the website" : "Images of the website").navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel", role: .cancel) { dismiss() } } }
            .fileImporter(isPresented: $opens, allowedContentTypes: Self.contentTypes(types)) { answer in
                switch answer {
                case .success(let url):
                    open(url)
                    dismiss()
                case .failure(let error): failure = error.localizedDescription
                }
            }
        }.tint(Color.malachite)
            .task {
                await workspace.library()
                uses = try? await workspace.uses()
            }
            .onChange(of: item) { _, chosen in
                guard let chosen else { return }
                item = nil
                hasFailed = false
                loading = Task {
                    // A photo in iCloud needs the network, and a person can go on before it is here.
                    let data = try? await chosen.loadTransferable(type: Data.self)
                    guard !Task.isCancelled else { return }
                    if let data {
                        load(data)
                        dismiss()
                    } else {
                        hasFailed = true
                    }
                    loading = nil
                }
            }
            .onDisappear { loading?.cancel() }
    }

    private func pick(_ file: LibraryFile) {
        choose(file)
        dismiss()
    }

    /// First the images as pictures, then the other files as a list.
    private func section(_ title: LocalizedStringKey?, _ all: [LibraryFile]) -> some View {
        let images = all.filter(\.isImage)
        let files = all.filter { !$0.isImage }
        return VStack(alignment: .leading, spacing: 8) {
            if let title { Text(title).font(.headline).foregroundStyle(Color.inkSubtle).padding(.horizontal, 20).accessibilityAddTraits(.isHeader) }
            if !images.isEmpty {
                FileGrid(files: images) { image in
                    Button {
                        pick(image)
                    } label: {
                        FileTile(workspace: workspace, path: image.path, isImage: true)
                    }.buttonStyle(.plain).accessibilityLabel(Text(verbatim: uses?.descriptions(image.path).first ?? image.name))
                }
            }
            if !files.isEmpty {
                VStack(spacing: 0) {
                    ForEach(files) { file in
                        if file != files.first { Divider().padding(.leading, 72) }
                        Button {
                            pick(file)
                        } label: {
                            HStack(spacing: 12) {
                                FileMark(path: file.path).frame(width: 44, height: 44)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text(verbatim: file.name).foregroundStyle(Color.ink).lineLimit(2)
                                    if let place = uses?.places(file.path).first?.title ?? (file.folder.isEmpty ? nil : file.folder) {
                                        Text(verbatim: place).font(.subheadline).foregroundStyle(Color.inkSubtle).lineLimit(1)
                                    }
                                }
                                Spacer(minLength: 0)
                            }.multilineTextAlignment(.leading).padding(.horizontal, 16).padding(.vertical, 8).contentShape(.rect)
                        }.buttonStyle(.plain)
                    }
                }.background(Color.surface, in: .rect(cornerRadius: 26)).padding(.horizontal, 16)
            }
        }
    }
}
