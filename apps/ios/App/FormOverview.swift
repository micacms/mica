import MicaContent
import SwiftUI

/// A part of a long form, with a page of its own. The groups of the model give the parts.
struct FormSection: Identifiable {
    let title: String
    var nodes: [Node]
    var id: String { title }

    /// The fields without a group come together under "General", except for a list, a text or a file, which has its own name.
    static func all(in nodes: [Node]) -> [FormSection] {
        nodes.reduce(into: []) { all, node in
            let title = node.group ?? (Shown(node, nil).isAlone ? node.label : String(localized: "General"))
            if let index = all.firstIndex(where: { $0.title == title }) {
                all[index].nodes.append(node)
            } else {
                all.append(FormSection(title: title, nodes: [node]))
            }
        }
    }

    /// Nobody finds a field in it without a lot of scrolling. Only the model decides this, so that a form does not change while somebody fills it in.
    static func isLong(_ sections: [FormSection]) -> Bool {
        let count = { (node: Node) in node.localized == true ? 1 : node.nodes?.count ?? 1 }
        return sections.count >= 4 && sections.flatMap(\.nodes).map(count).reduce(0, +) >= 12
    }
}

/// The parts of a long form, each with what is in it.
struct FormOverview: View {
    let workspace: Workspace
    let editor: Editor
    /// The path of the group that has these parts; nil for the whole document.
    let place: String?
    let sections: [FormSection]
    @Binding var language: String?

    var body: some View {
        Section {
            ForEach(sections) { section in
                NavigationLink {
                    SectionPage(workspace: workspace, editor: editor, place: place, start: section.id, language: $language)
                } label: {
                    label(section, section.nodes.map { Shown($0, language) })
                }
            }
        }
    }

    private func label(_ section: FormSection, _ fields: [Shown]) -> some View {
        let words = fields.compactMap(words).joined(separator: " · ")
        let missing = fields.filter { $0.node.required && $0.node.isEmpty && !$0.node.locked }.map(\.label)
        let languages = Language.all(in: section.nodes)
        let here = languages.first { $0.id == language } ?? languages.first
        return HStack(spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                // The same sign as at the language.
                Text(verbatim: section.title + ((here?.missing ?? 0) > 0 ? " •" : "")).foregroundStyle(Color.ink)
                Group {
                    if let issue = fields.lazy.compactMap(\.node.firstIssue).first {
                        Issue(text: issue)
                    } else if !missing.isEmpty {
                        Text("Required: \(missing.joined(separator: ", "))")
                    } else if words.isEmpty {
                        Text("empty").foregroundStyle(Color.placeholder)
                    } else {
                        Text(verbatim: words)
                    }
                }.font(.subheadline).foregroundStyle(Color.inkSubtle).lineLimit(2)
            }
            if let picture = fields.lazy.flatMap({ $0.node.files ?? [] }).first(where: { $0.isImage && $0.path != nil })?.path {
                Spacer(minLength: 0)
                Picture(workspace: workspace, path: picture, side: 120).frame(width: 44, height: 44).clipShape(.rect(cornerRadius: 8))
            }
        }.multilineTextAlignment(.leading)
    }

    /// What a field has, in short; nil when it has nothing to say.
    private func words(_ field: Shown) -> String? {
        let node = field.node
        if node.isEmpty { return nil }
        if let rows = node.rows { return rows.map(\.title).joined(separator: ", ") }
        if let nodes = node.nodes { return nodes.compactMap { words(Shown($0, language)) }.joined(separator: " · ") }
        switch node.kind {
        case "boolean": return node.on == true ? field.label : nil
        case "number":
            let number = node.number.map { $0.formatted(.number.grouping(.never).precision(.fractionLength(0...10)).locale(Speech.shared.locale)) }
            return ([field.label] + [number, node.unit].compactMap { $0 }).joined(separator: " ")
        case "date": return DateInput.words(node)
        case "richText": return node.plain
        case "select", "relation", "tags":
            let options = editor.choices(node)
            return node.chosen?.map { one in options.first { $0.value == one }?.label ?? one }.joined(separator: ", ")
        case "media":
            let files = node.files ?? []
            if files.count == 1 { return files[0].alt.isEmpty ? files[0].path.map { ($0 as NSString).lastPathComponent } : files[0].alt }
            return files.allSatisfy(\.isImage) ? String(localized: "\(files.count) images") : String(localized: "\(files.count) files")
        case "location":
            return [node.latitude, node.longitude].compactMap { $0?.formatted(.number.precision(.fractionLength(4)).locale(Speech.shared.locale)) }
                .joined(separator: " / ")
        // The title of the page says it already.
        default: return node.text == editor.form.title ? nil : node.text
        }
    }
}

/// One part of a long form. The menu at the title goes to another part, without the way back.
private struct SectionPage: View {
    let workspace: Workspace
    let editor: Editor
    let place: String?
    let start: String
    @Binding var language: String?
    @State private var chosen: String?
    @State private var texts = Texts()

    /// A text is read once: while somebody writes, the form changes with each letter.
    private final class Texts { var read: [String: (text: RichText, blocks: [Choice])?] = [:] }

    var body: some View {
        let id = chosen ?? start
        let sections = FormSection.all(in: place.map { editor.form.screen($0)?.nodes ?? [] } ?? editor.form.nodes)
        Group { if let section = sections.first(where: { $0.id == id }) { page(section) } }
            .id(id)
            .toolbarTitleMenu {
                Picker("Section", selection: Binding(get: { id }, set: { go($0) })) {
                    ForEach(sections) { Text(verbatim: $0.title).tag($0.id) }
                }.pickerStyle(.inline)
            }
    }

    @ViewBuilder private func page(_ section: FormSection) -> some View {
        let node = section.nodes[0]
        let one = Shown(node, language).node
        if section.nodes.count == 1, one.kind == "richText", !one.locked, let (text, blocks) = text(of: one) {
            // Nothing else is on the page of a formatted text.
            RichTextScreen(workspace: workspace, editor: editor, node: one, label: section.title, text: text, blocks: blocks)
        } else if section.nodes.count == 1, node.nodes != nil, node.localized != true {
            // A group can have groups of its own.
            FormScreen(workspace: workspace, editor: editor, place: node.id, language: $language)
        } else {
            FormScreen(workspace: workspace, editor: editor, place: place, section: section.id, language: $language)
        }
    }

    private func text(of node: Node) -> (text: RichText, blocks: [Choice])? {
        if let known = texts.read[node.id] { return known }
        let new = editor.richText(node)
        texts.read[node.id] = .some(new)
        return new
    }

    private func go(_ id: String) {
        hideKeyboard()
        texts.read = [:]
        chosen = id
    }
}
