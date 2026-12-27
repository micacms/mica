import MicaContent
import SwiftUI

/// A formatted text on a screen of its own: the tools of its toolbar, and the text.
struct RichTextScreen: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let label: String
    let blocks: [Choice]
    @State private var text: RichText
    @State private var tools = TextTools()

    init(workspace: Workspace, editor: Editor, node: Node, label: String, text: RichText, blocks: [Choice]) {
        self.workspace = workspace
        self.editor = editor
        self.node = node
        self.label = label
        self.blocks = blocks
        _text = State(initialValue: text)
    }

    var body: some View {
        FormattedText(
            text: text, tools: tools, isLocked: node.locked, face: PieceFaces(workspace: workspace, editor: editor, field: node),
            pictures: workspace.arrived + workspace.tries
        ) { editor.setRichText(node, $0) }
        .ignoresSafeArea(.container, edges: .bottom)
        .background(Color.surface)
        // On the keyboard, near the thumb and the cursor.
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if tools.isActive, !node.locked {
                HStack(spacing: 0) {
                    add
                    TextToolbar(features: node.features ?? [], tools: tools)
                }.background(Color.sidebar).overlay(alignment: .top) { Line() }
            }
        }
        .navigationTitle(label).navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) { if tools.isActive { Button("Done", action: hideKeyboard).text(.strong) } else if !node.locked { add } }
        }
        .sheet(isPresented: $tools.asksLink) { LinkSheet(editor: editor, tools: tools) }
        .toolbar(.hidden, for: .tabBar)
        .navigationDestination(item: $tools.opened) { PieceScreen(workspace: workspace, editor: editor, field: node, piece: $0, tools: tools) }
        .disabled(workspace.isLocked)
        .onDisappear { editor.save() }
        .onChange(of: editor.reloads) {
            if let text = tools.text, let other = editor.otherText(node, than: text) {
                tools.opened = nil
                tools.show(other)
            }
        }
    }

    /// What can stand between the paragraphs.
    @ViewBuilder private var add: some View {
        let has = { (feature: String) in node.features?.contains(feature) == true }
        if has("image") || has("table") || has("horizontalRule") || !blocks.isEmpty {
            Menu {
                if has("image") { Button("Image") { tools.open(.object(["type": .text("image")]), at: nil) } }
                if has("table") { Button("Table") { insert(RichText.Table(rows: 3, columns: 2).node, opens: true) } }
                if has("horizontalRule") { Button("Divider") { insert(.object(["type": .text("horizontalRule")]), opens: false) } }
                if !blocks.isEmpty {
                    Section("Blocks") {
                        ForEach(blocks, id: \.value) { block in
                            Button(block.label) { if let new = editor.newBlock(node, block.value) { insert(new, opens: true) } }
                        }
                    }
                }
            } label: {
                Icon("plus", 22).foregroundStyle(Color.malachite).frame(width: 44, height: 44).contentShape(.rect)
            }
            .accessibilityLabel("Add to the text")
        }
    }

    private func insert(_ piece: JSON, opens: Bool) {
        let place = tools.insert(piece)
        if opens { tools.open(piece, at: place) }
    }
}

/// The tools for the letters and the paragraphs, as far as the field permits them. They fit on the smallest iPhone without a scroll.
struct TextToolbar: View {
    let features: [String]
    let tools: TextTools

    var body: some View {
        let has = features.contains
        HStack(spacing: 0) {
            if has("heading") || has("blockquote") || has("strike") {
                Menu {
                    if has("heading") || has("blockquote") {
                        style("Text", .text)
                        if has("heading") {
                            style("Heading", .heading(2))
                            style("Small heading", .heading(3))
                        }
                        if has("blockquote") { style("Quote", .quote) }
                        Divider()
                    }
                    if has("strike") { Toggle("Strikethrough", isOn: Binding(get: { tools.marks.contains(.strike) }, set: { _ in tools.toggle(.strike) })) }
                } label: {
                    Text(verbatim: "Aa").text(.strong).foregroundStyle(Color.ink).frame(maxWidth: 52, minHeight: 44).contentShape(.rect)
                }
                .accessibilityLabel("Style")
            }
            if has("bold") { tool("bold", "Bold", tools.marks.contains(.bold)) { tools.toggle(.bold) } }
            if has("italic") { tool("italic", "Italic", tools.marks.contains(.italic)) { tools.toggle(.italic) } }
            if has("link") { tool("link", "Link", tools.link != nil) { tools.asksLink = true }.disabled(tools.link == nil && !tools.hasSelection) }
            if has("bulletList") { tool("list", "List", tools.kind == .bullet) { tools.set(.bullet) } }
            if has("orderedList") { tool("list-ordered", "Numbered list", tools.kind == .number) { tools.set(.number) } }
            Spacer(minLength: 0)
            tool("undo-2", "Undo", false) { tools.undo() }.disabled(!tools.canUndo)
        }
        .padding(.horizontal, 4).padding(.vertical, 2)
    }

