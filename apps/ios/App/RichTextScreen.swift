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
        .safeAreaBar(edge: .bottom, spacing: 0) {
            if tools.isActive, !node.locked {
                TextToolbar(features: node.features ?? [], tools: tools) { add }
            }
        }
        .navigationTitle(label).navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                if tools.isActive { Button("Done", action: hideKeyboard).fontWeight(.semibold) } else if !node.locked { add }
            }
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
                if has("image") { Button("Image", systemImage: "photo") { tools.open(.object(["type": .text("image")]), at: nil) } }
                if has("table") { Button("Table", systemImage: "tablecells") { insert(RichText.Table(rows: 3, columns: 2).node, opens: true) } }
                if has("horizontalRule") { Button("Divider", systemImage: "minus") { insert(.object(["type": .text("horizontalRule")]), opens: false) } }
                if !blocks.isEmpty {
                    Section("Blocks") {
                        ForEach(blocks, id: \.value) { block in
                            Button(block.label) { if let new = editor.newBlock(node, block.value) { insert(new, opens: true) } }
                        }
                    }
                }
            } label: {
                // A frame outside of the label takes no touch.
                Label("Add to the text", systemImage: "plus").labelStyle(.iconOnly).frame(minWidth: 44, minHeight: 44).contentShape(.rect)
            }
        }
    }

    private func insert(_ piece: JSON, opens: Bool) {
        let place = tools.insert(piece)
        if opens { tools.open(piece, at: place) }
    }
}

/// The tools for the letters and the paragraphs, as far as the field permits them. They fit on the smallest iPhone without a scroll.
struct TextToolbar<Start: View>: View {
    let features: [String]
    let tools: TextTools
    @ViewBuilder let start: Start

    var body: some View {
        let has = features.contains
        HStack(spacing: 0) {
            start.tint(Color.malachite)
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
                    Label("Style", systemImage: "textformat").labelStyle(.iconOnly).frame(maxWidth: 48, minHeight: 44).contentShape(.rect)
                }.tint(Color.ink)
            }
            if has("bold") { tool("bold", "Bold", tools.marks.contains(.bold)) { tools.toggle(.bold) } }
            if has("italic") { tool("italic", "Italic", tools.marks.contains(.italic)) { tools.toggle(.italic) } }
            if has("link") { tool("link", "Link", tools.link != nil) { tools.asksLink = true }.disabled(tools.link == nil && !tools.hasSelection) }
            if has("bulletList") { tool("list.bullet", "List", tools.kind == .bullet) { tools.set(.bullet) } }
            if has("orderedList") { tool("list.number", "Numbered list", tools.kind == .number) { tools.set(.number) } }
            Spacer(minLength: 0)
            tool("arrow.uturn.backward", "Undo", false) { tools.undo() }.disabled(!tools.canUndo)
        }
        .font(.system(size: 19)).padding(.horizontal, 8)
        .glassEffect(.regular.interactive(), in: .capsule)
        .padding(.horizontal, 12).padding(.bottom, 8)
    }

    private func style(_ name: LocalizedStringKey, _ kind: RichText.Kind) -> some View {
        Toggle(name, isOn: Binding(get: { tools.kind == kind }, set: { _ in if tools.kind != kind { tools.set(kind) } }))
    }

    private func tool(_ symbol: String, _ name: LocalizedStringKey, _ isOn: Bool, _ action: @escaping () -> Void) -> some View {
        ToolButton(symbol: symbol, name: name, isOn: isOn, action: action)
    }
}

extension TextToolbar where Start == EmptyView {
    init(features: [String], tools: TextTools) { self.init(features: features, tools: tools) { EmptyView() } }
}

private struct ToolButton: View {
    let symbol: String, name: LocalizedStringKey, isOn: Bool
    let action: () -> Void
    @Environment(\.isEnabled) private var isEnabled
    var body: some View {
        Button(action: action) {
            Image(systemName: symbol).frame(maxWidth: 48, minHeight: 36).background(isOn ? Color.malachiteSoft : .clear, in: .capsule)
                .frame(minHeight: 44).contentShape(.rect)
        }
        .buttonStyle(.plain).foregroundStyle(isOn ? Color.malachite : .ink).opacity(isEnabled ? 1 : 0.3)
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
        NavigationStack {
            ListPage(title: String(localized: "Link")) {
                Section {
                    VStack(alignment: .leading, spacing: 4) {
                        TextField(text: $address, prompt: Text(verbatim: "https://").foregroundStyle(Color.placeholder)) { Text("Address of the link") }
                            .focused($isActive).submitLabel(.done).onSubmit(done)
                            .keyboardType(.URL).textInputAutocapitalization(.never).autocorrectionDisabled()
                        if isWrong { Issue(text: String(localized: "Start the address with https://, mailto:, tel: or /.")) }
                    }
                } footer: {
                    Text("A web address, or a page of this website, such as /contact/.")
                }
                if tools.link != nil {
                    Section {
                        Button(role: .destructive) {
                            tools.setLink(nil)
                            dismiss()
                        } label: {
                            Text("Remove the link").foregroundStyle(Color.danger).frame(maxWidth: .infinity)
                        }
                    }
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", role: .cancel) { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Done", action: done) }
            }
        }
        .tint(Color.malachite)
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
    var marks: RichText.Marks = []
    var kind = RichText.Kind.text
    var link: String?
    var hasSelection = false
    var isActive = false
    var canUndo = false
    /// The piece that is open on a screen of its own.
    var opened: OpenPiece?
    var asksLink = false
    @ObservationIgnored weak var view: LinesView?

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
