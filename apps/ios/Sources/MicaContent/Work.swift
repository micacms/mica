import Foundation
import MicaGit
import Observation

public typealias Step = MicaGit.Step

/// A long action, as the screens show it: what it does now, and how far it is.
@MainActor @Observable
public final class Work {
    public enum Kind: Sendable { case connect, publish, update }
    public let kind: Kind
    public private(set) var step = Step.asking
    /// A part of 1. It never goes back.
    public private(set) var part = 0.0
    /// A person notices it. A quick action has no sign of its own, because that only flickers.
    public private(set) var isLong = false
    /// Nothing moved for a while.
    public private(set) var isStuck = false
    @ObservationIgnored private var moved = Date.now

    /// `patience`: how many seconds without a step are normal.
    public init(_ kind: Kind, patience: Double = 10) {
        self.kind = kind
        part = share
        // Nobody waits for news, so they get a sign only when they take really long.
        let pause = kind == .update ? 2 : 0.3
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(pause))
            self?.isLong = true
            while let self {
                let isStuck = Date.now.timeIntervalSince(moved) > patience
                if isStuck != self.isStuck { self.isStuck = isStuck }
                try? await Task.sleep(for: .seconds(0.5))
            }
        }
    }

    public func reach(_ new: Step) {
        moved = .now
        if isStuck { isStuck = false }
        guard new != step else { return }
        step = new
        part = max(part, share)
    }

    /// For Git, which is on a thread of its own.
    nonisolated var report: @Sendable (Step) -> Void { { [weak self] step in Task { @MainActor in self?.reach(step) } } }

    /// How much of the whole action is done. Most of the time goes into the transfer.
    private var share: Double {
        func within(_ range: ClosedRange<Double>, _ part: Double) -> Double { range.lowerBound + (range.upperBound - range.lowerBound) * min(max(part, 0), 1) }
        switch step {
        case .asking: return 0.03
        case .receiving(let part, _): return within(kind == .publish ? 0.05...0.1 : 0.05...0.9, part)
        case .writing(let part): return within(0.9...1, part)
        case .checking: return 0.12
        case .sending(let bytes, let all): return within(0.15...0.92, Double(bytes) / Double(max(all, 1)))
        case .answering: return 0.95
        }
    }
}
