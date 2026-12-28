import MicaContent
import SwiftUI

/// An image, a block or a table of a formatted text that is open on a screen of its own.
struct OpenPiece: Identifiable, Hashable {
    let id = UUID()
    let node: JSON
    /// Its place in the text; nil for a new image, which comes into the text with its description.
    let place: UUID?
}

struct PieceScreen: View {
    let workspace: Workspace
    let editor: Editor
    let field: Node
    let piece: OpenPiece
    let tools: TextTools
    @State private var own: Editor?
    @State private var ready = Ready()
    @State private var problem: String?
    @State private var language: String?
    @Environment(\.dismiss) private var dismiss

    /// The new image, as soon as it has its description.
    @MainActor @Observable final class Ready { var node: JSON? }

    var body: some View {
        Group {
            if let place = piece.place, let table = RichText.Table(piece.node) {
                TableScreen(editor: editor, features: field.features ?? [], table: table) {
                    tools.replace(place, $0.node)
                } remove: {
                    remove(place)
                }
            } else if let own {
                FormScreen(workspace: workspace, editor: own, place: nil, language: $language, ending: ending)
            } else if let problem {
                CannotOpen(title: field.label, problem: problem)
            } else {
                Color.ground
            }
        }
        .onAppear {
            guard own == nil, piece.node["type"]?.string != "table" else { return }
            do {
                // Without this view, which holds the editor.
                own = try Editor(piece: piece.node, of: field, in: editor) { [ready, tools, place = piece.place] node in
                    ready.node = node
                    if let node, let place { tools.replace(place, node) }
                }
            } catch { problem = error.localizedDescription }
        }
        .toolbar(.hidden, for: .tabBar)
        .disabled(workspace.isLocked)
        .onDisappear { editor.save() }
    }

    private var ending: FormScreen.Ending {
        guard let place = piece.place else {
            return .init(title: Text("Add the image"), isMain: true, isReady: ready.node != nil) {
                if let node = ready.node { tools.insert(node) }
                dismiss()
            }
        }
        return .init(title: Text(piece.node["type"]?.string == "image" ? "Remove the image" : "Remove the block")) { remove(place) }
    }

    private func remove(_ place: UUID) {
        tools.remove(place)
        dismiss()
    }
}

/// A table as two lists: its columns, and its rows.
struct TableScreen: View {
    let editor: Editor
    let features: [String]
    @State var table: RichText.Table
    let onChange: (RichText.Table) -> Void
    let remove: () -> Void
    /// The row that is open on a screen of its own: a list does not keep the screens of its rows.
    @State private var opened: Int?
    @Environment(Shell.self) private var shell: Shell?

    private struct Column: Identifiable { let id: Int, name: String }

    var body: some View {
        let columns = (0..<table.width).map { Column(id: $0, name: name($0)) }
        let rows = Array(table.rows.dropFirst())
        ListPage(title: String(localized: "Table")) {
            Section("Columns") {
                ForEach(columns) { column in
                    line(column.name, column.id, of: columns.count, canDelete: columns.count > 1) {
                        opened = 0
                    } move: {
                        moveColumn(column.id, $0)
                    } delete: {
                        removeColumn(column.id)
                    }
                }
                .onMove(perform: columns.count > 1 ? { from, to in if let step = [Column].step(from, to) { moveColumn(step.from, step.to) } } : nil)
                Button("Add column", systemImage: "plus") { add { $0.addColumn(after: $0.width - 1) } }
            }
            Section("Rows") {
                ForEach(Array(rows.enumerated()), id: \.element.id) { index, row in
                    line(name(row, index), index, of: rows.count, isEmpty: row.words.isEmpty) {
                        opened = index + 1
                    } move: {
                        moveRow(index, $0)
                    } delete: {
                        removeRow(index)
                    }
                }
                .onMove(perform: rows.count > 1 ? { from, to in if let step = [RichText.Table.Row].step(from, to) { moveRow(step.from, step.to) } } : nil)
                Button("Add row", systemImage: "plus") { add { $0.addRow(after: $0.rows.count - 1) } }
            }
            Section { Button(role: .destructive, action: remove) { Text("Remove the table").foregroundStyle(Color.danger).frame(maxWidth: .infinity) } }
        }
        // The names of the columns are the first row of the table.
        .navigationDestination(item: $opened) { row in
            CellsScreen(
                editor: editor, features: features, table: $table, row: row,
                names: (0..<table.width).map { row == 0 ? String(localized: "Column \($0 + 1)") : name($0) })
        }
        .onChange(of: table) { onChange(table) }
        .onDisappear { shell?.withdraw() }
    }

