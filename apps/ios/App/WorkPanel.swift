import MicaContent
import SwiftUI

/// What a long action does now, in words and as a line that fills up.
struct WorkPanel: View {
    let work: Work
    /// The name of the Git host; nil for the demo.
    let host: String?
    @Environment(\.accessibilityReduceMotion) private var isCalm

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 8) {
                // Something must move, also for a person who wants no large movements.
                if isCalm { ProgressView().controlSize(.small) }
                Text(title).text(.strong).foregroundStyle(Color.ink).fixedSize(horizontal: false, vertical: true)
                Spacer(minLength: 0)
                Text(work.part, format: .percent.precision(.fractionLength(0)).locale(Speech.shared.locale))
                    .text(.label).monospacedDigit().foregroundStyle(Color.inkMuted)
            }
            WorkLine(part: work.part, moves: !isCalm)
            VStack(alignment: .leading, spacing: 4) {
                Text(now).monospacedDigit().contentTransition(.identity)
                if work.isStuck {
                    if work.kind == .publish {
                        Text("This takes longer than usual. Your change is safe on this phone.")
                    } else {
                        Text("This takes longer than usual. It still runs.")
                    }
                }
            }.text(.help).foregroundStyle(Color.inkMuted).fixedSize(horizontal: false, vertical: true)
        }
        .accessibilityElement(children: .combine).accessibilityAddTraits(.updatesFrequently)
    }

    private var title: LocalizedStringKey {
        switch work.kind {
        case .connect: "Getting your website"
        case .publish: "Publishing…"
        case .update: "Getting what others published"
        }
    }

    private var now: LocalizedStringKey {
        switch work.step {
        case .asking: if let host { "Asking \(host)…" } else { "Getting the newest version…" }
        case .receiving(_, let bytes): "\(size(bytes)) so far"
        case .writing: "Almost done…"
        case .checking: "Checking that everything fits together…"
        // The size of a text says nothing.
        case .sending(let bytes, let all): if all < 300_000 { "Sending your change…" } else { "Sending your change: \(size(bytes)) of \(size(all))" }
        case .answering: if let host { "\(host) checks your change…" } else { "Almost done…" }
        }
    }

    private func size(_ bytes: Int) -> String { bytes.formatted(.byteCount(style: .file).locale(Speech.shared.locale)) }
}

/// The line itself. A lighter piece glides over it, so that a person sees that the app works also when the part does not change.
private struct WorkLine: View {
    let part: Double
    let moves: Bool

    var body: some View {
        GeometryReader { space in
            let width = space.size.width
            ZStack(alignment: .leading) {
                Color.line
                if moves { Glide(width: width, color: .malachite.opacity(0.35)) }
                Color.malachite.overlay(alignment: .leading) { if moves { Glide(width: width, color: .onMalachite.opacity(0.4)) } }
                    .frame(width: max(width * part, 8)).clipShape(.capsule)
                    .animation(.easeOut(duration: 0.2), value: part)
            }
        }
        .frame(height: 8).clipShape(.capsule)
    }

    private struct Glide: View {
        let width: CGFloat
        let color: Color
        var body: some View {
            TimelineView(.animation(minimumInterval: 1 / 30)) { time in
                let place = time.date.timeIntervalSinceReferenceDate.truncatingRemainder(dividingBy: 1.6) / 1.6
                Capsule().fill(color).frame(width: width / 4).offset(x: width * (place * 1.25 - 0.25))
            }
        }
    }
}

/// The same at the bottom of a page, while a website gets or sends something.
struct WorkInset: View {
    let work: Work
    let host: String?
    var body: some View {
        WorkPanel(work: work, host: host)
            .padding(16)
            .background(Color.surface, in: .rect(cornerRadius: 14))
            .overlay { RoundedRectangle(cornerRadius: 14).strokeBorder(Color.line) }
            .padding(.horizontal, 16).padding(.vertical, 8).frame(maxWidth: 560)
            .frame(maxWidth: .infinity).background(Color.ground)
            .transition(.opacity)
    }
}

/// What a button says while its action runs. The button keeps its colour: a grey one looks as if nothing happens.
struct Working: View {
    let text: LocalizedStringKey
    var tint = Color.onMalachite
    init(_ text: LocalizedStringKey, tint: Color = .onMalachite) { (self.text, self.tint) = (text, tint) }
    var body: some View {
        HStack(spacing: 8) {
            ProgressView().tint(tint)
            Text(text)
        }
    }
}
