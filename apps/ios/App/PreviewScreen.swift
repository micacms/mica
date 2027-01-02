import MicaContent
import MicaPreview
import SwiftUI
import WebKit

/// The website as it will be with the drafts, made on this phone. A tap on a text opens its field below the page.
struct PreviewScreen: View {
    let workspace: Workspace
    let start: PreviewStart
    @Environment(\.dismiss) private var dismiss
    @Environment(AppModel.self) private var app
    @State private var pages: PreviewPages?

    var body: some View {
        NavigationStack {
            Group {
                if let pages { PreviewBody(pages: pages, workspace: workspace) } else { Color.ground }
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } }
            }
            .navigationBarTitleDisplayMode(.inline)
        }
        .task {
            guard pages == nil else { return }
            let new = PreviewPages(workspace: workspace, engine: app.preview(of: workspace))
            pages = new
            workspace.photoBudget.reset()
            workspace.photoBudget.isOn = app.savesData
            await new.open(start)
        }
        .onChange(of: app.savesData) { workspace.photoBudget.isOn = $1 }
        .onAppear { app.showsPreview = true }
        .onDisappear {
            app.showsPreview = false
            pages?.leave()
            workspace.saveAll()
        }
    }
}

/// Where a preview begins: a document, a row in it, or the first page of the website.
struct PreviewStart: Identifiable {
    var part: Part?
    var entry: String?
    var place: String?
    var language: String?
    var id: String { "\(part?.name ?? "")/\(entry ?? "")/\(place ?? "")" }
}

private struct PreviewBody: View {
    @Bindable var pages: PreviewPages
    let workspace: Workspace
    @Environment(\.openURL) private var openURL
    private static let guide = URL(string: "https://mica.build/docs/iphone/#show-your-pages-in-the-app")!

    /// The photos that wait for a person, because each one costs mobile data.
    private var photos: [Pointer: Int] { workspace.photoBudget.waiting }

    var body: some View {
        ZStack {
            Kept(view: pages.engine.stage).accessibilityHidden(true)
            Color.ground
            Kept(view: pages.web).ignoresSafeArea(edges: .bottom).opacity(pages.isShown ? 1 : 0)
            if let cover = pages.cover { Kept(view: cover).ignoresSafeArea(edges: .bottom).allowsHitTesting(false).accessibilityHidden(true) }
            if !pages.isShown { waiting }
        }
        .ignoresSafeArea(.keyboard)
        .overlay(alignment: .top) { if pages.isShown { PreviewBusy(step: pages.engine.step, isBehind: pages.engine.trouble != nil, isAbove: pages.isAbove) } }
        .overlay(alignment: .bottom) {
            if let selection = pages.selection, selection.isSmall {
                PreviewLine(workspace: workspace, selection: selection) { pages.close() }.id(selection.id)
                    .onGeometryChange(for: CGFloat.self) {
                        $0.frame(in: .global).minY
                    } action: {
                        pages.covered(from: $0)
                    }
                    .transition(.move(edge: .bottom).combined(with: .opacity))
            }
        }
        .overlay(alignment: .bottom) {
            if pages.isShown, pages.selection == nil, !photos.isEmpty {
                Button(action: pages.loadPhotos) {
                    Label("Load \(photos.count) photos (\(photos.values.reduce(0, +).asBytes))", systemImage: "arrow.down.circle")
                        .font(.subheadline.weight(.medium)).padding(.horizontal, 20).frame(minHeight: 44).contentShape(.capsule)
                }
                .buttonStyle(.plain).foregroundStyle(Color.malachite)
                .glassEffect(.regular.tint(Color.ground.opacity(0.85)).interactive(), in: .capsule)
                .padding(.bottom, 12)
                .accessibilityHint("They wait because you use mobile data.")
                .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.2), value: photos.isEmpty)
        .animation(.easeOut(duration: 0.2), value: pages.selection?.id)
        .background(Color.ground)
        .navigationTitle(pages.title)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Toggle("Edit", systemImage: "pencil", isOn: $pages.isEditing).disabled(!pages.isShown)
                    .accessibilityHint("A tap on a text opens its field.")
                Menu("More", systemImage: "ellipsis") {
                    Button("Load again", systemImage: "arrow.clockwise") { pages.loadAgain() }
                    if pages.engine.isOld { Section { Text("The design of the preview is older than the fields of the website.") } }
                    if let details = pages.engine.trouble?.details { Section("Details") { Text(verbatim: details) } }
                    #if DEBUG
                        Section { ForEach(pages.engine.times.suffix(8), id: \.self) { Text(verbatim: $0) } }
                    #endif
                }
            }
            if pages.canGoBack {
                ToolbarItem(placement: .bottomBar) { Button("Back", systemImage: "chevron.backward") { pages.web.goBack() } }
                ToolbarSpacer(.flexible, placement: .bottomBar)
            }
        }
        .onChange(of: workspace.version) { pages.contentChanged() }
        .onChange(of: workspace.arrived) { pages.contentChanged() }
        .onChange(of: pages.outside) { _, url in
            if let url { openURL(url) }
            pages.outside = nil
        }
        .alert("Open this address?", isPresented: Binding(get: { pages.wanted != nil }, set: { if !$0 { pages.wanted = nil } }), presenting: pages.wanted) {
            url in
            Button("Open") { openURL(url) }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text(verbatim: $0.absoluteString.count > 300 ? $0.absoluteString.prefix(300) + "…" : $0.absoluteString)
        }
        .sheet(isPresented: Binding(get: { pages.selection?.isSmall == false }, set: { if !$0 { pages.close() } })) {
            PreviewSheet(pages: pages, workspace: workspace)
        }
    }

    @ViewBuilder private var waiting: some View {
        if let problem = pages.problem {
            ContentUnavailableView {
                Label("No preview", systemImage: "eye.slash")
            } description: {
                Text(verbatim: problem.localizedDescription)
                if problem == .missing { Text("Who builds the website can add it, with Mica 0.19 or newer.") }
            } actions: {
                Button("Try again") { pages.tryAgain() }.mainButton()
                if problem == .missing { Link("How to add a preview", destination: Self.guide) }
                if let details = problem.details {
                    DisclosureGroup("Details") { Text(verbatim: details).font(.footnote.monospaced()).textSelection(.enabled) }.padding(.horizontal, 24)
                }
            }
        } else if let work = pages.work, work.isLong {
            WorkPanel(work: work, host: nil).padding(24)
        } else {
            PreviewSteps(step: pages.engine.step ?? (pages.engine.state == .ready ? .making : .reading))
        }
    }
}