    private func name(_ column: Int) -> String {
        let name = table.rows[0].cells[column].map(\.text).joined()
        return name.isEmpty ? String(localized: "Column \(column + 1)") : name
    }
    private func name(_ row: RichText.Table.Row, _ index: Int) -> String { row.words.isEmpty ? String(localized: "Row \(index + 1)") : row.words }

    private func line(
        _ name: String, _ index: Int, of count: Int, isEmpty: Bool = false, canDelete: Bool = true, open: @escaping () -> Void,
        move: @escaping (Int) -> Void, delete: @escaping () -> Void
    ) -> some View {
        Button(action: open) {
            HStack(spacing: 8) {
                Text(verbatim: name).foregroundStyle(isEmpty ? Color.placeholder : .ink).lineLimit(2).multilineTextAlignment(.leading)
                Spacer(minLength: 0)
                if count > 1 {
                    ReorderHandle(name: name, up: index == 0 ? nil : { move(index - 1) }, down: index == count - 1 ? nil : { move(index + 1) })
                }
            }.contentShape(.rect)
        }
        .swipeActions { if canDelete { Button("Delete", systemImage: "trash", action: delete).tint(.danger) } }
        .contextMenu { if canDelete { Button("Delete", systemImage: "trash", role: .destructive, action: delete) } }
    }

    // MARK: Changes. The way back is for the last one, and only while this screen shows

    private func add(_ change: (inout RichText.Table) -> Void) {
        shell?.withdraw()
        withAnimation { change(&table) }
    }

    private func removeColumn(_ index: Int) {
        let name = name(index)
        let cells = table.rows.map { $0.cells[index] }
        withAnimation { table.removeColumn(index) }
        offerBack(name) { table.putColumn(cells, at: index) }
    }

    private func removeRow(_ index: Int) {
        let row = table.rows[index + 1]
        withAnimation { table.removeRow(index + 1) }
        offerBack(name(row, index)) { table.rows.insert(row, at: min(index + 1, table.rows.count)) }
    }

    private func offerBack(_ name: String, _ back: @escaping () -> Void) {
        shell?.offer(String(localized: "“\(name)” deleted")) { withAnimation { back() } }
    }

    private func moveColumn(_ from: Int, _ to: Int) { move(name(from)) { $0.moveColumn(from: from, to: to) } }
    private func moveRow(_ from: Int, _ to: Int) { move(name(table.rows[from + 1], from)) { $0.moveRow(from: from + 1, to: to + 1) } }

    private func move(_ name: String, _ change: (inout RichText.Table) -> Void) {
        let old = table
        change(&table)
        shell?.offer(String(localized: "“\(name)” moved")) { withAnimation { table = old } }
    }
}

/// One row of a table: a text for each column, with the tools for letters.
struct CellsScreen: View {
    let editor: Editor
    let features: [String]
    @Binding var table: RichText.Table
    let row: Int
    let names: [String]
    @State private var tools = TextTools()
    @Environment(Shell.self) private var shell: Shell?

    var body: some View {
        ListPage(title: row == 0 ? String(localized: "Columns") : String(localized: "Row \(row)")) {
            // The row is gone for a moment while a swipe deletes it.
            if table.rows.indices.contains(row) {
                ForEach(Array(names.enumerated()), id: \.offset) { column, name in
                    Field(label: name, isTyped: true) {
                        FormattedText(text: RichText([.init(.text, table.rows[row].cells[column])]), tools: tools, isLocked: false, label: name) { text in
                            table.rows[row].cells[column] = text.lines.first?.runs ?? []
                        }
                    }
                }
            }
        }
        .safeAreaBar(edge: .bottom, spacing: 0) {
            let letters = features.filter { ["bold", "italic", "strike", "link"].contains($0) }
            if tools.isActive, !letters.isEmpty { TextToolbar(features: letters, tools: tools) }
        }
        .toolbar { ToolbarItem(placement: .topBarTrailing) { if tools.isActive { Button("Done", action: hideKeyboard).fontWeight(.semibold) } } }
        .sheet(isPresented: $tools.asksLink) { LinkSheet(editor: editor, tools: tools) }
        .toolbar(.hidden, for: .tabBar)
        .onAppear { shell?.withdraw() }
    }
}

/// What the text shows for a piece: a line with its name and a handle, and a picture or a table below it.
struct PieceFace {
    var title: String
    var detail = "", issue: String?
    var small: UIImage?, large: UIImage?
    var table: RichText.Table?
    var opens = false

    static let handle: CGFloat = 48

    /// The height of the line with the name.
    @MainActor func bar(_ traits: UITraitCollection) -> CGFloat {
        UIFontMetrics(forTextStyle: .body).scaledValue(for: (issue ?? detail).isEmpty ? 48 : 64, compatibleWith: traits)
    }

