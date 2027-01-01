import MicaContent
import SwiftUI

/// Squares side by side, as in the Photos app: three on an iPhone, and more on a wide screen.
struct TileLayout: Layout {
    var gap: CGFloat = 4

    static func columns(_ width: CGFloat, _ gap: CGFloat) -> Int { max(3, Int((width + gap) / (130 + gap))) }
    static func side(_ width: CGFloat, _ gap: CGFloat) -> CGFloat {
        let columns = columns(width, gap)
        return max(0, (width - gap * CGFloat(columns - 1)) / CGFloat(columns))
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.replacingUnspecifiedDimensions().width
        let columns = Self.columns(width, gap)
        let rows = (subviews.count + columns - 1) / columns
        return CGSize(width: width, height: max(0, CGFloat(rows) * (Self.side(width, gap) + gap) - gap))
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        let columns = Self.columns(bounds.width, gap)
        let side = Self.side(bounds.width, gap)
        for (index, view) in subviews.enumerated() {
            view.place(
                at: CGPoint(x: bounds.minX + CGFloat(index % columns) * (side + gap), y: bounds.minY + CGFloat(index / columns) * (side + gap)),
                proposal: ProposedViewSize(width: side, height: side))
        }
    }
}

private let scrollStep: CGFloat = 200

/// Tiles in an order that people change: hold one, and drag it to its place. A tap opens it.
struct Tiles<Item: Identifiable, Tile: View, End: View>: View {
    let items: [Item]
    let name: (Int) -> String
    let open: (Int) -> Void
    /// The old and the new index of a tile; nil when nobody can move one.
    let move: ((Int, Int) -> Void)?
    @ViewBuilder let tile: (Item, Int) -> Tile
    /// What stands after the last tile.
    @ViewBuilder let end: End
    @State private var drag: Drag?
    @Environment(\.screenHeight) private var screenHeight
    @State private var width: CGFloat = 0
    /// How far the page is scrolled past the first tile, in steps.
    @State private var scrolled = 0

    struct Drag {
        let from: Int
        var target: Int
        var offset = CGSize.zero
        var isOver = false
    }
    private let gap: CGFloat = 4
    private var columns: Int { TileLayout.columns(width, gap) }
    private var side: CGFloat { TileLayout.side(width, gap) + gap }

    var body: some View {
        let drawn = drawn
        TileLayout(gap: gap) {
            ForEach(Array(items.enumerated()), id: \.element.id) { index, item in
                if drawn.contains(index) || drag?.from == index { cell(index, item) } else { Color.clear }
            }
            end
        }
        .onGeometryChange(for: CGFloat.self) {
            $0.size.width
        } action: {
            width = $0
        }
        .onGeometryChange(for: Int.self) {
            Int((-$0.frame(in: .global).minY / scrollStep).rounded(.down))
        } action: {
            scrolled = $0
        }
        .sensoryFeedback(.impact, trigger: drag?.from) { _, now in now != nil }
        .sensoryFeedback(.selection, trigger: drag?.target)
        .onChange(of: items.count) { drag = nil }
    }

    /// A large album draws only what is on the screen, or almost.
    private var drawn: Range<Int> {
        guard items.count > 30, width > 0 else { return items.indices }
        let first = Int(CGFloat(scrolled - 1) * scrollStep / side)
        let last = Int((CGFloat(scrolled + 2) * scrollStep + screenHeight) / side)
        let start = min(max(0, first * columns), items.count)
        return start..<max(start, min(items.count, (last + 1) * columns))
    }

