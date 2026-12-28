import MicaContent
import SwiftUI

/// The search in the whole website: each part with its best hits, and then the files of the library.
struct SearchView: View {
    let workspace: Workspace
    @State private var words = ""
    /// What the search has for the last words; nil without a search.
    @State private var found: (words: String, result: Found)?
    @State private var failure: String?
    /// The parts that show all their hits.
    @State private var opened: Set<String> = []
    private static let few = 5

    private var isSearching: Bool { !words.allSatisfy(\.isWhitespace) }
    private struct Need: Equatable { let words: String, version: Int }

    var body: some View {
        ListPage(title: String(localized: "Search"), isLarge: true) {
            if let failure { Notice(kind: .error, text: Text(verbatim: failure)).bare() }
            if isSearching, let found { hits(found.result, found.words) }
        }
        .overlay {
            if !isSearching {
                ContentUnavailableView(
                    "Search the website", systemImage: "magnifyingglass",
                    description: Text("The search looks at the titles, the texts, the linked entries and the names of the files."))
            } else if let found, found.result.isEmpty {
                ContentUnavailableView.search(text: found.words)
            } else if found == nil, failure == nil {
                Waiting()
            }
        }
        .searchable(text: $words, prompt: "Search the website").autocorrectionDisabled()
        .task(id: Need(words: words, version: workspace.version)) { await search() }
        .onChange(of: words) { opened = [] }
    }

    private func search() async {
        failure = nil
        guard isSearching else {
            found = nil
            // It reads the content before the first letter.
            _ = try? await workspace.search("")
            return
        }
        // Not for each letter of a quick hand
        try? await Task.sleep(for: .milliseconds(found == nil ? 0 : 80))
        guard !Task.isCancelled else { return }
        do {
            let result = try await workspace.search(words)
            if !Task.isCancelled { found = (words, result) }
        } catch { if !Task.isCancelled { (found, failure) = (nil, error.localizedDescription) } }
    }

    @ViewBuilder private func hits(_ found: Found, _ words: String) -> some View {
        ForEach(found.groups, id: \.[0].part) { hits in
            if let part = workspace.parts.first(where: { $0.name == hits[0].part }) {
                section(part.name, Text(verbatim: part.label), hits) { hit in
                    NavigationLink(value: Route.entry(part.name, hit.entry)) {
                        RowLabel(
                            workspace: workspace, title: marked(hit.title, words),
                            summary: hit.text.map { marked("\(hit.field ?? ""): \($0)", words, after: (hit.field ?? "").count + 2) } ?? AttributedString(),
                            thumbnail: hit.image)
                    }
                }
            }
        }
        if !found.files.isEmpty {
            section("/media", Text("Media"), found.files) { file in
                NavigationLink(value: Route.file(file.path)) {
                    RowLabel(
                        workspace: workspace, title: marked(file.name, words), summary: AttributedString(file.folder), thumbnail: file.isImage ? file.path : nil
                    )
                }
            }
        }
    }

    private func section<One: Identifiable>(_ id: String, _ title: Text, _ all: [One], @ViewBuilder row: @escaping (One) -> some View) -> some View {
        Section {
            ForEach(opened.contains(id) || all.count <= Self.few + 1 ? all : Array(all.prefix(Self.few))) { row($0) }
            if !opened.contains(id), all.count > Self.few + 1 { Button("Show all \(all.count)") { withAnimation { _ = opened.insert(id) } } }
        } header: {
            title
        }
    }

    /// The words that somebody looks for stand out, but not in the name of the field.
    private func marked(_ text: String, _ words: String, after start: Int = 0) -> AttributedString {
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