    @MainActor func image(width: CGFloat, hasHandle: Bool, traits: UITraitCollection) -> UIImage {
        let scaled = { (size: CGFloat) in UIFontMetrics(forTextStyle: .body).scaledValue(for: size, compatibleWith: traits) }
        let text = { (words: String, weight: UIFont.Weight, size: CGFloat, color: UIColor) in
            NSAttributedString(string: words, attributes: [.font: UIFont.systemFont(ofSize: scaled(size), weight: weight), .foregroundColor: color])
        }
        let below = issue ?? detail
        let bar = bar(traits)
        let line = scaled(34)
        let shown = table?.rows.prefix(5) ?? []
        let inside = CGSize(width: width - 2, height: 200)
        let photo = large.map { image in
            let scale = min(inside.width / image.size.width, inside.height / image.size.height)
            return CGSize(width: image.size.width * scale, height: image.size.height * scale)
        }
        let height = bar + (photo.map { $0.height + 2 } ?? CGFloat(shown.count) * line)
        var result = UIImage()
        traits.performAsCurrent {
            result = UIGraphicsImageRenderer(size: CGSize(width: width, height: height)).image { context in
                let box = UIBezierPath(roundedRect: CGRect(x: 0.5, y: 0.5, width: width - 1, height: height - 1), cornerRadius: 12)
                UIColor.sidebar.setFill()
                box.fill()
                context.cgContext.saveGState()
                box.addClip()
                let draw = { (words: NSAttributedString, x: CGFloat, middle: CGFloat, width: CGFloat) in
                    let high = words.size().height
                    words.draw(
                        with: CGRect(x: x, y: middle - high / 2, width: width, height: high), options: [.usesLineFragmentOrigin, .truncatesLastVisibleLine],
                        context: nil)
                }
                var x: CGFloat = 12
                if let small {
                    let side = bar - 16
                    let place = CGRect(x: 8, y: 8, width: side, height: side)
                    let scale = max(side / small.size.width, side / small.size.height)
                    let size = CGSize(width: small.size.width * scale, height: small.size.height * scale)
                    context.cgContext.saveGState()
                    UIBezierPath(roundedRect: place, cornerRadius: 4).addClip()
                    small.draw(in: CGRect(x: place.midX - size.width / 2, y: place.midY - size.height / 2, width: size.width, height: size.height))
                    context.cgContext.restoreGState()
                    x = place.maxX + 10
                }
                let room = width - x - (hasHandle ? Self.handle : 12)
                draw(text(title, .semibold, 17, .ink), x, below.isEmpty ? bar / 2 : bar * 0.34, room)
                if !below.isEmpty { draw(text(below, .regular, 14, issue == nil ? .inkMuted : .danger), x, bar * 0.7, room) }
                if hasHandle,
                    let grip = UIImage(systemName: "line.3.horizontal", withConfiguration: UIImage.SymbolConfiguration(pointSize: 17))?.withTintColor(
                        .tertiaryLabel)
                {
                    grip.draw(at: CGPoint(x: width - (Self.handle + grip.size.width) / 2, y: (bar - grip.size.height) / 2))
                }
                if let large, let photo {
                    UIColor.ground.setFill()
                    UIRectFill(CGRect(x: 0, y: bar, width: width, height: height - bar))
                    large.draw(in: CGRect(x: (width - photo.width) / 2, y: bar + 1, width: photo.width, height: photo.height))
                }
                if let table {
                    let column = width / CGFloat(table.width)
                    for (index, row) in shown.enumerated() {
                        let top = bar + CGFloat(index) * line
                        UIColor.surface.setFill()
                        UIRectFill(CGRect(x: 0, y: top, width: width, height: line))
                        UIColor.line.setFill()
                        UIRectFill(CGRect(x: 0, y: top, width: width, height: 1))
                        for (number, cell) in row.cells.enumerated() {
                            draw(
                                text(cell.map(\.text).joined(), index == 0 ? .semibold : .regular, 14, .ink), CGFloat(number) * column + 12, top + line / 2,
                                column - 16)
                        }
                    }
                }
                context.cgContext.restoreGState()
                UIColor.line.setStroke()
                box.stroke()
            }
        }
        return result
    }

    var label: String { [title, issue ?? detail].filter { !$0.isEmpty }.joined(separator: ", ") }
}

/// The faces of the pieces of one field.
@MainActor struct PieceFaces {
    let workspace: Workspace
    let editor: Editor
    let field: Node
    private static let pictures = NSCache<NSString, UIImage>()