extension PreviewEngine.Step {
    fileprivate var text: LocalizedStringKey {
        switch self {
        case .reading: "Reading the content"
        case .starting: "Starting the design"
        case .making: "Making the page"
        case .changing: "Applying the change"
        }
    }
}

/// The way to the first page, step by step: with a large website it takes some seconds.
private struct PreviewSteps: View {
    let step: PreviewEngine.Step
    private static let all: [PreviewEngine.Step] = [.reading, .starting, .making]

    var body: some View {
        let now = Self.all.firstIndex(of: step) ?? 0
        VStack(alignment: .leading, spacing: 14) {
            Text("The page is made on this phone").font(.headline).foregroundStyle(Color.ink)
            ForEach(Array(Self.all.enumerated()), id: \.offset) { place, one in
                HStack(spacing: 12) {
                    Group {
                        if place < now {
                            Image(systemName: "checkmark.circle.fill").foregroundStyle(Color.malachite)
                        } else if place == now {
                            ProgressView()
                        } else {
                            Image(systemName: "circle").foregroundStyle(Color.line)
                        }
                    }
                    .frame(width: 24, height: 24)
                    Text(one.text).foregroundStyle(place == now ? Color.ink : Color.inkMuted)
                }
            }
        }
        .padding(24)
        .accessibilityElement(children: .ignore).accessibilityLabel(Text(step.text)).accessibilityAddTraits(.updatesFrequently)
    }
}

/// What the app does while the last page is still on the screen. A quick step has no sign.
private struct PreviewBusy: View {
    let step: PreviewEngine.Step?
    /// The page cannot show the last change.
    let isBehind: Bool
    /// The entry has no page of its own.
    let isAbove: Bool
    @State private var shown: PreviewEngine.Step?
    @State private var knows = false

