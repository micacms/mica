import MicaContent
import SwiftUI

/// What a search in the whole website found: each part with its best hits, and then the files of the library.
struct FoundView: View {
    let workspace: Workspace
    let found: Found
    let words: String
    /// What a hit opens. It stays open when the hit goes away, such as after the correction of the word that somebody looked for.
    enum Target: Hashable {
        case document(Part, String?)
        case file(LibraryFile)
    }
    /// The parts that show all their hits.
    @State private var opened: Set<String> = []
    private static let few = 5

    var body: some View {
        if found.isEmpty {
            Nothing(title: "Nothing found", message: "The search looks at the titles, the texts, the linked entries and the names of the files.")
        }
        ForEach(found.groups, id: \.[0].part) { hits in
            if let part = workspace.parts.first(where: { $0.name == hits[0].part }) {
                section(part.name, Text(verbatim: part.label), hits) { hit in
                    NavigationLink(value: Target.document(part, hit.entry)) {
                        label(
                            RowLabel(
                                workspace: workspace, title: marked(hit.title),
                                summary: hit.text.map { marked("\(hit.field ?? ""): \($0)", after: (hit.field ?? "").count + 2) } ?? AttributedString(),
                                thumbnail: hit.image))
                    }
                }
            }
        }
        if !found.files.isEmpty {
            section("/media", Text("Media"), found.files) { file in
                NavigationLink(value: Target.file(file)) {
                    label(
                        RowLabel(
                            workspace: workspace, title: marked(file.name), summary: AttributedString(file.folder), thumbnail: file.isImage ? file.path : nil))
                }
            }
        }
    }

    private func section<One: Identifiable>(_ id: String, _ title: Text, _ all: [One], @ViewBuilder row: @escaping (One) -> some View) -> some View {
        let shown = opened.contains(id) || all.count <= Self.few + 1 ? all : Array(all.prefix(Self.few))
        return VStack(alignment: .leading, spacing: 8) {
            title.text(.label).foregroundStyle(Color.inkSubtle).accessibilityAddTraits(.isHeader)
            Card {
                LazyVStack(spacing: 0) {
                    ForEach(shown) { one in
                        if one.id != shown.first?.id { Line() }
                        row(one).buttonStyle(RowButton())
                    }
                    if shown.count < all.count {
                        Line()
                        Button {
                            hideKeyboard()
                            opened.insert(id)
                        } label: {
                            Text("Show all \(all.count)").text(.strong).foregroundStyle(Color.ink)
                        }.buttonStyle(RowButton())
                    }
                }
            }
        }
    }

    private func label(_ row: RowLabel) -> some View {
        HStack(spacing: 12) {
            row
            Spacer(minLength: 0)
            Chevron()
        }
    }

    /// The words that somebody looks for stand out, but not in the name of the field.
    private func marked(_ text: String, after start: Int = 0) -> AttributedString {
        var marked = AttributedString(text)
        let first = marked.index(marked.startIndex, offsetByCharacters: start)
        for word in words.split(whereSeparator: \.isWhitespace) {
            var from = first
            while from < marked.endIndex, let place = marked[from...].range(of: word, options: [.caseInsensitive, .diacriticInsensitive, .widthInsensitive]) {
                marked[place].backgroundColor = .glintSoft
                marked[place].foregroundColor = .ink
                from = place.upperBound
            }
        }
        return marked
    }
}