    func callAsFunction(_ node: JSON) -> PieceFace {
        switch node["type"]?.string {
        case "table":
            guard let table = RichText.Table(node) else { return PieceFace(title: String(localized: "Table")) }
            return PieceFace(
                title: String(localized: "Table"), detail: table.rows.count > 5 ? String(localized: "\(table.rows.count - 1) rows") : "", table: table,
                opens: true)
        case "image":
            let card = editor.card(field, node)
            let words = card?.title ?? ""
            return PieceFace(
                title: String(localized: "Image"), detail: words, issue: words.isEmpty ? String(localized: "The description is missing") : nil,
                large: picture(card?.thumbnail, 1200), opens: true)
        case "textBlock":
            guard let card = editor.card(field, node) else { return PieceFace(title: String(localized: "Block")) }
            return PieceFace(title: card.title, detail: card.summary, issue: card.issue, small: picture(card.thumbnail, 160), opens: true)
        case "horizontalRule": return PieceFace(title: String(localized: "Divider"))
        case "codeBlock": return PieceFace(title: String(localized: "Code"))
        case "blockquote": return PieceFace(title: String(localized: "Quote"))
        case "bulletList", "orderedList": return PieceFace(title: String(localized: "List"))
        default: return PieceFace(title: String(localized: "Block"))
        }
    }

    private func picture(_ path: String?, _ side: Int) -> UIImage? {
        guard let path, !path.isEmpty else { return nil }
        // Another photo can get the name of one that was discarded.
        let facts = try? workspace.file(path).resourceValues(forKeys: [.fileSizeKey, .contentModificationDateKey])
        let key = "\(workspace.file(path).path) \(side) \(facts?.fileSize ?? 0) \(facts?.contentModificationDate?.timeIntervalSince1970 ?? 0)" as NSString
        if let known = Self.pictures.object(forKey: key) { return known }
        guard facts != nil else {
            Task { await workspace.load(path) }
            return nil
        }
        guard let image = Photo.thumbnail(of: workspace.file(path), longestSide: side).map({ UIImage(cgImage: $0) }) else { return nil }
        Self.pictures.setObject(image, forKey: key)
        return image
    }
}

/// The fingers on a piece: a tap opens it, and its handle moves it.
final class PieceTouch: NSObject, UIGestureRecognizerDelegate {
    private weak var view: LinesView?
    private let tap = UITapGestureRecognizer(), press = UILongPressGestureRecognizer()
    private var finger = CGPoint.zero
    private var clock: CADisplayLink?

    init(_ view: LinesView) {
        self.view = view
        super.init()
        press.minimumPressDuration = 0
        press.allowableMovement = .infinity
        tap.addTarget(self, action: #selector(tapped))
        press.addTarget(self, action: #selector(pressed))
        for one in [tap, press] {
            one.delegate = self
            view.addGestureRecognizer(one)
        }
    }

    func gestureRecognizer(_ recognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        guard let view, let hit = view.piece(at: touch.location(in: view)) else { return false }
        return recognizer === press ? hit.isHandle : !hit.isHandle
    }
    /// The text view does not place its cursor with the same tap.
    func gestureRecognizer(_ recognizer: UIGestureRecognizer, shouldBeRequiredToFailBy other: UIGestureRecognizer) -> Bool {
        recognizer === tap && other is UITapGestureRecognizer
    }

    @objc private func tapped() { if let view, let hit = view.piece(at: tap.location(in: view)) { view.open(hit.id) } }
    @objc private func pressed() { track(press.state, press.location(in: nil)) }

    /// `point` is a place in the window.
    func track(_ state: UIGestureRecognizer.State, _ point: CGPoint) {
        guard let view else { return }
        finger = point
        switch state {
        case .began:
            guard let hit = view.piece(at: view.convert(point, from: nil)) else { return }
            view.lift(hit.id, view.convert(point, from: nil).y)
            clock = CADisplayLink(target: self, selector: #selector(scroll))
            clock?.add(to: .main, forMode: .common)
        case .changed: view.drag(to: view.convert(point, from: nil).y)
        default:
            clock?.invalidate()
            clock = nil
            view.drop(state == .ended)
        }
    }

    /// At the edge of the page it scrolls on.
    @objc private func scroll() {
        guard let view else {
            clock?.invalidate()
            return
        }
        let page = view.bounds.inset(by: view.adjustedContentInset)
        let y = view.convert(finger, from: nil).y
        let edge: CGFloat = 72
        let over = y < page.minY + edge ? y - page.minY - edge : y > page.maxY - edge ? y - page.maxY + edge : 0
        guard over != 0 else { return }
        let top = -view.adjustedContentInset.top
        let bottom = max(top, view.contentSize.height + view.adjustedContentInset.bottom - view.bounds.height)
        view.contentOffset.y = min(bottom, max(top, view.contentOffset.y + max(-10, min(10, over / 6))))
        view.drag(to: view.convert(finger, from: nil).y)
    }
}
