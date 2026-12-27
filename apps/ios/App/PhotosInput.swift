import MicaContent
import QuickLook
import SwiftUI

/// The files of a media field. One file is a row with its description, and several are tiles. What people seldom do is on the screen of the file.
struct PhotosInput: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String

    var body: some View {
        let files = node.files ?? []
        VStack(alignment: .leading, spacing: 8) {
            if files.isEmpty {
                if !node.locked { FileSources(workspace: workspace, editor: editor, node: node, index: 0) }
            } else if node.multiple == true {
                Album(workspace: workspace, editor: editor, node: node, label: label, isShort: true)
            } else if files[0].isImage {
                one(files[0])
            } else {
                // The row of a file shows the file itself, so its actions stand below.
                VStack(alignment: .leading, spacing: 12) {
                    FileFrame(workspace: workspace, file: files[0])
                    if node.alt != nil { DescriptionInput(workspace: workspace, editor: editor, node: node, index: 0) }
                    if !node.locked { FileSources(workspace: workspace, editor: editor, node: node, index: 0) }
                }
            }
            if let problem = editor.fileProblem, problem.place.hasPrefix(node.id + "/") { Issue(text: problem.text) }
        }
    }

    private func one(_ file: Node.File) -> some View {
        let side: CGFloat = 96
        return HStack(alignment: .top, spacing: 12) {
            NavigationLink {
                FileScreen(workspace: workspace, editor: editor, id: node.id, label: label, index: 0)
            } label: {
                FileTile(workspace: workspace, path: file.path, isImage: true, url: file.url).frame(width: side, height: side)
                    .overlay {
                        if editor.loading.contains(Editor.place(node, 0)) {
                            Color.ground.opacity(0.7)
                            ProgressView()
                        }
                    }
                    .clipShape(.rect(cornerRadius: 10)).overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.line) }
            }
            .buttonStyle(.plain).accessibilityLabel(Text(verbatim: file.alt.isEmpty ? label : file.alt)).accessibilityHint(
                "Shows the photo, and what you can do with it")
            if node.alt != nil {
                DescriptionInput(workspace: workspace, editor: editor, node: node, index: 0)
            } else {
                Text(verbatim: ((file.path ?? file.url ?? "") as NSString).lastPathComponent).text(.help).foregroundStyle(Color.inkMuted).lineLimit(2)
                    .truncationMode(.middle).frame(minHeight: side)
            }
        }
    }
}

/// The tiles of a field with several files. In the form, a large album shows its start, and a tile for the others.
private struct Album: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    let isShort: Bool
    @State private var opened: Int?
    @State private var opensAll = false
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
            Tiles(items: shown, name: { name($0) }, open: { opened = $0 }, move: node.locked ? nil : { move($0, $1) }) { one, index in
                FileTile(workspace: workspace, path: one.file.path, isImage: one.file.isImage, url: one.file.url)
                    .overlay(alignment: .bottomTrailing) {
                        if one.file.issue != nil || node.alt == "required" && one.file.alt.isEmpty {
                            Icon("circle-alert", 16).foregroundStyle(Color.danger).padding(3).background(Color.surface, in: .circle).padding(4)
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
                        opensAll = true
                    } label: {
                        let next = all[shown.count].file
                        FileTile(workspace: workspace, path: next.path, isImage: next.isImage, url: next.url)
                            .overlay {
                                Color.black.opacity(0.55)
                                Text(verbatim: "+\(all.count - shown.count)").text(.title).foregroundStyle(.white)
                            }
                            .clipShape(.rect(cornerRadius: 6))
                    }
                    .buttonStyle(.plain).accessibilityLabel("Show all \(all.count)")
                }
                if canAdd { FileSources(workspace: workspace, editor: editor, node: node, index: all.count, isTile: true) }
            }
            if missing > 0 { Help("Without a description: \(missing)") }
            if !node.locked, all.count > 1 { Help(node.takesFiles ? "Hold a file and drag it to its place." : "Hold an image and drag it to its place.") }
        }
        .navigationDestination(isPresented: Binding(get: { opened != nil }, set: { if !$0 { opened = nil } })) {
            FileScreen(workspace: workspace, editor: editor, id: node.id, label: label, index: opened ?? 0)
        }
        .navigationDestination(isPresented: $opensAll) { AlbumScreen(workspace: workspace, editor: editor, id: node.id, label: label) }
    }

    private func move(_ from: Int, _ to: Int) {
        let title = name(from)
        let back = editor.moveRow(node, from: from, to: to > from ? to + 1 : to)
        let shape = editor.shape
        shell?.offer(String(localized: "“\(title)” moved"), while: { [weak editor] in editor?.shape == shape }, back)
    }

    private func name(_ index: Int) -> String {
        guard let file = node.files?[index] else { return "" }
        return file.alt.isEmpty ? ((file.path ?? file.url ?? "") as NSString).lastPathComponent : file.alt
    }
}

/// A large album on a screen of its own.
private struct AlbumScreen: View {
    let workspace: Workspace
    let editor: Editor
    let id: String
    let label: String