    var body: some View {
        ZStack {
            if let shown {
                HStack(spacing: 10) {
                    ProgressView().controlSize(.small).tint(Color.malachite)
                    Text(shown.text).font(.subheadline.weight(.medium)).foregroundStyle(Color.ink)
                }
                .padding(.horizontal, 16).padding(.vertical, 10)
                .glassEffect(.regular.tint(Color.ground.opacity(0.85)), in: .capsule)
                .padding(.top, 8)
                .transition(.opacity)
                .accessibilityElement(children: .combine).accessibilityAddTraits(.updatesFrequently)
            } else if isBehind {
                sign("Your last change does not show here", "exclamationmark.triangle")
            } else if isAbove, !knows {
                sign("This entry has no page of its own", "info.circle")
                    .task {
                        AccessibilityNotification.Announcement(String(localized: "This entry has no page of its own")).post()
                        try? await Task.sleep(for: .seconds(6))
                        if !Task.isCancelled { knows = true }
                    }
            }
        }
        .animation(.easeOut(duration: 0.2), value: knows)
        .animation(.easeOut(duration: 0.2), value: shown)
        .animation(.easeOut(duration: 0.2), value: isBehind)
        .allowsHitTesting(false)
        .task(id: step) {
            if shown == nil || step == nil { try? await Task.sleep(for: .milliseconds(step == nil ? 150 : 300)) }
            if !Task.isCancelled { shown = step }
        }
    }

    private func sign(_ text: LocalizedStringKey, _ icon: String) -> some View {
        Label(text, systemImage: icon)
            .font(.subheadline.weight(.medium)).foregroundStyle(Color.ink)
            .padding(.horizontal, 16).padding(.vertical, 10)
            .glassEffect(.regular.tint(Color.ground.opacity(0.85)), in: .capsule)
            .padding(.top, 8)
            .transition(.opacity)
    }
}

/// One plain field, on the page itself. A sheet of iOS would cover the page or make it dark as soon as the keyboard comes.
private struct PreviewLine: View {
    let workspace: Workspace
    let selection: PreviewPages.Selection
    let close: () -> Void
    @State private var showsAll = false

    var body: some View {
        let editor = selection.editor
        VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                Button("Whole form", systemImage: "list.bullet.rectangle") { showsAll = true }.labelStyle(.iconOnly).frame(width: 44, height: 44)
                Text(verbatim: editor.form.title).font(.headline).lineLimit(1).frame(maxWidth: .infinity)
                Button("Done", systemImage: "checkmark") {
                    hideKeyboard()
                    close()
                }.labelStyle(.iconOnly).fontWeight(.semibold).frame(width: 44, height: 44)
            }
            if let node = editor.node(selection.fields[0]) {
                FieldView(workspace: workspace, editor: editor, node: node, label: node.label, help: node.help)
                    .environment(\.mostLines, 5)
                    .padding(.horizontal, 16).padding(.vertical, 12)
                    .background(Color.surface, in: .rect(cornerRadius: 20))
            }
        }
        .padding(.horizontal, 12).padding(.top, 8).padding(.bottom, 12)
        .glassEffect(.regular, in: .rect(cornerRadius: 28))
        .padding(.horizontal, 8).padding(.bottom, 4)
        .disabled(workspace.isLocked)
        .onDisappear { editor.save() }
        .sheet(isPresented: $showsAll) { WholeForm(workspace: workspace, editor: editor) }
    }
}

/// The form of the document, over the page.
private struct WholeForm: View {
    let workspace: Workspace
    let editor: Editor
    @State private var language: String?
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            FormScreen(workspace: workspace, editor: editor, place: nil, language: $language)
                .toolbar { ToolbarItem(placement: .topBarLeading) { Button("Close", systemImage: "xmark") { dismiss() } } }
        }
        .environment(\.isInPreview, true)
    }
}

/// The sheet stays for the next field: a new one would jump to its full height first.
private struct PreviewSheet: View {
    let pages: PreviewPages
    let workspace: Workspace
    @State private var detent = half
    private static let half = PresentationDetent.fraction(0.45)

    var body: some View {
        Group {
            if let selection = pages.selection { PreviewFields(workspace: workspace, selection: selection).id(selection.id) } else { Color.ground }
        }
        .presentationDetents([Self.half, .large], selection: $detent)
        .presentationBackgroundInteraction(.enabled(upThrough: Self.half))
        .presentationContentInteraction(.scrolls)
    }
}

