import MicaContent
import SwiftUI

/// Entries under their letters or their years, with the index at the edge of the screen, as Contacts has it.
/// A short list, or one with another order, is one section without an index.
struct Chapters<Row: View, Header: View, Footer: View>: View {
    private struct Chapter: Identifiable {
        /// Where it starts: two chapters can have the same title.
        let id: Int
        let title: String?
        var entries: [Entry]
        /// The index is narrow: a year has its last two digits there.
        var short: String { title.map { $0.count == 4 ? String($0.suffix(2)) : $0 } ?? "–" }
    }

    private let whole: [Entry]
    private let chapters: [Chapter]
    private let row: (Entry) -> Row
    private let header: Header, footer: Footer

    /// `isWhole`: these are all entries, in the order of the list.
    init(
        _ entries: [Entry], isWhole: Bool, @ViewBuilder row: @escaping (Entry) -> Row, @ViewBuilder header: () -> Header = { EmptyView() },
        @ViewBuilder footer: () -> Footer = { EmptyView() }
    ) {
        (self.row, self.header, self.footer) = (row, header(), footer())
        var all: [Chapter] = []
        if isWhole, entries.count > 30 {
            for (index, entry) in entries.enumerated() {
                if let last = all.indices.last, all[last].title == entry.heading {
                    all[last].entries.append(entry)
                } else {
                    all.append(Chapter(id: index, title: entry.heading, entries: [entry]))
                }
            }
        }
        chapters = all.count > 1 ? all : []
        whole = entries
    }

    var body: some View {
        if chapters.isEmpty {
            Section {
                ForEach(whole) { row($0) }
            } header: {
                header
            } footer: {
                footer
            }
        } else {
            ForEach(chapters) { chapter in
                Section {
                    ForEach(chapter.entries) { row($0) }
                } header: {
                    Text(verbatim: chapter.title ?? "–")
                } footer: {
                    if chapter.id == chapters.last?.id { footer }
                }
                .sectionIndexLabel(Text(verbatim: chapter.short))
            }
        }
    }
}
