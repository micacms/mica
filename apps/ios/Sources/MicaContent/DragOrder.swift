import CoreGraphics

/// Where a row lands that somebody drags.
public enum DragOrder {
    /// The new place of the row `from`, moved by `offset`. Another row makes room when the edge of this one passes its middle.
    public static func target(of from: Int, offset: CGFloat, heights: [CGFloat]) -> Int {
        var top: CGFloat = 0, middles: [CGFloat] = []
        for height in heights { middles.append(top + height / 2); top += height }
        let upper = middles[from] - heights[from] / 2 + offset, lower = upper + heights[from]
        return middles.indices.filter { $0 < from ? middles[$0] <= upper : $0 > from && middles[$0] < lower }.count
    }

    /// How far the row moves from `from` to `target`.
    public static func distance(from: Int, to target: Int, heights: [CGFloat]) -> CGFloat {
        target > from ? heights[(from + 1)...target].reduce(0, +) : -heights[target..<from].reduce(0, +)
    }
}