    private func style(_ name: LocalizedStringKey, _ kind: RichText.Kind) -> some View {
        Toggle(name, isOn: Binding(get: { tools.kind == kind }, set: { _ in if tools.kind != kind { tools.set(kind) } }))
    }

    private func tool(_ icon: String, _ name: LocalizedStringKey, _ isOn: Bool, _ action: @escaping () -> Void) -> some View {
        ToolButton(icon: icon, name: name, isOn: isOn, action: action)
    }
}

private struct ToolButton: View {
    let icon: String, name: LocalizedStringKey, isOn: Bool
    let action: () -> Void
    @Environment(\.isEnabled) private var isEnabled
    var body: some View {
        Button(action: action) {
            Icon(icon, 20).frame(maxWidth: 48, minHeight: 44).background(isOn ? Color.malachiteSoft : .clear, in: .rect(cornerRadius: 8)).contentShape(.rect)
        }
        .foregroundStyle(isOn ? Color.malachite : .ink).opacity(isEnabled ? 1 : 0.3)
        .accessibilityLabel(name).accessibilityAddTraits(isOn ? .isSelected : [])
    }
}

struct LinkSheet: View {
    let editor: Editor
    let tools: TextTools
    @State private var address = ""
    @State private var isWrong = false
    @FocusState private var isActive: Bool
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        Sheet {
            Page(title: String(localized: "Link")) {
                Field(
                    label: String(localized: "Address of the link"), help: String(localized: "A web address, or a page of this website, such as /contact/."),
                    issue: isWrong ? String(localized: "Start the address with https://, mailto:, tel: or /.") : nil
                ) {
                    TextField(text: $address, prompt: Text(verbatim: "https://").foregroundStyle(Color.inkSubtle)) { Text("Address of the link") }
                        .text(.body).focused($isActive).submitLabel(.done).onSubmit(done)
                        .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                        .inputFrame(isActive: isActive, isWrong: isWrong)
                }
                if tools.link != nil {
                    Button("Remove the link") {
                        tools.setLink(nil)
                        dismiss()
                    }.buttonStyle(MicaButton(kind: .danger))
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Done", action: done) }
            }
        }
        .presentationDetents([.medium, .large])
        .onAppear {
            address = tools.link ?? ""
            isActive = true
        }
    }

    private func done() {
        let clean = address.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: " ", with: "%20")
        isWrong = editor.linkProblem(clean) != nil
        if !isWrong {
            tools.setLink(clean)
            dismiss()
        }
    }
}

/// What the tools show and do: the format at the cursor.
@MainActor @Observable
final class TextTools {
    fileprivate(set) var marks: RichText.Marks = []
    fileprivate(set) var kind = RichText.Kind.text
    fileprivate(set) var link: String?
    fileprivate(set) var hasSelection = false
    fileprivate(set) var isActive = false
    fileprivate(set) var canUndo = false
    /// The piece that is open on a screen of its own.
    var opened: OpenPiece?
    var asksLink = false
    @ObservationIgnored fileprivate weak var view: LinesView?

    func toggle(_ mark: RichText.Marks) { view?.toggle(mark) }
    func set(_ kind: RichText.Kind) { view?.setKind(self.kind == kind ? .text : kind) }
    func setLink(_ link: String?) { view?.setLink(link) }
    func undo() { view?.goBack() }
    var text: RichText? { view?.content }
    func show(_ text: RichText) { view?.start(text) }
    func open(_ piece: JSON, at place: UUID?) {
        hideKeyboard()
        opened = OpenPiece(node: piece, place: place)
    }
    @discardableResult func insert(_ piece: JSON) -> UUID? { view?.insert(piece: piece) }
    func replace(_ place: UUID, _ piece: JSON) { view?.replace(place, piece) }
    func remove(_ place: UUID) { view?.remove(place) }
}

/// The text view. With a `label` it is one line in a form, such as a cell of a table.
struct FormattedText: UIViewRepresentable {
    let text: RichText
    let tools: TextTools
    let isLocked: Bool
    var label: String?
    var face: PieceFaces?
    /// Another number: an image arrived, so the pieces draw themselves again.
    var pictures = 0
    let onChange: (RichText) -> Void

    func makeUIView(context: Context) -> LinesView {
        let view = LinesView(tools: tools, face: { face?($0) ?? PieceFace(title: "") }, isLine: label != nil, isLocked: isLocked)
        view.accessibilityLabel = label
        view.isEditable = !isLocked
        view.show(text)
        // Until a person puts the cursor somewhere, a new piece goes to the end.
        view.selectedRange = NSRange(location: view.textStorage.length, length: 0)
        view.onChange = onChange
        view.pictures = pictures
        return view
    }
    func updateUIView(_ view: LinesView, context: Context) {
        view.onChange = onChange
        // While the app changes the files, nobody can type.
        let canEdit = !isLocked && context.environment.isEnabled
        if view.isEditable != canEdit { view.isEditable = canEdit }
        if view.pictures != pictures { view.pictures = pictures }
    }
    func sizeThatFits(_ proposal: ProposedViewSize, uiView: LinesView, context: Context) -> CGSize? {
        guard label != nil, let width = proposal.width, width > 0, width < .infinity else { return nil }
        return CGSize(width: width, height: uiView.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height)
    }
}