    private func cell(_ index: Int, _ item: Item) -> some View {
        let isDragged = drag?.from == index
        return tile(item, index)
            .overlay {
                DragHandle(
                    tap: {
                        hideKeyboard()
                        open(index)
                    }
                ) { if move != nil { follow(index, $0) } }
            }
            .accessibilityElement(children: .ignore).accessibilityLabel(Text(verbatim: name(index))).accessibilityAddTraits(.isButton)
            .accessibilityAction { open(index) }
            // Nobody can drag with VoiceOver.
            .accessibilityActions {
                if let move, index > 0 { Button("Move forward") { move(index, index - 1) } }
                if let move, index < items.count - 1 { Button("Move back") { move(index, index + 1) } }
            }
            .scaleEffect(isDragged && drag?.isOver == false ? 1.08 : 1)
            .shadow(color: .black.opacity(isDragged ? 0.25 : 0), radius: 10, y: 4)
            .offset(offset(index))
            .zIndex(isDragged ? 1 : 0)
            .animation(drag == nil || isDragged ? nil : .easeOut(duration: 0.2), value: drag?.target)
    }

    private func offset(_ index: Int) -> CGSize {
        guard let drag, items.indices.contains(drag.from) else { return .zero }
        if index == drag.from { return drag.offset }
        if index > drag.from, index <= drag.target { return DragOrder.way(from: index, to: index - 1, side: side, columns: columns) }
        return index < drag.from && index >= drag.target ? DragOrder.way(from: index, to: index + 1, side: side, columns: columns) : .zero
    }

    private func follow(_ index: Int, _ step: HandleView.Step) {
        if case .began = step, drag == nil, items.count > 1 {
            hideKeyboard()
            withAnimation(.easeOut(duration: 0.15)) { drag = Drag(from: index, target: index) }
        }
        guard var now = drag, now.from == index, !now.isOver, items.indices.contains(index) else { return }
        switch step {
        case .began: break
        case .moved(let distance):
            now.offset = distance
            now.target = DragOrder.tile(of: index, offset: distance, side: side, columns: columns, count: items.count)
            drag = now
        case .ended(let isDone):
            now.isOver = true
            if !isDone { now.target = index }
            now.offset = DragOrder.way(from: index, to: now.target, side: side, columns: columns)
            withAnimation(.easeOut(duration: 0.2)) {
                drag = now
            } completion: {
                land(now)
            }
        }
    }

    /// The tiles are where they belong already, so the new order must not move them again.
    private func land(_ end: Drag) {
        guard drag?.isOver == true else { return }
        var still = Transaction()
        still.disablesAnimations = true
        withTransaction(still) {
            if end.target != end.from, items.indices.contains(end.from), items.indices.contains(end.target) { move?(end.from, end.target) }
            drag = nil
        }
    }
}

/// The square of one file: the picture, or the type and the name of another file.
struct FileTile: View {
    let workspace: Workspace
    let path: String?
    let isImage: Bool
    var url: String?
    /// Too small for the name of the file.
    var isSmall = false

    var body: some View {
        Color.ground.aspectRatio(1, contentMode: .fit).overlay {
            if isImage, let path {
                Picture(workspace: workspace, path: path, side: 480)
            } else if isImage, let url = url.flatMap(URL.init) {
                AsyncImage(url: url) {
                    $0.resizable().scaledToFill()
                } placeholder: {
                    ProgressView()
                }
            } else if isSmall {
                FileMark(path: path ?? url ?? "")
            } else {
                VStack(spacing: 6) {
                    FileMark(path: path ?? url ?? "").frame(width: 44, height: 44)
                    Text(verbatim: ((path ?? url ?? "") as NSString).lastPathComponent).font(.subheadline).foregroundStyle(Color.inkMuted).lineLimit(2)
                        .truncationMode(
                            .middle
                        ).multilineTextAlignment(.center)
                }
                .padding(6).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.surface)
            }
        }
        .clipped().contentShape(.rect)
    }
}

/// The files of the library from edge to edge, as in the Photos app.
struct FileGrid<Tile: View>: View {
    let files: [LibraryFile]
    @ViewBuilder let tile: (LibraryFile) -> Tile
    var body: some View {
        LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), spacing: 2)], spacing: 2) { ForEach(files) { tile($0) } }
    }
}
