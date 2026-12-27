import CoreGraphics

/// Where a row lands that somebody drags.
public enum DragOrder {
    /// The new place of the row `from`, moved by `offset`. Another row makes room when the edge of this one passes its middle.
    public static func target(of from: Int, offset: CGFloat, heights: [CGFloat]) -> Int {
        var top: CGFloat = 0
        var middles: [CGFloat] = []
        for height in heights {
            middles.append(top + height / 2)
            top += height
        }
        let upper = middles[from] - heights[from] / 2 + offset
        let lower = upper + heights[from]
        return middles.indices.filter { $0 < from ? middles[$0] <= upper : $0 > from && middles[$0] < lower }.count
    }

    /// How far the row moves from `from` to `target`.
    public static func distance(from: Int, to target: Int, heights: [CGFloat]) -> CGFloat {
        target > from ? heights[(from + 1)...target].reduce(0, +) : -heights[target..<from].reduce(0, +)
    }

    /// The new place of the tile `from`, moved by `offset`: the nearest one. `side` is the width of a tile with its gap.
    public static func tile(of from: Int, offset: CGSize, side: CGFloat, columns: Int, count: Int) -> Int {
        guard side > 0 else { return from }
        let column = from % columns + Int((offset.width / side).rounded())
        let row = from / columns + Int((offset.height / side).rounded())
        return min(max(0, row) * columns + min(max(0, column), columns - 1), count - 1)
    }

    /// How far a tile moves from `from` to `target`.
    public static func way(from: Int, to target: Int, side: CGFloat, columns: Int) -> CGSize {
        CGSize(width: CGFloat(target % columns - from % columns) * side, height: CGFloat(target / columns - from / columns) * side)
    }
}
