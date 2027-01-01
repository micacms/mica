import MicaContent
import SwiftUI

// Values in the language of the app, which can be another one than the language of the phone.

extension Int {
    /// The size of a file.
    var asBytes: String { formatted(.byteCount(style: .file).locale(Speech.shared.locale)) }
}

extension Double {
    /// As a person types it.
    var plain: String { formatted(.number.grouping(.never).precision(.fractionLength(0...10)).locale(Speech.shared.locale)) }
}

extension Date {
    /// Such as "2 hours ago".
    var inWords: String { formatted(.relative(presentation: .named).locale(Speech.shared.locale)) }
}

extension Node {
    /// The place of a `location` field.
    var coordinates: String {
        [latitude, longitude].compactMap { $0?.formatted(.number.precision(.fractionLength(4)).locale(Speech.shared.locale)) }.joined(separator: " / ")
    }

    /// What somebody chose, by the labels of the options.
    @MainActor func chosenLabels(_ editor: Editor) -> String {
        let options = editor.choices(self)
        return (chosen ?? []).map { one in options.first { $0.value == one }?.label ?? one }.joined(separator: ", ")
    }
}