/// The format of a paragraph, on each of its characters.
private final class Format: NSObject {
    let kind: RichText.Kind, depth: Int, start: Int?
    /// Tells a piece from another one that looks the same.
    let id: UUID?
    init(_ kind: RichText.Kind, depth: Int = 0, start: Int? = nil, id: UUID? = nil) {
        self.kind = kind
        self.depth = depth
        self.start = start
        if case .fixed = kind { self.id = id ?? UUID() } else { self.id = nil }
    }
    override func isEqual(_ other: Any?) -> Bool {
        (other as? Format).map { $0.kind == kind && $0.depth == depth && $0.start == start && $0.id == id } ?? false
    }
    override var hash: Int { kind.hashValue }
    var isList: Bool { kind == .bullet || kind == .number }
    var isFixed: Bool { if case .fixed = kind { true } else { false } }
}

extension NSAttributedString.Key {
    fileprivate static let format = NSAttributedString.Key("mica.format"), marks = NSAttributedString.Key("mica.marks"),
        address = NSAttributedString.Key("mica.link")
}

/// Gives the gestures of iOS the steps of the text view. The text view of the system also reports its own steps here, which do not know the formats.
private final class Steering: UndoManager {
    private weak var view: LinesView?
    init(_ view: LinesView) {
        self.view = view
        super.init()
        levelsOfUndo = 1
    }
    override var canUndo: Bool { MainActor.assumeIsolated { view?.canGoBack ?? false } }
    override var canRedo: Bool { MainActor.assumeIsolated { view?.canGoOn ?? false } }
    override func undo() { MainActor.assumeIsolated { view?.goBack() } }
    override func redo() { MainActor.assumeIsolated { view?.goOn() } }
}

/// The text view. A paragraph is a line of `RichText`. The view keeps the format in attributes of its own, and makes the look from them.
final class LinesView: UITextView, UITextViewDelegate {
    var onChange: (RichText) -> Void = { _ in }
    private let tools: TextTools
    private let face: (JSON) -> PieceFace
    var pictures = 0 {
        didSet {
            if pictures != oldValue {
                hasNewPictures = true
                drawPictures()
            }
        }
    }
    private var hasNewPictures = false
    private let isLine: Bool, isLocked: Bool
    /// The format of the last line while it is empty: it has no character to keep it.
    private var tail = Format(.text)
    private typealias Step = (text: NSAttributedString, tail: Format, selection: NSRange)
    private var steps: [Step] = [], undone: [Step] = []
    private lazy var steering = Steering(self)
    private var isTyping = false
    /// The piece whose changes are all one step.
    private var changing: UUID?
    private var width: CGFloat = 0
    private var drag: Drag?
    private(set) var touch: PieceTouch?
    private static let piece = "\u{FFFC}"

    init(tools: TextTools, face: @escaping (JSON) -> PieceFace, isLine: Bool = false, isLocked: Bool = false) {
        self.tools = tools
        self.face = face
        self.isLine = isLine
        self.isLocked = isLocked
        super.init(frame: .zero, textContainer: nil)
        tools.view = self
        delegate = self
        backgroundColor = .clear
        tintColor = .malachite
        textContainerInset = UIEdgeInsets(top: 16, left: 12, bottom: 48, right: 12)
        alwaysBounceVertical = true
        if isLine {
            textContainerInset = .zero
            textContainer.lineFragmentPadding = 0
            isScrollEnabled = false
        } else {
            touch = PieceTouch(self)
        }
        keyboardDismissMode = .interactive
        allowsEditingTextAttributes = false
        registerForTraitChanges([UITraitPreferredContentSizeCategory.self, UITraitUserInterfaceStyle.self]) { (view: Self, _: UITraitCollection) in
            view.style(all: true)
        }
    }
    required init?(coder: NSCoder) { fatalError() }

    /// The pieces are as wide as the text.
    override func layoutSubviews() {
        super.layoutSubviews()
        guard !isLine, bounds.width > 0, bounds.width != width else { return }
        width = bounds.width
        style(all: true)
    }

    // MARK: The text and its lines

    func show(_ text: RichText) {
        let all = NSMutableAttributedString()
        for (index, line) in text.lines.enumerated() {
            let format = Format(line.kind, depth: line.depth, start: line.start)
            let start = all.length
            if format.isFixed { all.append(NSAttributedString(string: Self.piece)) }
            for run in line.runs { all.append(NSAttributedString(string: run.text, attributes: Self.own(run.marks, run.link))) }
            if index < text.lines.count - 1 { all.append(NSAttributedString(string: "\n")) } else { tail = format }
            all.addAttribute(.format, value: format, range: NSRange(location: start, length: all.length - start))
        }
        if text.lines.isEmpty { tail = Format(.text) }
        textStorage.setAttributedString(all)
        // There is always a place to write after a table.
        if tail.isFixed {
            textStorage.append(NSAttributedString(string: "\n", attributes: [.format: tail]))
            tail = Format(.text)
        }
        style(all: true)
        follow()
    }

