import MicaContent
import PhotosUI
import SwiftUI

/// The files of a media field.
struct PhotosInput: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node

    var body: some View {
        let count = node.files?.count ?? 0
        VStack(alignment: .leading, spacing: 16) {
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
    @State private var picks = false
    @State private var shoots = false
    @State private var chooses = false
    /// The descriptions that the chosen image has in other places.
    @State private var descriptions: [String] = []
    @State private var item: PhotosPickerItem?
    @State private var works = false

    private var file: Node.File? { node.files.flatMap { index < $0.count ? $0[index] : nil } }
    private var canChange: Bool { node.images == true && !workspace.photosLocked && !node.locked }

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let file {
                if let path = file.path {
                    if node.images == true { frame { Picture(file: workspace.file(path), side: 1200, fills: false) } } else { Titled("file", verbatim: path.split(separator: "/").last.map(String.init) ?? path).text(.body).foregroundStyle(Color.ink) }
                } else if let url = file.url.flatMap(URL.init) { frame { AsyncImage(url: url) { $0.resizable().scaledToFit() } placeholder: { ProgressView() } } }
            }
            if canChange {
                Flow(gap: 8) {
                    Button { picks = true } label: { Titled("image", file == nil ? "Add photo" : "Replace photo") }.buttonStyle(MicaButton())
                    if UIImagePickerController.isSourceTypeAvailable(.camera) { Button { shoots = true } label: { Titled("camera", "Camera") }.buttonStyle(MicaButton()) }
                    if !workspace.images().isEmpty { Button { hideKeyboard(); chooses = true } label: { Titled("files", "From the website") }.buttonStyle(MicaButton()) }
                    if file != nil, !node.required || node.multiple == true {
                        Button { editor.removeFile(node, index) } label: { Titled("trash", "Remove") }.buttonStyle(MicaButton(kind: .ghost))
                    }
                    if works { ProgressView().frame(width: 44, height: 44) }
                }
            } else if workspace.photosLocked { Help("This app cannot change the photos of this website yet.") }
            if let file, node.alt != nil {
                Field(label: String(localized: "What the photo shows"), required: node.alt == "required", issue: file.issue) {
                    TextInput(text: Binding(get: { file.alt }, set: { editor.setAlt(node, index, $0) }), label: String(localized: "What the photo shows"),
                              prompt: String(localized: "For people who cannot see it"), isWrong: file.issue != nil)
                    if file.alt.isEmpty, !descriptions.isEmpty {
                        Help("Text from another place:")
                        ForEach(descriptions.prefix(3), id: \.self) { text in
                            Button { editor.setAlt(node, index, text) } label: { Text(verbatim: "“\(text)”").multilineTextAlignment(.leading) }
                                .text(.label).foregroundStyle(Color.malachite).frame(minHeight: 44)
                        }
                    }
                }
            }
        }
        .photosPicker(isPresented: $picks, selection: $item, matching: .images)
        .onChange(of: item) { _, chosen in
            guard let chosen else { return }
            item = nil
            use { try await chosen.loadTransferable(type: Data.self) }
        }
        .sheet(isPresented: $chooses) {
            ImagePicker(workspace: workspace, own: editor.ownFolder, taken: Set(node.files?.compactMap(\.path) ?? [])) { image, texts in
                editor.setImage(node, index, image.path)
                descriptions = texts
            }
        }
        .fullScreenCover(isPresented: $shoots) {
            Camera { image in use { image.jpegData(compressionQuality: 0.95) } }.ignoresSafeArea()
        }
    }

    private func frame(@ViewBuilder _ content: () -> some View) -> some View {
        Color.ground.frame(height: 220).overlay(content: content).clipShape(.rect(cornerRadius: 10)).overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.line) }
    }

    private func use(_ load: @escaping () async throws -> Data?) {
        works = true
        descriptions = []
        Task {
            if let data = try? await load() { await editor.setPhoto(node, index, data) }
            works = false
        }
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