/// The fields that a tap on the page chose, when they need more space. The page above shows each change.
private struct PreviewFields: View {
    let workspace: Workspace
    let selection: PreviewPages.Selection
    @State private var language: String?
    @State private var opened: [String: Bool] = [:]
    @State private var showsAll = false
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let editor = selection.editor
        let nodes = selection.fields.compactMap { path in editor.node(path) }
        NavigationStack {
            Group {
                if nodes.count == 1, nodes[0].kind == "richText", !nodes[0].locked, let (text, blocks) = editor.richText(nodes[0]) {
                    RichTextScreen(workspace: workspace, editor: editor, node: nodes[0], label: nodes[0].label, text: text, blocks: blocks)
                } else {
                    ListPage(title: editor.form.title) {
                        FieldSections(workspace: workspace, editor: editor, nodes: nodes, language: $language, opened: $opened)
                    }
                    .fieldOrder(FieldSections.order(of: nodes, language, opened))
                    .opens(workspace, editor, $language)
                    .disabled(workspace.isLocked)
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarLeading) { Button("Whole form", systemImage: "list.bullet.rectangle") { showsAll = true } }
                ToolbarItem(placement: .confirmationAction) { Button("Done", systemImage: "checkmark") { dismiss() } }
            }
        }
        .environment(\.isInPreview, true)
        .sheet(isPresented: $showsAll) { WholeForm(workspace: workspace, editor: editor) }
        .onDisappear { editor.save() }
    }
}

extension EnvironmentValues {
    /// The form is on top of the preview, which it does not open again.
    @Entry var isInPreview = false
    /// A field on the preview leaves space for the page.
    @Entry var mostLines: Int?
}

/// The pages on the screen.
@MainActor @Observable
final class PreviewPages: NSObject {
    struct Selection: Identifiable {
        let editor: Editor
        let fields: [String]
        /// The mark of the first field on the page.
        let mark: [String: Any]
        let id: String
        /// A plain text or a number: the form needs little space.
        @MainActor var isSmall: Bool {
            fields.count == 1 && ["text", "textarea", "number", "email", "url", "date", "boolean"].contains(editor.node(fields[0])?.kind ?? "")
        }

        @MainActor init(editor: Editor, fields: [String], mark: [String: Any]) {
            (self.editor, self.fields, self.mark) = (editor, fields, mark)
            id = "\(editor.part.name)/\(editor.id ?? "")/\(fields.joined(separator: " "))"
        }
    }

    let engine: PreviewEngine
    let web: WKWebView
    private(set) var title = ""
    private(set) var isShown = false
    private(set) var canGoBack = false
    /// What the page showed, while it loads again and goes back to its place.
    private(set) var cover: UIView?
    private(set) var problem: PreviewProblem?
    /// The entry has no page of its own, so the page above it is on the screen.
    private(set) var isAbove = false
    /// The templates are on their way from the host.
    private(set) var work: Work?
    var selection: Selection?
    var isEditing = true { didSet { if oldValue != isEditing { tellState() } } }
    /// A link that leaves the website.
    var outside: URL?
    /// The same, when nobody touched the page just now: a script can ask for it, or VoiceOver. A person decides.
    var wanted: URL?
    @ObservationIgnored private let touch = Touch()

    @ObservationIgnored private let workspace: Workspace
    @ObservationIgnored private var start = PreviewStart()
    @ObservationIgnored private let server: PageServer
    @ObservationIgnored private var documents: [PreviewRenderer.Document] = []
    @ObservationIgnored private var top: CGFloat?
    /// The page loads again, and is not another one.
    @ObservationIgnored private var isAgain = false
    @ObservationIgnored private var showing: Task<Void, Never>?
    @ObservationIgnored private var trying: Task<Void, Never>?
    @ObservationIgnored private var path: String?
    /// Another page is on its way.
    @ObservationIgnored private var isLeaving = false
    /// When iOS ended the process of the page.
    @ObservationIgnored private var crashed: Date?
    /// The part of the page above the form and the keyboard.
    @ObservationIgnored private var visible = 400.0
    @ObservationIgnored private var watches: [NSKeyValueObservation] = []
    /// When the app asked the host for other templates.
    @ObservationIgnored private static var asked: [URL: Date] = [:]

