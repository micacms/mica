import MicaContent
import SwiftUI
import WebKit

/// The icons of the websites on this phone. One comes from the project of the website, or from the website itself when a person gave its address.
@MainActor @Observable
final class SiteIcons {
    static let shared = SiteIcons()
    private(set) var images: [Website.ID: UIImage] = [:]
    @ObservationIgnored private var asked: [Website.ID: String] = [:]
    private static let folder = URL.cachesDirectory.appending(path: "icons")

    private static func file(_ website: Website, _ address: URL?) -> URL {
        folder.appending(path: "\(website.id) \(address?.host() ?? "")".replacingOccurrences(of: "/", with: "~") + ".png")
    }

    /// Looks once for each start of the app, and again for another address.
    func find(_ website: Website, address: URL?) async {
        let question = address?.absoluteString ?? ""
        guard asked[website.id] != question else { return }
        asked[website.id] = question
        let file = Self.file(website, address)
        let project = AppModel.folder(of: website.id)
        images[website.id] = UIImage(contentsOfFile: file.path)
        let own = await Task.detached { SiteIcon.find(in: Workspace.home(in: project)).flatMap { try? Data(contentsOf: $0) } }.value
        if let own, let image = await Self.picture(own) { return keep(image, website, question, file) }
        let date = (try? FileManager.default.attributesOfItem(atPath: file.path))?[.modificationDate] as? Date
        guard let address, date.map({ $0.timeIntervalSinceNow < -7 * 86_400 }) ?? true else { return }
        guard let (page, base) = await Self.load(address), asked[website.id] == question else {
            if asked[website.id] == question { asked[website.id] = nil }
            return
        }
        for link in SiteIcon.links(in: String(decoding: page, as: UTF8.self), at: base).prefix(5) {
            guard let (data, _) = await Self.load(link), let image = await Self.picture(data) else { continue }
            return keep(image, website, question, file)
        }
    }

    private func keep(_ image: UIImage, _ website: Website, _ question: String, _ file: URL) {
        // A person can type another address, or take the website away, while an icon is on its way.
        guard asked[website.id] == question else { return }
        images[website.id] = image
        try? FileManager.default.createDirectory(at: Self.folder, withIntermediateDirectories: true)
        try? image.pngData()?.write(to: file)
    }

    func forget(_ website: Website) {
        images[website.id] = nil
        asked[website.id] = nil
        let name = Self.file(website, nil).deletingPathExtension().lastPathComponent
        for file in (try? FileManager.default.contentsOfDirectory(at: Self.folder, includingPropertiesForKeys: nil)) ?? []
        where file.lastPathComponent.hasPrefix(name) { try? FileManager.default.removeItem(at: file) }
    }

    /// No cookies, and nothing of more than 2 MB.
    private static func load(_ url: URL) async -> (Data, URL)? {
        guard let (data, answer) = try? await URLSession(configuration: .ephemeral).data(for: URLRequest(url: url, timeoutInterval: 15)), data.count < 2_000_000
        else { return nil }
        if let http = answer as? HTTPURLResponse, http.statusCode != 200 { return nil }
        return (data, answer.url ?? url)
    }

    private static func picture(_ data: Data) async -> UIImage? {
        if let source = CGImageSourceCreateWithData(data as CFData, nil), CGImageSourceGetCount(source) > 0 {
            // A favicon.ico has the same icon in a few sizes.
            let all = (0..<CGImageSourceGetCount(source)).compactMap {
                CGImageSourceCreateThumbnailAtIndex(
                    source, $0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceThumbnailMaxPixelSize: 192] as CFDictionary)
            }
            if let best = all.max(by: { $0.width < $1.width }) { return UIImage(cgImage: best) }
        }
        return data.prefix(2000).range(of: Data("<svg".utf8)) == nil ? nil : await Drawing(data).image()
    }
}

/// Draws an SVG: iOS does that only in a web view. As an image in a page, it can run no script and load nothing.
@MainActor
private final class Drawing: NSObject, WKNavigationDelegate {
    private let view: WKWebView, page: String
    private var done: CheckedContinuation<Bool, Never>?

    init(_ data: Data) {
        let settings = WKWebViewConfiguration()
        settings.websiteDataStore = .nonPersistent()
        settings.defaultWebpagePreferences.allowsContentJavaScript = false
        view = WKWebView(frame: CGRect(x: 0, y: 0, width: 96, height: 96), configuration: settings)
        view.isOpaque = false
        view.backgroundColor = .clear
        page =
            "<meta name=viewport content='width=96'><style>body{margin:0}img{display:block;width:96px;height:96px;object-fit:contain}</style><img src='data:image/svg+xml;base64,\(data.base64EncodedString())'>"
        super.init()
        view.navigationDelegate = self
    }

    func image() async -> UIImage? {
        let isThere = await withCheckedContinuation {
            done = $0
            view.loadHTMLString(page, baseURL: nil)
        }
        let options = WKSnapshotConfiguration()
        options.snapshotWidth = 96
        return isThere ? try? await view.takeSnapshot(configuration: options) : nil
    }

    private func end(_ isThere: Bool) {
        done?.resume(returning: isThere)
        done = nil
    }
    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) { end(true) }
    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) { end(false) }
    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { end(false) }
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) { end(false) }
}

/// The icon of a website, or its first letters.
struct SiteIconView: View {
    let website: Website
    var side: CGFloat = 32
    @Environment(AppModel.self) private var app
    @Environment(\.colorScheme) private var scheme
    @Environment(\.displayScale) private var scale

    private var address: URL? { AppModel.webAddress(app.typedAddress(of: website)) }
    private var letters: String {
        let words = (website.name.split(separator: "/").last ?? "").split { !$0.isLetter && !$0.isNumber }
        return words.prefix(2).compactMap(\.first).map(String.init).joined().uppercased()
    }
    /// Each website keeps its colour.
    private var colour: Color { [Color.malachiteSoft, .strataSoft, .glintSoft][website.id.utf8.reduce(0) { $0 + Int($1) } % 3] }

    /// A picture too: a toolbar leaves out the text of a button that has an image.
    private var tile: UIImage? {
        let drawing = ImageRenderer(
            content: colour.overlay { Text(verbatim: letters).font(.system(size: side * 0.42, weight: .semibold)).foregroundStyle(Color.ink) }.frame(
                width: side, height: side
            ).environment(\.colorScheme, scheme))
        drawing.scale = scale
        return drawing.uiImage
    }

    var body: some View {
        ZStack {
            if let image = SiteIcons.shared.images[website.id] {
                Color.onBar
                Image(uiImage: image).resizable().interpolation(.high).scaledToFit()
            } else if let tile {
                Image(uiImage: tile).resizable()
            }
        }
        .frame(width: side, height: side).clipShape(.rect(cornerRadius: side * 0.24))
        .overlay { RoundedRectangle(cornerRadius: side * 0.24).strokeBorder(Color.line) }
        .accessibilityHidden(true)
        .task(id: address) {
            // Not for each letter of an address.
            if SiteIcons.shared.images[website.id] != nil { try? await Task.sleep(for: .seconds(2)) }
            if !Task.isCancelled { await SiteIcons.shared.find(website, address: address) }
        }
    }
}