    /// Shows a text that somebody else changed.
    func start(_ text: RichText) {
        steps = []
        undone = []
        isTyping = false
        changing = nil
        show(text)
        selectedRange = NSRange(location: textStorage.length, length: 0)
    }

    private static func own(_ marks: RichText.Marks, _ link: String?) -> [NSAttributedString.Key: Any] {
        var own: [NSAttributedString.Key: Any] = [:]
        if !marks.isEmpty { own[.marks] = marks.rawValue }
        if let link { own[.address] = link }
        return own
    }

    private var paragraphs: [NSRange] {
        let text = textStorage.string as NSString
        var found: [NSRange] = []
        var place = 0
        while place < text.length {
            let range = text.paragraphRange(for: NSRange(location: place, length: 0))
            found.append(range)
            place = NSMaxRange(range)
        }
        if text.length == 0 || text.hasSuffix("\n") { found.append(NSRange(location: text.length, length: 0)) }
        return found
    }

    private func paragraph(at place: Int) -> NSRange {
        let text = textStorage.string as NSString
        return place == text.length && (text.length == 0 || text.hasSuffix("\n"))
            ? NSRange(location: place, length: 0) : text.paragraphRange(for: NSRange(location: place, length: 0))
    }

    private func words(_ range: NSRange) -> String {
        (textStorage.string as NSString).substring(with: range).trimmingCharacters(in: CharacterSet(charactersIn: "\n"))
    }

    private func format(_ range: NSRange) -> Format {
        guard range.length > 0 else { return tail.isFixed ? Format(.text) : tail }
        let format = textStorage.attribute(.format, at: range.location, effectiveRange: nil) as? Format ?? Format(.text)
        // A paragraph that lost its table is a text again.
        return format.isFixed && !words(range).hasPrefix(Self.piece) ? Format(.text) : format
    }

    var content: RichText {
        RichText(
            paragraphs.map { range in
                let format = format(range)
                var runs: [RichText.Run] = []
                if !format.isFixed {
                    let inside = NSRange(location: range.location, length: (words(range) as NSString).length)
                    textStorage.enumerateAttributes(in: inside) { attributes, part, _ in
                        let text = (textStorage.string as NSString).substring(with: part).replacingOccurrences(of: Self.piece, with: "")
                        runs.append(RichText.Run(text, RichText.Marks(rawValue: attributes[.marks] as? Int ?? 0), link: attributes[.address] as? String))
                    }
                }
                return RichText.Line(format.kind, depth: format.depth, start: format.start, runs)
            })
    }

    // MARK: The look

    /// Gives each paragraph its look. Only what differs is set, so that the keyboard keeps its suggestions.
    private func style(all isNew: Bool = false) {
        textStorage.beginEditing()
        // The lists of the lines above, so that numbers go on.
        var lists: [(kind: RichText.Kind, list: NSTextList)] = []
        let all = paragraphs
        let formats = all.map(format)
        let restyles = isNew
        for (index, range) in all.enumerated() {
            let format = formats[index]
            if format.isList {
                lists = Array(lists.prefix(format.depth + 1))
                if lists.count > format.depth, lists[format.depth].kind != format.kind || format.start != nil { lists.removeLast() }
                while lists.count <= format.depth { lists.append((format.kind, Self.list(format))) }
            } else {
                lists = []
            }
            let look = paragraphStyle(format, lists.map(\.list), isLast: index == all.count - 1 || !formats[index + 1].isList)
            if format.isFixed, case .fixed(let node) = format.kind {
                let place = NSRange(location: range.location, length: 1)
                if restyles || textStorage.attribute(.attachment, at: place.location, effectiveRange: nil) == nil {
                    textStorage.setAttributes([.attachment: piece(node), .format: format, .paragraphStyle: look], range: place)
                }
                if range.length > 1 {
                    textStorage.setAttributes(
                        [.format: format, .paragraphStyle: look, .font: font(format, [])],
                        range: NSRange(location: place.location + 1, length: range.length - 1))
                }
                continue
            }
            guard range.length > 0 else { continue }
            textStorage.enumerateAttributes(in: range) { old, part, _ in
                let new = attributes(format, RichText.Marks(rawValue: old[.marks] as? Int ?? 0), old[.address] as? String, look)
                if restyles || !(old as NSDictionary).isEqual(to: new) { textStorage.setAttributes(new, range: part) }
            }
        }
        textStorage.endEditing()
    }

    private static func list(_ format: Format) -> NSTextList {
        let list = NSTextList(markerFormat: format.kind == .number ? .init(rawValue: "{decimal}.") : format.depth % 2 == 0 ? .disc : .circle, options: 0)
        if let start = format.start { list.startingItemNumber = start }
        return list
    }

    private func scaled(_ size: CGFloat) -> CGFloat { UIFontMetrics(forTextStyle: .body).scaledValue(for: size, compatibleWith: traitCollection) }