    var body: some View {
        Page(title: label) {
            if let node = editor.node(id) {
                Album(workspace: workspace, editor: editor, node: node, label: label, isShort: false)
                if let problem = editor.fileProblem, problem.place.hasPrefix(id + "/") { Issue(text: problem.text) }
            }
        }
    }
}

/// One file of a field, large. A swipe shows the next one.
private struct FileScreen: View {
    let workspace: Workspace
    let editor: Editor
    let id: String
    let label: String
    /// Where the pictures start, and the one that is on the screen now. The description must belong to what people see.
    @State private var position: Int?
    @State private var shown: Int
    @State private var width: CGFloat = 0
    @Environment(\.dismiss) private var dismiss
    @Environment(Shell.self) private var shell: Shell?

    init(workspace: Workspace, editor: Editor, id: String, label: String, index: Int) {
        (self.workspace, self.editor, self.id, self.label) = (workspace, editor, id, label)
        _position = State(initialValue: index)
        _shown = State(initialValue: index)
    }

    var body: some View {
        let node = editor.node(id)
        let files = node?.files ?? []
        let index = min(max(0, shown), max(0, files.count - 1))
        Page(title: files.count > 1 ? String(localized: "\(index + 1) of \(files.count)") : label) {
            if let node, files.indices.contains(index) {
                ScrollView(.horizontal) {
                    LazyHStack(spacing: 0) {
                        ForEach(files.indices, id: \.self) {
                            FileFrame(workspace: workspace, file: files[$0]).padding(.horizontal, 16).containerRelativeFrame(.horizontal)
                        }
                    }
                    .scrollTargetLayout()
                    .onGeometryChange(for: CGFloat.self) {
                        -$0.frame(in: .scrollView).minX
                    } action: {
                        if width > 0 { shown = Int(($0 / width).rounded()) }
                    }
                }
                .onGeometryChange(for: CGFloat.self) {
                    $0.size.width
                } action: {
                    width = $0
                }
                .scrollTargetBehavior(.paging).scrollPosition(id: $position).scrollIndicators(.hidden).scrollDisabled(files.count < 2)
                .frame(height: files.contains(where: \.isImage) ? UIScreen.main.bounds.height * 0.42 : 72).padding(.horizontal, -16)
                if node.alt != nil { DescriptionInput(workspace: workspace, editor: editor, node: node, index: index).id(index) }
                if let problem = editor.fileProblem, problem.place == Editor.place(node, index) { Issue(text: problem.text) }
                if !node.locked { FileSources(workspace: workspace, editor: editor, node: node, index: index) { remove(node, index) } }
            }
        }
        .toolbar { KeyboardBar() }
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
            Titled("file", verbatim: file.url ?? "").text(.body).foregroundStyle(Color.ink).lineLimit(2)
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
            Field(label: name, required: node.alt == "required", issue: file.issue) {
                TextInput(
                    text: Binding(get: { file.alt }, set: { editor.setAlt(node, index, $0) }), label: name,
                    prompt: file.isImage ? String(localized: "For people who cannot see it") : "", isWrong: file.issue != nil, isLine: true)
                if editor.suggested.contains(Editor.place(node, index)) { SuggestionHint() }
                if file.alt.isEmpty, file.isImage, let path = file.path {
                    DescribeButton(workspace: workspace, editor: editor, node: node, index: index, path: path).id(path)
                }
                if file.alt.isEmpty, !others.isEmpty {
                    Help("Text from another place:")
                    ForEach(others.prefix(3), id: \.self) { text in
                        Button {
                            editor.setAlt(node, index, text)
                        } label: {
                            Text(verbatim: "“\(text)”").multilineTextAlignment(.leading)
                        }
                        .text(.label).foregroundStyle(Color.malachite).frame(minHeight: 44)
                    }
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

/// The two ways to a file for one place of a field: the library, or the camera.
private struct FileSources: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let index: Int
    var isTile = false
    /// On the screen of the file, everything that people can do with it is a list.
    var remove: (() -> Void)?
    @State private var shoots = false
    @State private var chooses = false
    @Environment(Shell.self) private var shell: Shell?

    private var works: Bool { editor.loading.contains(Editor.place(node, index)) }
    private var hasCamera: Bool { node.takesImages && UIImagePickerController.isSourceTypeAvailable(.camera) }
    private var hasFile: Bool { index < node.files?.count ?? 0 }

    var body: some View {
        Group {
            if isTile {
                if hasCamera {
                    Menu {
                        Button {
                            chooses = true
                        } label: {
                            Label(node.takesFiles ? "Choose image or file" : "Choose image", systemImage: "photo")
                        }
                        Button {
                            shoots = true
                        } label: {
                            Label("Take photo", systemImage: "camera")
                        }
                    } label: {
                        plus
                    }
                } else {
                    Button {
                        hideKeyboard()
                        chooses = true
                    } label: {
                        plus
                    }
                }
            } else if let remove {
                Card {
                    Button {
                        hideKeyboard()
                        chooses = true
                    } label: {
                        if works {
                            ProgressView()
                        } else if !node.takesFiles {
                            Titled("image", "Choose another image")
                        } else {
                            Titled("files", "Choose another file")
                        }
                    }.buttonStyle(RowButton())
                    if hasCamera {
                        Line()
                        Button {
                            hideKeyboard()
                            shoots = true
                        } label: {
                            Titled("camera", "Take photo")
                        }.buttonStyle(RowButton())
                    }
                    if !node.required || node.multiple == true {
                        Line()
                        Button(role: .destructive) {
                            hideKeyboard()
                            remove()
                        } label: {
                            Titled("trash", "Remove").foregroundStyle(Color.danger)
                        }.buttonStyle(RowButton())
                    }
                }
                .text(.body).foregroundStyle(Color.ink)
            } else {
                Flow(gap: 8) {
                    Button {
                        hideKeyboard()
                        chooses = true
                    } label: {
                        if !node.takesFiles {
                            Titled("image", "Choose image")
                        } else if node.takesImages {
                            Titled("files", "Choose image or file")
                        } else {
                            Titled("file", "Choose file")
                        }
                    }.buttonStyle(MicaButton())
                    if hasCamera {
                        Button {
                            hideKeyboard()
                            shoots = true
                        } label: {
                            Titled("camera", "Take photo")
                        }.buttonStyle(MicaButton())
                    }
                    if hasFile, !node.required || node.multiple == true {
                        Button {
                            take()
                        } label: {
                            Titled("trash", "Remove")
                        }.buttonStyle(MicaButton(kind: .ghost))
                    }
                    if works { ProgressView().frame(width: 44, height: 44) }
                }
            }
        }
        .disabled(works)
        .sheet(isPresented: $chooses) {
            FilePicker(workspace: workspace, types: node.types ?? [], own: editor.ownFolder, taken: Set(node.files?.compactMap(\.path) ?? [])) { file in
                editor.setFile(node, index, file.path)
            } load: {
                use($0)
            } open: { url in
                Task { await editor.addFile(node, index, from: url) }
            }
        }
        .fullScreenCover(isPresented: $shoots) {
            Camera { image in if let data = image.jpegData(compressionQuality: 0.95) { use(data) } }.ignoresSafeArea()
        }
    }

    private var plus: some View {
        Color.surface.aspectRatio(1, contentMode: .fit).overlay { if works { ProgressView() } else { Icon("plus", 24).foregroundStyle(Color.ink) } }
            .clipShape(.rect(cornerRadius: 6)).overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Color.lineStrong) }.contentShape(.rect)
            .accessibilityLabel("Add")
    }

    private func take() {
        let back = editor.removeFile(node, index)
        let shape = editor.shape
        shell?.offer(String(localized: "File removed"), while: { [weak editor] in editor?.shape == shape }, back)
    }

    private func use(_ photo: Data) { Task { await editor.setPhoto(node, index, photo) } }
}

/// A file that is not an image: its name, its type and its size. A tap shows it.
struct FileCard: View {
    let workspace: Workspace
    let path: String
    @State private var shown: URL?
    @State private var loads = false
    @State private var hasFailed = false
    /// The last tap on any file: only that one opens.
    private static var last = 0

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                hideKeyboard()
                loads = true
                hasFailed = false
                Self.last += 1
                let mine = Self.last
                Task {
                    let copy = await workspace.preview(path)
                    loads = false
                    hasFailed = copy == nil
                    if mine == Self.last { shown = copy }
                }
            } label: {
                HStack(spacing: 12) {
                    FileMark(path: path).frame(width: 44, height: 44)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(verbatim: (path as NSString).lastPathComponent).text(.body).foregroundStyle(Color.ink).lineLimit(2)
                        if let size = workspace.size(path) {
                            Text(verbatim: size.formatted(.byteCount(style: .file).locale(Speech.shared.locale))).text(.help).foregroundStyle(Color.inkSubtle)
                        }
                    }
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    if loads { ProgressView() } else { Chevron() }
                }
                .inputFrame()
            }
            .buttonStyle(.plain).disabled(loads).accessibilityHint("Shows the file")
            if hasFailed { Issue(text: String(localized: "The file is not on this phone yet. Try again when you have a connection.")) }
        }
        .quickLookPreview($shown)
        .onChange(of: shown) { old, new in if new == nil, let old { try? FileManager.default.removeItem(at: old) } }
    }
}

/// A file that is not an image, in the place where an image has its picture.
struct FileMark: View {
    let path: String
    var body: some View {
        VStack(spacing: 2) {
            Icon("file", 20)
            Text(verbatim: (path as NSString).pathExtension.uppercased()).font(.system(size: 10, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.6)
        }
        .foregroundStyle(Color.inkMuted).padding(2).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.ground)
        .clipShape(.rect(cornerRadius: 6)).overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Color.line) }.accessibilityHidden(true)
    }
}

struct Camera: UIViewControllerRepresentable {
    let take: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let camera = UIImagePickerController()
        camera.sourceType = .camera
        camera.delegate = context.coordinator
        return camera
    }
    func updateUIViewController(_ camera: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        private let camera: Camera
        init(_ camera: Camera) { self.camera = camera }
        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let image = info[.originalImage] as? UIImage { camera.take(image) }
            camera.dismiss()
        }
        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { camera.dismiss() }
    }
}
