import SwiftUI

// The pieces that the app and its part in the share menu have in common.

struct Help: View {
    let text: Text
    init(_ key: LocalizedStringKey) { text = Text(key) }
    init(verbatim: String) { text = Text(verbatim: verbatim) }
    var body: some View { text.font(.footnote).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
}

extension View {
    /// The groups of rows of iOS, on the ground of Mica.
    func micaList() -> some View { listStyle(.insetGrouped).scrollContentBackground(.hidden).background(Color.ground) }

    /// A panel that stands between the sections, without a row around it.
    func bare() -> some View { listRowInsets(EdgeInsets()).listRowBackground(Color.clear).listRowSeparator(.hidden) }

    /// The same for a text: the round corners of the section would cut its first and last letters.
    func bareText() -> some View { padding(.horizontal, 4).padding(.vertical, 12).bare() }
}
