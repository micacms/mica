import MicaContent
import QuickLook
import SwiftUI

/// The files of a media field.
struct PhotosInput: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node

    var body: some View {
        let count = node.files?.count ?? 0
        // An album can have a hundred photos.
        LazyVStack(alignment: .leading, spacing: 16) {
            ForEach(0..<count, id: \.self) { FileInput(workspace: workspace, editor: editor, node: node, index: $0) }
            if node.canAdd == true { FileInput(workspace: workspace, editor: editor, node: node, index: count) }
        }
    }
}

/// One file with its description, or the place for a new one.
private struct FileInput: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let index: Int
    @State private var shoots = false
    @State private var chooses = false
    /// The descriptions that the chosen image has in other places.
    @State private var descriptions: [String] = []

    private var place: String { Editor.place(node, index) }
    private var works: Bool { editor.loading.contains(place) }
    private var file: Node.File? { node.files.flatMap { index < $0.count ? $0[index] : nil } }
    /// Without a file, it speaks about a photo when the field takes nothing else.
    private var isImage: Bool { file?.isImage ?? !node.takesFiles }
    private var description: String { isImage ? String(localized: "What the photo shows") : String(localized: "What the file is about") }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let file {
                if let path = file.path {
                    if file.isImage { frame { Picture(workspace: workspace, path: path, side: 1200, fills: false) } } else { FileCard(workspace: workspace, path: path).id(path) }
                } else if !file.isImage { Titled("file", verbatim: file.url ?? "").text(.body).foregroundStyle(Color.ink).lineLimit(2) }
                else if let url = file.url.flatMap(URL.init) { frame { AsyncImage(url: url) { $0.resizable().scaledToFit() } placeholder: { ProgressView() } } }
            }
            if !node.locked {
                Flow(gap: 8) {
                    Button { hideKeyboard(); chooses = true } label: { if !node.takesFiles { Titled("image", "Choose image") } else if node.takesImages { Titled("files", "Choose image or file") } else { Titled("file", "Choose file") } }.buttonStyle(MicaButton())
                    if node.takesImages, UIImagePickerController.isSourceTypeAvailable(.camera) { Button { hideKeyboard(); shoots = true } label: { Titled("camera", "Take photo") }.buttonStyle(MicaButton()) }
                    if file != nil, !node.required || node.multiple == true {
                        Button { editor.removeFile(node, index) } label: { Titled("trash", "Remove") }.buttonStyle(MicaButton(kind: .ghost))
                    }
                    if works { ProgressView().frame(width: 44, height: 44) }
                }
                .disabled(works)
            }
            if let problem = editor.fileProblem, problem.place == place { Issue(text: problem.text) }
            if let file, node.alt != nil {
                Field(label: description, required: node.alt == "required", issue: file.issue) {
                    TextInput(text: Binding(get: { file.alt }, set: { editor.setAlt(node, index, $0) }), label: description,
                              prompt: isImage ? String(localized: "For people who cannot see it") : "", isWrong: file.issue != nil, isLine: true)
                    if file.alt.isEmpty, !descriptions.isEmpty {
                        Help("Text from another place:")
                        ForEach(descriptions.prefix(3), id: \.self) { text in
                            Button { editor.setAlt(node, index, text) } label: { Text(verbatim: "“\(text)”").multilineTextAlignment(.leading) }
                                .text(.label).foregroundStyle(Color.malachite).frame(minHeight: 44)
                        }
                    }
                }
                .disabled(node.locked)
            }
        }
        .sheet(isPresented: $chooses) {
            FilePicker(workspace: workspace, types: node.types ?? [], own: editor.ownFolder, taken: Set(node.files?.compactMap(\.path) ?? [])) { file, texts in
                editor.setFile(node, index, file.path)
                descriptions = texts
            } load: { use($0) } open: { url in
                descriptions = []
                Task { await editor.addFile(node, index, from: url) }
            }
        }
        .fullScreenCover(isPresented: $shoots) {
            Camera { image in if let data = image.jpegData(compressionQuality: 0.95) { use(data) } }.ignoresSafeArea()
        }
    }

    private func frame(@ViewBuilder _ content: () -> some View) -> some View {
        Color.ground.frame(height: 220).overlay(content: content).clipShape(.rect(cornerRadius: 10)).overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.line) }
    }

    private func use(_ photo: Data) {
        descriptions = []
        Task { await editor.setPhoto(node, index, photo) }
    }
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
                        if let size = workspace.size(path) { Text(verbatim: size.formatted(.byteCount(style: .file))).text(.help).foregroundStyle(Color.inkSubtle) }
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

private struct Camera: UIViewControllerRepresentable {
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