    private func font(_ format: Format, _ marks: RichText.Marks) -> UIFont {
        var (style, size): (TextStyle, CGFloat) = (.body, 17)
        if case .heading(let level) = format.kind { (style, size) = (.strong, level <= 2 ? 24 : level == 3 ? 20 : 17) }
        if marks.contains(.bold) { style = .strong }
        if marks.contains(.code) { (style, size) = (.code, size - 2) }
        let font = style.font(scaled(size))
        guard marks.contains(.italic) else { return font }
        // Mica's font has no italic letters.
        var slant = CGAffineTransform(a: 1, b: 0, c: 0.2, d: 1, tx: 0, ty: 0)
        return CTFontCreateCopyWithAttributes(font, font.pointSize, &slant, nil) as UIFont
    }

    private func paragraphStyle(_ format: Format, _ lists: [NSTextList], isLast: Bool = false) -> NSParagraphStyle {
        let style = NSMutableParagraphStyle()
        style.lineSpacing = 4
        style.paragraphSpacing = isLine ? 0 : format.isList && !isLast ? 4 : 12
        if case .heading = format.kind {
            style.paragraphSpacingBefore = 8
            style.paragraphSpacing = 6
        }
        if format.isList {
            let indent = scaled(22) * CGFloat(format.depth + 1)
            style.textLists = lists
            style.firstLineHeadIndent = indent
            style.headIndent = indent
        }
        if format.kind == .quote {
            style.firstLineHeadIndent = 20
            style.headIndent = 20
            style.tailIndent = -20
        }
        return style
    }

    private func attributes(_ format: Format, _ marks: RichText.Marks, _ link: String?, _ look: NSParagraphStyle) -> [NSAttributedString.Key: Any] {
        var all = Self.own(marks, link)
        all[.format] = format
        all[.paragraphStyle] = look
        all[.font] = font(format, marks)
        all[.foregroundColor] = link != nil ? UIColor.malachite : format.kind == .quote ? .inkMuted : .ink
        if link != nil { all[.underlineStyle] = NSUnderlineStyle.single.rawValue }
        if marks.contains(.strike) { all[.strikethroughStyle] = NSUnderlineStyle.single.rawValue }
        if marks.contains(.code) { all[.backgroundColor] = UIColor.strataSoft }
        return all
    }

    private func piece(_ node: JSON) -> NSTextAttachment {
        let face = face(node)
        let attachment = NSTextAttachment()
        let image = face.image(width: max(200, (width > 0 ? width : 390) - 34), hasHandle: !isLocked, traits: traitCollection)
        attachment.image = image
        attachment.bounds = CGRect(origin: .zero, size: image.size)
        attachment.accessibilityLabel = face.label
        return attachment
    }

    // MARK: Changes

    /// Before a change: a step to go back to. Typing without a pause is one step.
    private func remember(typing: Bool = false) {
        if typing, isTyping { return }
        isTyping = typing
        changing = nil
        steps.append(now)
        undone = []
        if steps.count > 60 { steps.removeFirst() }
    }

    private var now: Step { (NSAttributedString(attributedString: textStorage), tail, selectedRange) }
    var canGoBack: Bool { !steps.isEmpty }
    var canGoOn: Bool { !undone.isEmpty }

    func goBack() {
        guard let step = steps.popLast() else { return }
        undone.append(now)
        show(step)
    }

    func goOn() {
        guard let step = undone.popLast() else { return }
        steps.append(now)
        show(step)
    }

    /// Not in a word that the keyboard still builds: then it comes with the next change.
    private func drawPictures() {
        guard hasNewPictures, markedTextRange == nil else { return }
        hasNewPictures = false
        style(all: true)
    }

    private func show(_ step: Step) {
        isTyping = false
        changing = nil
        textStorage.setAttributedString(step.text)
        tail = step.tail
        // An image can be here that was not when this step was made.
        style(all: true)
        selectedRange = step.selection
        changed()
    }

    private func changed() {
        style()
        onChange(content)
        follow()
    }

    private func setFormat(_ format: Format, _ range: NSRange) {
        if range.length > 0 { textStorage.addAttribute(.format, value: format, range: range) }
        if NSMaxRange(range) == textStorage.length, range.length == 0 || !textStorage.string.hasSuffix("\n") { tail = format }
    }

    private var selectedParagraphs: [NSRange] {
        paragraphs.filter {
            $0.location <= NSMaxRange(selectedRange)
                && (NSMaxRange($0) > selectedRange.location || $0.location == selectedRange.location || $0.length == 0
                    || (NSMaxRange($0) == selectedRange.location && !words($0).isEmpty && NSMaxRange($0) == textStorage.length
                        && !textStorage.string.hasSuffix("\n")))
        }
    }

    func setKind(_ kind: RichText.Kind) {
        remember()
        for range in selectedParagraphs {
            let old = format(range)
            guard !old.isFixed else { continue }
            setFormat(Format(kind, depth: old.isList && (kind == .bullet || kind == .number) ? old.depth : 0), range)
        }
        changed()
    }

