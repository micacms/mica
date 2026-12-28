import MicaContent
import QuickLook
import SwiftUI

/// The files of a media field. One file is a row with its description, and several are tiles. What people seldom do is on the page of the file.
struct PhotosInput: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    @Environment(Opener.self) private var opener: Opener?
    @Environment(\.dynamicTypeSize) private var size
    @ScaledMetric private var side = 64.0

    var body: some View {
        let files = node.files ?? []
        VStack(alignment: .leading, spacing: 8) {
            if files.isEmpty {
                if node.locked { Text("None").foregroundStyle(Color.placeholder) } else { AddFile(workspace: workspace, editor: editor, node: node) }
            } else if node.multiple == true {
                Album(workspace: workspace, editor: editor, node: node, label: label, isShort: true)
            } else {
                one(files[0])
            }
            if let problem = editor.fileProblem, problem.place.hasPrefix(node.id + "/") { Issue(text: problem.text) }
        }
    }

    private func one(_ file: Node.File) -> some View {
        let layout = size.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12)) : AnyLayout(HStackLayout(spacing: 12))
        return layout {
            Button {
                hideKeyboard()
                opener?.screen = .file(field: node.id, label: label, index: 0)
            } label: {
                FileTile(workspace: workspace, path: file.path, isImage: file.isImage, url: file.url, isSmall: true)
                    .frame(width: min(side, 96), height: min(side, 96))
                    .overlay {
                        if editor.loading.contains(Editor.place(node, 0)) {
                            Color.surface.opacity(0.7)
                            ProgressView()
                        }
                    }
                    .clipShape(.rect(cornerRadius: 10))
            }
            .buttonStyle(.borderless).accessibilityLabel(Text(verbatim: file.alt.isEmpty ? label : file.alt)).accessibilityHint(
                "Shows the file, and what you can do with it")
            if node.alt != nil {
                DescriptionInput(workspace: workspace, editor: editor, node: node, index: 0)
            } else {
                Text(verbatim: file.name).lineLimit(2).truncationMode(.middle)
            }
        }
    }
}

extension Node.File {
    fileprivate var name: String { ((path ?? url ?? "") as NSString).lastPathComponent }
}

/// The tiles of a field with several files. In the form, a large album shows its start, and a tile for the others.
private struct Album: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    let isShort: Bool
    @Environment(Opener.self) private var opener: Opener?
    @Environment(Shell.self) private var shell: Shell?

    private struct One: Identifiable { let id: String, file: Node.File }
    /// A file can be in the list twice when somebody wrote it by hand.
    private var all: [One] {
        var seen: [String: Int] = [:]
        return (node.files ?? []).map { file in
            let name = file.path ?? file.url ?? ""
            seen[name, default: 0] += 1
            return One(id: "\(name) \(seen[name]!)", file: file)
        }
    }

    var body: some View {
        let all = all
        let canAdd = node.canAdd == true && !node.locked
        let most = canAdd ? 8 : 9
        let shown = isShort && all.count > most ? Array(all.prefix(most - 1)) : all
        let missing = node.alt == nil ? 0 : all.count { $0.file.alt.isEmpty }
        VStack(alignment: .leading, spacing: 8) {
            Tiles(
                items: shown, name: { name($0) }, open: { opener?.screen = .file(field: node.id, label: label, index: $0) },
                move: node.locked ? nil : { move($0, $1) }
            ) { one, index in
                FileTile(workspace: workspace, path: one.file.path, isImage: one.file.isImage, url: one.file.url)
                    .overlay(alignment: .bottomTrailing) {
                        if one.file.issue != nil || node.alt == "required" && one.file.alt.isEmpty {
                            Image(systemName: "exclamationmark.circle.fill").foregroundStyle(Color.surface, Color.danger).padding(5)
                        }
                    }
                    .overlay {
                        if editor.loading.contains(Editor.place(node, index)) {
                            Color.ground.opacity(0.7)
                            ProgressView()
                        }
                    }
                    .clipShape(.rect(cornerRadius: 6))
            } end: {
                if shown.count < all.count {
                    Button {
                        hideKeyboard()
                        opener?.screen = .files(field: node.id, label: label)
                    } label: {
                        let next = all[shown.count].file
                        FileTile(workspace: workspace, path: next.path, isImage: next.isImage, url: next.url)
                            .overlay {
                                Color.black.opacity(0.55)
                                Text(verbatim: "+\(all.count - shown.count)").font(.title2.weight(.semibold)).foregroundStyle(.white)
                            }
                            .clipShape(.rect(cornerRadius: 6))
                    }
                    .buttonStyle(.borderless).accessibilityLabel("Show all \(all.count)")
                }
                if canAdd { AddFile(workspace: workspace, editor: editor, node: node, isTile: true) }
            }
            if missing > 0 { Help("Without a description: \(missing)") }
            if !node.locked, all.count > 1 { Help(node.takesFiles ? "Hold a file and drag it to its place." : "Hold an image and drag it to its place.") }
        }
    }

    private func move(_ from: Int, _ to: Int) {
        let title = name(from)
        let back = editor.moveRow(node, from: from, to: to > from ? to + 1 : to)
        let shape = editor.shape
        shell?.offer(String(localized: "“\(title)” moved"), while: { [weak editor] in editor?.shape == shape }, back)
    }

    private func name(_ index: Int) -> String {
        guard let file = node.files?[index] else { return "" }
        return file.alt.isEmpty ? file.name : file.alt
    }
}