    init(workspace: Workspace, engine: PreviewEngine) {
        (self.workspace, self.engine) = (workspace, engine)
        server = PageServer(engine)
        let setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(server, forURLScheme: PreviewAddress.scheme)
        setup.websiteDataStore = .nonPersistent()
        setup.allowsInlineMediaPlayback = true
        setup.closeWebRTC()
        web = WKWebView(frame: .zero, configuration: setup)
        super.init()
        web.navigationDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.addGestureRecognizer(touch)
        web.isOpaque = false
        // The app itself brings a field above the keyboard.
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.accessibilityIdentifier = "preview"
        #if DEBUG
            web.isInspectable = true
        #endif
        setup.userContentController.add(Ear { [weak self] in self?.hear($0) }, name: "mica")
        watches = [
            web.observe(\.title) { [weak self] web, _ in MainActor.assumeIsolated { self?.title = web.title ?? "" } },
            web.observe(\.canGoBack) { [weak self] web, _ in MainActor.assumeIsolated { self?.canGoBack = web.canGoBack } },
        ]
    }

    /// Knows when a finger was on the page, and takes no touch from it.
    private final class Touch: UIGestureRecognizer {
        private var last = Date.distantPast
        var isNew: Bool { last.timeIntervalSinceNow > -1 }
        init() {
            super.init(target: nil, action: nil)
            (cancelsTouchesInView, delaysTouchesEnded) = (false, false)
        }
        override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent) { (last, state) = (.now, .failed) }
        override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent) { state = .failed }
    }

    /// WebKit holds on to who listens.
    private final class Ear: NSObject, WKScriptMessageHandler {
        let hear: ([String: Any]) -> Void
        init(_ hear: @escaping ([String: Any]) -> Void) { self.hear = hear }
        func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
            if message.frameInfo.isMainFrame, let body = message.body as? [String: Any] { hear(body) }
        }
    }

    // MARK: Pages

    func open(_ start: PreviewStart) async {
        self.start = start
        workspace.saveAll()
        do {
            do { try await begin() } catch {
                // Nothing is here, or it does not work: the build of the website can have made another one by now.
                let first = PreviewProblem(error)
                do { guard try await update() else { throw first } } catch { throw first == .missing ? error : first }
                try await begin()
            }
            var path = start.part.flatMap { workspace.previewPath(of: $0, start.entry, language: start.language) } ?? "/"
            if start.entry != nil {
                let page = await engine.nearestPage(to: path)
                (isAbove, path) = (page != path, page)
            }
            web.load(URLRequest(url: PreviewAddress.url(path.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? path)))
            await lookForTemplates()
        } catch { problem = PreviewProblem(error) }
    }

    /// Starts the templates that are on this phone, when they do not run already.
    private func begin() async throws {
        guard let source = try workspace.preview() else { throw PreviewProblem.missing }
        if engine.state == .ready, engine.source?.bundle.commit == source.bundle.commit {
            _ = await engine.refresh()
            return
        }
        engine.stop()
        await engine.start(source, schema: workspace.schema)
        if case .failed(let problem) = engine.state { throw problem }
    }

    func tryAgain() {
        problem = nil
        engine.stop()
        trying = Task { await open(start) }
    }

    /// The preview is not on the screen any more: a download of templates ends.
    func leave() { trying?.cancel() }

    /// Gets the templates from the host, with a sign. True when there are other ones now.
    private func update() async throws -> Bool {
        let work = Work(.connect)
        self.work = work
        defer { self.work = nil }
        return try await ask(work)
    }

    /// Only an answer counts, and not a download that somebody ended.
    private func ask(_ work: Work? = nil) async throws -> Bool {
        Self.asked[workspace.folder] = .now
        do { return try await workspace.updatePreview(work) } catch {
            Self.asked[workspace.folder] = nil
            throw error
        }
    }

    /// The build of the website can have made other templates by now. The page on the screen does not wait for them.
    private func lookForTemplates() async {
        guard Self.asked[workspace.folder].map({ $0 < .now - 300 }) ?? true else { return }
        guard (try? await ask()) == true, !Task.isCancelled, let source = try? workspace.preview() else { return }
        await engine.start(source, schema: workspace.schema)
        // A change can have come in the meantime.
        _ = await engine.refresh()
        loadAgain(quietly: true)
    }

    /// `quietly`: the person did not ask for it, and can use the page that is there.
    func loadAgain(quietly: Bool = false) {
        if quietly, isLeaving { return }
        engine.quiet = quietly ? web.url?.path(percentEncoded: false) : nil
        isAgain = true
        web.reload()
    }

    /// The person wants the photos that wait because of mobile data.
    func loadPhotos() {
        workspace.photoBudget.lift()
        loadAgain(quietly: true)
    }

    /// Somebody changed a field, or a photo arrived.
    func contentChanged() { show(quietly: false) { [engine] in await engine.refresh() } }

    /// Photos and shades that a template reads itself, when there are only a few.
    private func getMissing() async {
        let missing = await engine.missing()
        guard (1...12).contains(missing.count), let source = engine.source else { return }
        var came = false
        for path in missing where await source.load(path) { came = true }
        if came { show(quietly: true) { [engine] in await engine.refresh(all: true) } }
    }

    /// Shows what is different now, one change after the other.
    private func show(quietly: Bool, _ change: @escaping () async -> Bool) {
        let before = showing
        showing = Task {
            await before?.value
            guard await change() else { return }
            let isThere = await changeInPlace(quietly: quietly)
            if isThere {
                engine.step = nil
                engine.prepare()
                await getMissing()
            } else {
                loadAgain(quietly: quietly)
            }
        }
    }

    /// Changes only the parts of the page that are different, so that it stays where it is. False when it must load again.
    private func changeInPlace(quietly: Bool) async -> Bool {
        guard let url = web.url, !isLeaving, isShown else { return false }
        let path = url.path(percentEncoded: false)
        guard let before = server.pages[path] else { return false }
        if quietly { engine.quiet = path }
        // What the scripts of the page have read, such as the words of a filter, they do not read again.
        let isPicture = { (name: String) in LocalServer.type(of: name).hasPrefix("image/") }
        for (name, old) in server.files where !isPicture(name) { if await server.again(name) != old { return false } }
        guard let after = await server.again(path), web.url == url, !isLeaving else { return false }
        let texts = ["before": String(decoding: before, as: UTF8.self), "after": String(decoding: after, as: UTF8.self)]
        let done = try? await web.callAsyncJavaScript("return window.micaPage?.update?.(before, after) === true", arguments: texts, contentWorld: .page)
        guard done as? Bool == true else { return false }
        server.note(after, for: path)
        for (name, old) in server.files where isPicture(name) {
            guard let new = await server.again(name), new != old else { continue }
            server.note(new, for: name)
            call("micaPage.renew(path, version)", ["path": name, "version": engine.version])
        }
        return true
    }

    // MARK: Fields

    private func hear(_ message: [String: Any]) {
        switch message["type"] as? String {
        case "ready":
            isShown = true
            Task { await pageCame() }
        case "select": select((message["fields"] as? [Any] ?? []).compactMap { $0 as? [String: Any] })
        default: break
        }
    }

    private func pageCame() async {
        documents = await engine.documents(at: web.url?.path(percentEncoded: true) ?? "/")
        tellState(hint: top == nil)
        if let top {
            self.top = nil
            _ = try? await web.callAsyncJavaScript("await window.micaPage?.back?.(top)", arguments: ["top": top], contentWorld: .page)
            if let selection { focus(selection.mark, moves: false) }
            cover = nil
        } else if let selection {
            focus(selection.mark, smooth: false)
        } else if let place = start.place, let part = start.part {
            focus(["document": part.name, "id": start.entry ?? part.name, "path": place])
        } else if isAbove, let part = start.part, let entry = start.entry {
            // To the entry on this page, when it is there.
            focus(["document": part.name, "id": entry, "path": ""])
        }
        start.place = nil
    }

    private func tellState(hint: Bool = true) {
        let main = documents.first.map { ["document": $0.document, "id": $0.id ?? $0.document] }
        call(
            "micaPage.state(state)",
            [
                "state": ["models": engine.models, "main": main ?? NSNull(), "isEditing": isEditing, "hint": hint, "colour": Color.malachite.css]
                    as [String: Any]
            ])
    }

    private func select(_ marks: [[String: Any]]) {
        guard let first = marks.first, let name = first["document"] as? String, let id = first["id"] as? String,
            let part = workspace.parts.first(where: { $0.name == name })
        else { return }
        Task {
            await workspace.prepare()
            guard let editor = try? workspace.editor(part, part.collection ? id : nil) else { return }
            // The other fields of the same document come with it, such as the address of a button.
            let paths = marks.filter { $0["document"] as? String == name && $0["id"] as? String == id }.compactMap { $0["path"] as? String }
            let fields = paths.filter { editor.node($0) != nil }
            guard !fields.isEmpty else { return }
            selection?.editor.save()
            let new = Selection(editor: editor, fields: fields, mark: first)
            if !new.isSmall { visible = web.bounds.height * 0.5 }
            selection = new
            try? await Task.sleep(for: .milliseconds(350))
            focus(first)
        }
    }

    /// The form goes away.
    func close() {
        selection = nil
        call("micaPage.focus(null, 0, false, false)")
    }

    /// The small form is at this place of the screen now: it moves with the keyboard.
    func covered(from y: CGFloat) {
        guard let selection, let window = web.window else { return }
        let new = y - web.convert(web.bounds, to: window).minY
        guard abs(new - visible) > 1 else { return }
        visible = new
        focus(selection.mark)
    }

    private func focus(_ mark: [String: Any], smooth: Bool = true, moves: Bool = true) {
        let visible = selection == nil ? web.bounds.height : max(120, visible)
        call("micaPage.focus(mark, visible, smooth, moves)", ["mark": mark, "visible": visible, "smooth": smooth, "moves": moves])
    }

    private func call(_ script: String, _ values: [String: Any] = [:]) {
        Task { _ = try? await web.callAsyncJavaScript("if (window.micaPage) { \(script) }", arguments: values, contentWorld: .page) }
    }
}