    func toggle(_ mark: RichText.Marks) {
        var marks = tools.marks
        if marks.contains(mark) { marks.remove(mark) } else { marks.insert(mark) }
        if selectedRange.length > 0 {
            remember()
            let isOn = marks.contains(mark)
            textStorage.enumerateAttribute(.marks, in: selectedRange) { old, part, _ in
                var now = RichText.Marks(rawValue: old as? Int ?? 0)
                if isOn { now.insert(mark) } else { now.remove(mark) }
                textStorage.addAttribute(.marks, value: now.rawValue, range: part)
            }
            changed()
        } else {
            tools.marks = marks
            type(marks, nil)
        }
    }

    func setLink(_ link: String?) {
        var range = selectedRange
        if tools.link != nil, textStorage.length > 0 {
            // The cursor in a link means the whole link.
            var whole = NSRange()
            let place = min(max(0, range.length == 0 ? range.location - 1 : range.location), textStorage.length - 1)
            if textStorage.attribute(.address, at: place, longestEffectiveRange: &whole, in: NSRange(location: 0, length: textStorage.length)) != nil {
                range = range.length == 0 ? whole : NSUnionRange(range, whole)
            }
        }
        guard range.length > 0 else { return }
        remember()
        if let link { textStorage.addAttribute(.address, value: link, range: range) } else { textStorage.removeAttribute(.address, range: range) }
        changed()
    }

    /// The format of what somebody types next.
    private func type(_ marks: RichText.Marks, _ link: String?) {
        let range = paragraph(at: selectedRange.location)
        let format = format(range)
        let look = range.length > 0 ? textStorage.attribute(.paragraphStyle, at: range.location, effectiveRange: nil) as? NSParagraphStyle : nil
        typingAttributes = attributes(
            format.isFixed ? Format(.text) : format, marks, link,
            look ?? paragraphStyle(format, format.isList ? (0...format.depth).map { _ in Self.list(format) } : []))
    }

    /// Shows the format at the cursor in the tools, and types with it.
    private func follow() {
        let range = paragraph(at: selectedRange.location)
        let format = format(range)
        // The format of the letter before the cursor, or of the selection.
        let place = selectedRange.length > 0 ? selectedRange.location : selectedRange.location > range.location ? selectedRange.location - 1 : range.location
        let own = place < NSMaxRange(range) && !(words(range).isEmpty) ? textStorage.attributes(at: place, effectiveRange: nil) : [:]
        tools.marks = RichText.Marks(rawValue: own[.marks] as? Int ?? 0)
        tools.link = own[.address] as? String
        tools.kind = format.kind
        tools.hasSelection = selectedRange.length > 0
        tools.canUndo = !steps.isEmpty
        // After the end of a link, the next letter is not a part of it.
        let isInside =
            tools.link != nil && selectedRange.location < NSMaxRange(range) && selectedRange.location < textStorage.length
            && textStorage.attribute(.address, at: selectedRange.location, effectiveRange: nil) as? String == tools.link
        type(tools.marks, isInside ? tools.link : nil)
    }

    // MARK: Keys

    /// The steps of this view, for the gestures of iOS: a shake, and three fingers.
    override var undoManager: UndoManager? { steering }

    override func insertText(_ text: String) {
        if text.contains("\n") { _ = textView(self, shouldChangeTextIn: selectedRange, replacementText: text) } else { super.insertText(text) }
    }

    override func deleteBackward() {
        let range = paragraph(at: selectedRange.location)
        let format = format(range)
        guard selectedRange.length == 0, selectedRange.location == range.location else { return super.deleteBackward() }
        if format.kind != .text, !format.isFixed {
            // At the start of a list or a heading, the first step back takes the format away.
            remember()
            setFormat(format.isList && format.depth > 0 ? Format(format.kind, depth: format.depth - 1) : Format(.text), range)
            return changed()
        }
        if range.location > 0 {
            let above = paragraph(at: range.location - 1)
            if self.format(above).isFixed {
                // Text cannot join a table: the step back takes the table away.
                remember()
                textStorage.deleteCharacters(in: above)
                selectedRange = NSRange(location: above.location, length: 0)
                return changed()
            }
        }
        super.deleteBackward()
    }

    func textView(_ textView: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
        if isLine, text.contains(where: \.isNewline) {
            // A cell of a table is one line.
            if text == "\n" { resignFirstResponder() } else { insert(text.split(whereSeparator: \.isNewline).joined(separator: " ")) }
            return false
        }
        let first = paragraph(at: range.location)
        let last = paragraph(at: NSMaxRange(range))
        let format = format(first)
        let before = words(NSRange(location: first.location, length: range.location - first.location))
        let after = words(NSRange(location: NSMaxRange(range), length: NSMaxRange(last) - NSMaxRange(range)))
        // A table and the like stay alone on their line.
        if before.contains(Self.piece), !(text + after).isEmpty, !text.hasPrefix("\n") {
            guard range.length == 0, after.isEmpty else { return false }
            insert("\n")
            insert(text)
            return false
        }
        if after.contains(Self.piece), !(before + text).isEmpty, !(before.isEmpty && text == "\n") {
            guard range.length == 0, before.isEmpty else { return false }
            insert("\n")
            selectedRange.location -= 1
            insert(text)
            return false
        }
        if text == "\n", range.length == 0, format.isList || format.kind == .quote, words(first).isEmpty {
            // Return on an empty line ends the list.
            remember()
            setFormat(format.isList && format.depth > 0 ? Format(format.kind, depth: format.depth - 1) : Format(.text), first)
            changed()
            return false
        }
        if text.contains("\n") {
            addLines(text, in: range, format, before: before, after: after)
            return false
        }
        remember(typing: text.count == 1 && text != " ")
        return true
    }