/// A large album on a page of its own.
struct AlbumScreen: View {
    let workspace: Workspace
    let editor: Editor
    let id: String
    let label: String

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                if let node = editor.node(id) {
                    Album(workspace: workspace, editor: editor, node: node, label: label, isShort: false)
                    if let problem = editor.fileProblem, problem.place.hasPrefix(id + "/") { Issue(text: problem.text) }
                }
            }.padding(16)
        }
        .background(Color.ground).messages().opens(workspace, editor, .constant(nil))
        .navigationTitle(label).navigationBarTitleDisplayMode(.inline)
    }
}

/// One file of a field, large. A swipe shows the next one.
struct FileScreen: View {
    let workspace: Workspace
    let editor: Editor
    let id: String
    let label: String
    /// The one that is on the screen now. The description must belong to what people see.
    @State private var shown: Int
    @State private var chooses = false
    @State private var shoots = false
    @Environment(\.dismiss) private var dismiss
    @Environment(Shell.self) private var shell: Shell?

    init(workspace: Workspace, editor: Editor, id: String, label: String, index: Int) {
        (self.workspace, self.editor, self.id, self.label) = (workspace, editor, id, label)
        _shown = State(initialValue: index)
    }

    var body: some View {
        let node = editor.node(id)
        let files = node?.files ?? []
        let index = min(max(0, shown), max(0, files.count - 1))
        ListPage(title: label) {
            if let node, files.indices.contains(index) {
                Section {
                    TabView(selection: $shown) {
                        ForEach(files.indices, id: \.self) { FileFrame(workspace: workspace, file: files[$0]).tag($0) }
                    }
                    .tabViewStyle(.page(indexDisplayMode: .never)).frame(height: files.contains(where: \.isImage) ? 320 : 88).bare()
                }
                if node.alt != nil { Section { DescriptionInput(workspace: workspace, editor: editor, node: node, index: index).id(index) } }
                if let problem = editor.fileProblem, problem.place == Editor.place(node, index) { Issue(text: problem.text) }
                if !node.locked { actions(node, index) }
            }
        }
        .navigationSubtitle(files.count > 1 ? Text("\(index + 1) of \(files.count)") : Text(verbatim: ""))
        .modifier(TakesFile(workspace: workspace, editor: editor, id: id, index: index, chooses: $chooses, shoots: $shoots))
        .toolbar { KeyboardBar() }
    }

    private func actions(_ node: Node, _ index: Int) -> some View {
        let works = editor.loading.contains(Editor.place(node, index))
        return Section {
            Button {
                hideKeyboard()
                chooses = true
            } label: {
                Label {
                    Text(node.takesFiles ? "Choose another file" : "Choose another image")
                } icon: {
                    if works { ProgressView() } else { Image(systemName: node.takesFiles ? "folder" : "photo") }
                }
            }
            if node.hasCamera {
                Button("Take photo", systemImage: "camera") {
                    hideKeyboard()
                    shoots = true
                }
            }
            if !node.required || node.multiple == true {
                Button("Remove", systemImage: "trash", role: .destructive) {
                    hideKeyboard()
                    remove(node, index)
                }.foregroundStyle(Color.danger)
            }
        }.disabled(works)
    }

    /// The next file takes the place, as in the Photos app.
    private func remove(_ node: Node, _ index: Int) {
        let left = (node.files?.count ?? 0) - 1
        let back = editor.removeFile(node, index)
        let shape = editor.shape
        shell?.offer(
            node.files?[index].isImage == false ? String(localized: "File removed") : String(localized: "Photo removed"),
            while: { [weak editor] in editor?.shape == shape }, back)
        if left == 0 { dismiss() }
    }
}

/// A file as large as its place: the picture, or the row of another file.
private struct FileFrame: View {
    let workspace: Workspace
    let file: Node.File
    var body: some View {
        if let path = file.path {
            if file.isImage {
                Zoomable(workspace: workspace, path: path) { frame { Picture(workspace: workspace, path: path, side: 1200, fills: false) } }
            } else {
                FileCard(workspace: workspace, path: path).id(path)
            }
        } else if !file.isImage {
            Label(file.url ?? "", systemImage: "doc").lineLimit(2)
        } else if let url = file.url.flatMap(URL.init) {
            frame {
                AsyncImage(url: url) {
                    $0.resizable().scaledToFit()
                } placeholder: {
                    ProgressView()
                }
            }
        }
    }

