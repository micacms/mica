import ImageIO
import SwiftUI
import UniformTypeIdentifiers

/// Mica in the share menu of iOS: asks what happens with the photos, and leaves them for the app.
@objc(ShareController)
final class ShareController: UIViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        Look.apply()
        let photos = (extensionContext?.inputItems ?? []).compactMap { $0 as? NSExtensionItem }.flatMap { $0.attachments ?? [] }
        let page = UIHostingController(
            rootView: ShareView(photos: photos) { [weak self] isDone in
                if isDone {
                    self?.extensionContext?.completeRequest(returningItems: nil)
                } else {
                    self?.extensionContext?.cancelRequest(withError: CocoaError(.userCancelled))
                }
            })
        addChild(page)
        page.view.frame = view.bounds
        page.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.addSubview(page.view)
        page.didMove(toParent: self)
    }
}

struct ShareView: View {
    let photos: [NSItemProvider]
    let close: (_ isDone: Bool) -> Void
    @State private var offer = Inbox.offer
    @State private var folder: URL?
    @State private var pictures: [UIImage] = []
    /// Nil while the photos come.
    @State private var count: Int?
    @State private var chosen: Inbox.Choice?
    @State private var hasFailed = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) { if let chosen { done(chosen) } else { question } }
                    .frame(maxWidth: .infinity, alignment: .leading).padding(16).frame(maxWidth: 720).frame(maxWidth: .infinity)
            }
            .background(Color.ground)
            .navigationTitle(Text(verbatim: "Mica")).navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if chosen == nil {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Cancel") {
                            if let folder { Inbox.remove(folder) }
                            close(false)
                        }
                    }
                } else {
                    ToolbarItem(placement: .confirmationAction) { Button("Done") { close(true) } }
                }
            }
        }
        .tint(Color.malachite)
        .environment(\.locale, offer.map { Locale(identifier: $0.language) } ?? .current)
        .sensoryFeedback(.success, trigger: chosen != nil)
        .task { await take() }
    }

    @ViewBuilder private var question: some View {
        let sites = offer?.sites ?? []
        strip
        if sites.isEmpty {
            Text("Open Mica first").text(.title).foregroundStyle(Color.ink)
            Help("Connect a website in the app, or try the demo. Then share the photo again.")
        } else if hasFailed {
            Text("Mica cannot read this photo.").text(.strong).foregroundStyle(Color.danger)
        } else {
            VStack(alignment: .leading, spacing: 4) {
                Text(photos.count == 1 ? "What do you want to do with the photo?" : "What do you want to do with the photos?").text(.title).foregroundStyle(
                    Color.ink
                ).accessibilityAddTraits(.isHeader)
                if photos.count > 1 { Help("In a collection, each photo becomes an entry of its own.") }
            }
            ForEach(sites) { site in
                VStack(alignment: .leading, spacing: 8) {
                    if sites.count > 1 { Text(verbatim: site.name).text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader) }
                    Card {
                        row("photo.on.rectangle", Text("Put into the media library"), .init(site: site.id, collection: nil))
                        ForEach(site.collections) { one in
                            Line()
                            row("plus", Text("New: \(one.single)"), .init(site: site.id, collection: one.id))
                        }
                    }
                }
            }
            .disabled(count == nil)
        }
    }

    private func row(_ icon: String, _ text: Text, _ choice: Inbox.Choice) -> some View {
        Button {
            guard let folder, (try? Inbox.send(folder, choice)) != nil else {
                hasFailed = true
                return
            }
            chosen = choice
            guard !UIAccessibility.isVoiceOverRunning else { return }
            Task {
                try? await Task.sleep(for: .seconds(2.5))
                close(true)
            }
        } label: {
            HStack(spacing: 12) {
                Image(systemName: icon).foregroundStyle(Color.malachite).frame(width: 24)
                text.text(.body).foregroundStyle(Color.ink)
            }.multilineTextAlignment(.leading)
        }
        .buttonStyle(RowButton())
    }

    @ViewBuilder private func done(_ choice: Inbox.Choice) -> some View {
        strip
        Text("It is in Mica").text(.title).foregroundStyle(Color.ink)
        if choice.collection == nil {
            Help("You find it in the media library when you open the app.")
        } else {
            Help("Open the app to give the entry a title, now or later.")
        }
    }

    @ViewBuilder private var strip: some View {
        if !pictures.isEmpty {
            HStack(spacing: 8) {
                ForEach(Array(pictures.enumerated()), id: \.offset) { _, picture in
                    Image(uiImage: picture).resizable().scaledToFill().frame(width: 72, height: 72).clipShape(.rect(cornerRadius: 10))
                        .overlay { RoundedRectangle(cornerRadius: 10).strokeBorder(Color.line) }
                }
                if photos.count > pictures.count { Text(verbatim: "+\(photos.count - pictures.count)").text(.strong).foregroundStyle(Color.inkSubtle) }
            }
            .accessibilityHidden(true)
        } else if count == nil {
            ProgressView().frame(width: 72, height: 72)
        }
    }

    /// Copies the files as they are: they say when and where somebody took the photo.
    private func take() async {
        guard folder == nil, let new = try? Inbox.start() else {
            count = 0
            hasFailed = folder == nil
            return
        }
        folder = new
        var found = 0
        for (index, photo) in photos.enumerated() {
            guard let file = await Self.copy(photo, to: new, index) else { continue }
            found += 1
            if pictures.count < 4, let picture = await Task.detached(operation: { Self.small(file) }).value { pictures.append(picture) }
        }
        count = found
        hasFailed = found < photos.count || found == 0
    }

    private static func copy(_ photo: NSItemProvider, to folder: URL, _ index: Int) async -> URL? {
        guard let type = photo.registeredTypeIdentifiers.first(where: { UTType($0)?.conforms(to: .image) == true }) else { return nil }
        return await withCheckedContinuation { answer in
            photo.loadFileRepresentation(forTypeIdentifier: type) { file, _ in
                // The file goes away with the end of this block.
                let copy = folder.appending(path: String(format: "%03d", index))
                answer.resume(returning: file.flatMap { (try? FileManager.default.copyItem(at: $0, to: copy)) != nil ? copy : nil })
            }
        }
    }

    /// iOS gives the share menu little memory, so nothing opens a photo in its full size.
    private nonisolated static func small(_ file: URL) -> UIImage? {
        let options =
            [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: 240]
            as CFDictionary
        return CGImageSourceCreateWithURL(file as CFURL, nil).flatMap { CGImageSourceCreateThumbnailAtIndex($0, 0, options) }.map { UIImage(cgImage: $0) }
    }
}