    /// Return, and a paste of several lines. The view does this itself: the system adds signs of its own to a list.
    private func addLines(_ text: String, in range: NSRange, _ format: Format, before: String, after: String) {
        remember()
        let marks = Self.own(tools.marks, nil)
        inputDelegate?.textWillChange(self)
        let new = NSMutableAttributedString(string: text.replacingOccurrences(of: "\r", with: ""), attributes: marks)
        let above = format.isFixed ? Format(.text) : format
        new.addAttribute(.format, value: before.isEmpty || !format.isFixed ? above : format, range: NSRange(location: 0, length: new.length))
        let isAtEnd = NSMaxRange(range) == textStorage.length
        textStorage.replaceCharacters(in: range, with: new)
        let place = range.location + new.length
        // The new lines go on with the list; after a heading comes a text.
        let isHeading = if case .heading = format.kind { true } else { false }
        let next = isHeading && after.isEmpty || format.isFixed ? Format(.text) : Format(format.kind, depth: format.depth)
        var line = (textStorage.string as NSString).range(of: "\n", range: NSRange(location: range.location, length: new.length)).location + 1
        while line <= place {
            let inside = paragraph(at: line)
            if !words(inside).hasPrefix(Self.piece) { setFormat(next, inside) }
            if inside.length == 0 || NSMaxRange(inside) <= line { break }
            line = NSMaxRange(inside)
        }
        if isAtEnd, textStorage.string.hasSuffix("\n") { tail = next }
        inputDelegate?.textDidChange(self)
        selectedRange = NSRange(location: place, length: 0)
        changed()
        scrollRangeToVisible(selectedRange)
    }

    /// Types a text, by the rules of the keys.
    func insert(_ text: String) {
        if textView(self, shouldChangeTextIn: selectedRange, replacementText: text) { insertText(text) }
    }

    func textViewDidChange(_ textView: UITextView) {
        // A word that the keyboard still builds stays as it is.
        guard markedTextRange == nil else { return }
        // All letters of a paragraph have its format, also those that came with a paste.
        for range in paragraphs where range.length > 0 { textStorage.addAttribute(.format, value: format(range), range: range) }
        if !textStorage.string.hasSuffix("\n"), let last = paragraphs.last, last.length > 0 { tail = format(last) }
        changed()
        drawPictures()
    }

    func textViewDidChangeSelection(_ textView: UITextView) { if markedTextRange == nil { follow() } }
    func textViewDidBeginEditing(_ textView: UITextView) {
        tools.view = self
        tools.isActive = true
        follow()
    }
    func textViewDidEndEditing(_ textView: UITextView) {
        tools.isActive = false
        isTyping = false
    }

    // MARK: Pieces

    /// The place of a piece in the text.
    private func place(of id: UUID) -> (line: Int, range: NSRange, node: JSON)? {
        for (line, range) in paragraphs.enumerated() {
            let format = format(range)
            if format.id == id, case .fixed(let node) = format.kind { return (line, range, node) }
        }
        return nil
    }

    private func top(_ place: Int) -> CGFloat { position(from: beginningOfDocument, offset: place).map { caretRect(for: $0).minY } ?? 0 }

    private func frame(of range: NSRange) -> CGRect {
        guard let start = position(from: beginningOfDocument, offset: range.location), let end = position(from: start, offset: 1),
            let piece = textRange(from: start, to: end)
        else { return .zero }
        return firstRect(for: piece)
    }

    func piece(at point: CGPoint) -> (id: UUID, isHandle: Bool)? {
        guard let near = closestPosition(to: point) else { return nil }
        let range = paragraph(at: offset(from: beginningOfDocument, to: near))
        let frame = frame(of: range)
        guard range.length > 0, let id = format(range).id, frame.contains(point) else { return nil }
        guard isEditable, point.x > frame.maxX - PieceFace.handle, case .fixed(let node) = format(range).kind else { return (id, false) }
        // Below the line with the name, a finger scrolls the page.
        return (id, point.y < frame.minY + face(node).bar(traitCollection))
    }

    func open(_ id: UUID) {
        guard isEditable, let place = place(of: id), face(place.node).opens else { return }
        changing = nil
        tools.open(place.node, at: id)
    }

    /// Puts a piece after the paragraph with the cursor.
    func insert(piece: JSON) -> UUID? {
        remember()
        var text = content
        let place = selectedRange.location
        let line = text.insert(piece, at: paragraphs.lastIndex { $0.location <= place } ?? 0)
        rebuild(text, line: line)
        changing = format(paragraphs[line]).id
        return changing
    }