    private func frame(@ViewBuilder _ content: () -> some View) -> some View { Color.clear.overlay(content: content).clipShape(.rect(cornerRadius: 10)) }
}

/// What the file shows, for people who cannot see it.
private struct DescriptionInput: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let index: Int
    /// The descriptions that the file has in other places.
    @State private var others: [String] = []

    var body: some View {
        if let file = node.files.flatMap({ index < $0.count ? $0[index] : nil }) {
            let name = file.isImage ? String(localized: "What the photo shows") : String(localized: "What the file is about")
            let empty = node.alt == "required" ? String(localized: "Required") : file.isImage ? String(localized: "For people who cannot see it") : ""
            Field(label: name, issue: file.issue, isTyped: true) {
                TextInput(text: Binding(get: { file.alt }, set: { editor.setAlt(node, index, $0) }), label: name, prompt: empty, isLine: true)
                if editor.suggested.contains(Editor.place(node, index)) { SuggestionHint() }
                if file.alt.isEmpty, file.isImage, let path = file.path {
                    DescribeButton(workspace: workspace, editor: editor, node: node, index: index, path: path).id(path)
                }
                if file.alt.isEmpty, !others.isEmpty {
                    Menu("Text from another place", systemImage: "text.quote") {
                        ForEach(others.prefix(5), id: \.self) { text in Button(text) { editor.setAlt(node, index, text) } }
                    }.font(.subheadline)
                }
            }
            .disabled(node.locked)
            .task(id: file.alt.isEmpty ? file.path : nil) {
                guard file.alt.isEmpty, let path = file.path else {
                    others = []
                    return
                }
                others = (try? await workspace.uses())?.descriptions(path) ?? []
            }
        }
    }
}

extension Node {
    @MainActor fileprivate var hasCamera: Bool { takesImages && UIImagePickerController.isSourceTypeAvailable(.camera) }
}

/// The two ways to a file for one place of a field: the library, or the camera.
private struct TakesFile: ViewModifier {
    let workspace: Workspace
    let editor: Editor
    /// The path of the field.
    let id: String
    let index: Int
    @Binding var chooses: Bool
    @Binding var shoots: Bool

    func body(content: Content) -> some View {
        content
            .sheet(isPresented: $chooses) {
                if let node = editor.node(id) {
                    FilePicker(workspace: workspace, types: node.types ?? [], own: editor.ownFolder, taken: Set(node.files?.compactMap(\.path) ?? [])) {
                        editor.setFile(node, index, $0.path)
                    } load: { photo in
                        Task { await editor.setPhoto(node, index, photo) }
                    } open: { url in
                        Task { await editor.addFile(node, index, from: url) }
                    }
                }
            }
            .fullScreenCover(isPresented: $shoots) {
                Camera { image in
                    if let node = editor.node(id), let data = image.jpegData(compressionQuality: 0.95) { Task { await editor.setPhoto(node, index, data) } }
                }.ignoresSafeArea()
            }
    }
}

/// Adds a file at the end of a field.
private struct AddFile: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    var isTile = false
    @State private var chooses = false
    @State private var shoots = false

    var body: some View {
        let index = node.files?.count ?? 0
        let works = editor.loading.contains(Editor.place(node, index))
        let choose: LocalizedStringKey = !node.takesFiles ? "Choose image" : node.takesImages ? "Choose image or file" : "Choose file"
        let icon = node.takesImages ? "photo.badge.plus" : "doc.badge.plus"
        Group {
            if node.hasCamera {
                Menu {
                    Button(choose, systemImage: node.takesFiles ? "folder" : "photo.on.rectangle") { chooses = true }
                    Button("Take photo", systemImage: "camera") { shoots = true }
                } label: {
                    label(node.takesFiles ? "Add an image or a file" : "Add an image", icon, works)
                }
            } else {
                Button {
                    hideKeyboard()
                    chooses = true
                } label: {
                    label(choose, icon, works)
                }
            }
        }
        .buttonStyle(.borderless).disabled(works)
        .modifier(TakesFile(workspace: workspace, editor: editor, id: node.id, index: index, chooses: $chooses, shoots: $shoots))
    }

    @ViewBuilder private func label(_ text: LocalizedStringKey, _ icon: String, _ works: Bool) -> some View {
        if isTile {
            Color.ground.aspectRatio(1, contentMode: .fit).overlay { if works { ProgressView() } else { Image(systemName: "plus").font(.title2) } }
                .clipShape(.rect(cornerRadius: 6)).contentShape(.rect).accessibilityLabel("Add")
        } else {
            HStack(spacing: 12) {
                if works { ProgressView() } else { Image(systemName: icon) }
                Text(works ? "Loading…" : text)
            }.frame(maxWidth: .infinity, minHeight: 28, alignment: .leading).contentShape(.rect)
        }
    }
}