extension PreviewPages: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if url.scheme == PreviewAddress.scheme || url.scheme == "about" { return action.targetFrame == nil ? open(url) : .allow }
        // The website itself, with its whole address.
        if let own = engine.source.flatMap({ URL(string: $0.bundle.manifest.site) })?.host(), url.host() == own { return open(url) }
        if action.targetFrame?.isMainFrame == false {
            return engine.source?.bundle.manifest.opens(url) == true ? .allow : .cancel
        }
        // Only after a tap, and only what a link of a website is for: a page must not open another app by itself.
        if action.navigationType == .linkActivated, ["https", "http", "mailto", "tel"].contains(url.scheme) {
            if touch.isNew { outside = url } else { wanted = url }
        }
        return .cancel
    }

    private func open(_ url: URL) -> WKNavigationActionPolicy {
        web.load(URLRequest(url: PreviewAddress.url(url.path(percentEncoded: true) + (url.query().map { "?\($0)" } ?? ""))))
        return .cancel
    }

    /// The new page is ready, and the old one still on the screen: the last moment to keep its place and its picture.
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        if response.isForMainFrame, isAgain, isShown {
            top = webView.scrollView.contentOffset.y
            cover = webView.snapshotView(afterScreenUpdates: false)
        }
        // The photos of the same page have their share already.
        if response.isForMainFrame, !isAgain { workspace.photoBudget.restart() }
        if response.isForMainFrame { isAgain = false }
        return .allow
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) { isLeaving = true }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: any Error) {
        (isLeaving, isAgain, cover) = (false, false, nil)
    }
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        isLeaving = false
        // Another page has other fields.
        if let path, path != webView.url?.path() {
            close()
            isAbove = false
        }
        path = webView.url?.path()
        server.keepOnly(webView.url?.path(percentEncoded: false) ?? "")
        server.forgetFiles()
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        // A page of the app itself, such as for an error, does not say that it is ready.
        isShown = true
        engine.step = nil
        engine.prepare()
        Task {
            await getMissing()
            // Also when the page cannot tell that it is in its place.
            try? await Task.sleep(for: .seconds(1))
            cover = nil
        }
    }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        // A page that ends its process each time would load for ever.
        if let crashed, crashed > .now - 10 {
            (problem, isShown, cover) = (.broken("iOS ended the page"), false, nil)
        } else {
            loadAgain(quietly: true)
        }
        crashed = .now
    }
}

/// A view that the pages keep.
private struct Kept: UIViewRepresentable {
    let view: UIView
    func makeUIView(context: Context) -> UIView { view }
    func updateUIView(_ view: UIView, context: Context) {}
}

extension Color {
    /// For a style of a page.
    fileprivate var css: String {
        let colour = resolve(in: .init())
        return "rgb(\(Int(colour.red * 255)) \(Int(colour.green * 255)) \(Int(colour.blue * 255)))"
    }
}