    func replace(_ id: UUID, _ piece: JSON) {
        guard let place = place(of: id), place.node != piece else { return }
        if changing != id {
            remember()
            changing = id
        }
        textStorage.removeAttribute(.attachment, range: place.range)
        textStorage.addAttribute(.format, value: Format(.fixed(piece), id: id), range: place.range)
        changed()
    }

    func remove(_ id: UUID) {
        guard let place = place(of: id) else { return }
        remember()
        textStorage.deleteCharacters(in: place.range)
        selectedRange = NSRange(location: place.range.location, length: 0)
        changed()
    }

    /// Shows a text with other lines at the same place of the page, with the cursor after a line.
    private func rebuild(_ text: RichText, line: Int) {
        let offset = contentOffset
        show(text)
        let all = paragraphs
        selectedRange = NSRange(location: line + 1 < all.count ? all[line + 1].location : textStorage.length, length: 0)
        contentOffset = offset
        onChange(content)
        follow()
    }

    // MARK: The drag of a piece

    private struct Drag {
        let line: Int, from: Int, gaps: [CGFloat], start: CGFloat, lift: UIImageView, mark: UIView
        var gap: Int
    }

    func lift(_ id: UUID, _ y: CGFloat) {
        guard let place = place(of: id), let from = content.sections.firstIndex(where: { $0.contains(place.line) }) else { return }
        let all = paragraphs
        let frame = frame(of: place.range)
        let gaps = content.sections.map { top(all[$0.lowerBound].location) } + [caretRect(for: endOfDocument).maxY]
        // Only the line with the name follows the finger, so that the text below stays in sight.
        let picture = (textStorage.attribute(.attachment, at: place.range.location, effectiveRange: nil) as? NSTextAttachment)?.image ?? UIImage()
        let size = CGSize(width: picture.size.width, height: min(picture.size.height, face(place.node).bar(traitCollection)))
        let lift = UIImageView(image: UIGraphicsImageRenderer(size: size).image { _ in picture.draw(at: .zero) })
        lift.frame = CGRect(origin: CGPoint(x: textContainerInset.left + textContainer.lineFragmentPadding, y: frame.minY), size: size)
        lift.alpha = 0.9
        lift.layer.shadowOpacity = 0.2
        lift.layer.shadowRadius = 8
        lift.layer.shadowOffset = CGSize(width: 0, height: 2)
        let mark = UIView(frame: CGRect(x: lift.frame.minX, y: 0, width: lift.frame.width, height: 3))
        mark.backgroundColor = .malachite
        mark.layer.cornerRadius = 1.5
        mark.isHidden = true
        addSubview(lift)
        addSubview(mark)
        drag = Drag(line: place.line, from: from, gaps: gaps, start: y - frame.minY, lift: lift, mark: mark, gap: from)
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    func drag(to y: CGFloat) {
        guard var now = drag else { return }
        now.lift.frame.origin.y = y - now.start
        // The finger holds the top line of the piece.
        let gap = now.gaps.indices.min { abs(now.gaps[$0] - y) < abs(now.gaps[$1] - y) } ?? now.from
        if gap != now.gap { UISelectionFeedbackGenerator().selectionChanged() }
        now.gap = gap
        now.mark.isHidden = gap == now.from || gap == now.from + 1
        now.mark.frame.origin.y = now.gaps[gap] + (gap == now.gaps.count - 1 ? 4 : -8)
        drag = now
    }

    func drop(_ isDone: Bool) {
        guard let end = drag else { return }
        drag = nil
        end.mark.removeFromSuperview()
        end.lift.removeFromSuperview()
        if isDone { move(section: end.from, to: end.gap > end.from ? end.gap - 1 : end.gap) }
    }

    private func move(section from: Int, to: Int) {
        var text = content
        guard from != to, text.sections.indices.contains(to) else { return }
        remember()
        let line = text.moveSection(from: from, to: to)
        rebuild(text, line: line)
    }

    /// Nobody can tap or drag a picture in a text with VoiceOver.
    override var accessibilityCustomActions: [UIAccessibilityCustomAction]? {
        get {
            guard isEditable, !isLine else { return super.accessibilityCustomActions }
            let sections = content.sections
            return paragraphs.enumerated().flatMap { line, range -> [UIAccessibilityCustomAction] in
                let format = format(range)
                guard let id = format.id, case .fixed(let node) = format.kind, let section = sections.firstIndex(where: { $0.contains(line) }) else {
                    return []
                }
                let face = face(node)
                var all: [UIAccessibilityCustomAction] = []
                if face.opens {
                    all.append(
                        .init(name: String(localized: "Open: \(face.label)")) { [weak self] _ in
                            self?.open(id)
                            return true
                        })
                }
                if section > 0 {
                    all.append(
                        .init(name: String(localized: "Move up: \(face.label)")) { [weak self] _ in
                            self?.move(section: section, to: section - 1)
                            return true
                        })
                }
                if section < sections.count - 1 {
                    all.append(
                        .init(name: String(localized: "Move down: \(face.label)")) { [weak self] _ in
                            self?.move(section: section, to: section + 1)
                            return true
                        })
                }
                return all
            }
        }
        set { super.accessibilityCustomActions = newValue }
    }
}
