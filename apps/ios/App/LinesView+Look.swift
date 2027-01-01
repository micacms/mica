import MicaContent
import SwiftUI

/// How the lines look: the fonts, the lists and the pictures of the pieces.
extension LinesView {
    /// Gives each paragraph its look. Only what differs is set, so that the keyboard keeps its suggestions.
    func style(all isNew: Bool = false) {
        textStorage.beginEditing()
        // The lists of the lines above, so that numbers go on.
        var lists: [(kind: RichText.Kind, list: NSTextList)] = []
        let all = paragraphs
        let formats = all.map(format)
        let restyles = isNew
        for (index, range) in all.enumerated() {
            let format = formats[index]
            if format.isList {
                lists = Array(lists.prefix(format.depth + 1))
                if lists.count > format.depth, lists[format.depth].kind != format.kind || format.start != nil { lists.removeLast() }
                while lists.count <= format.depth { lists.append((format.kind, Self.list(format))) }
            } else {
                lists = []
            }
            let look = paragraphStyle(format, lists.map(\.list), isLast: index == all.count - 1 || !formats[index + 1].isList)
            if format.isFixed, case .fixed(let node) = format.kind {
                let place = NSRange(location: range.location, length: 1)
                if restyles || textStorage.attribute(.attachment, at: place.location, effectiveRange: nil) == nil {
                    textStorage.setAttributes([.attachment: piece(node), .format: format, .paragraphStyle: look], range: place)
                }
                if range.length > 1 {
                    textStorage.setAttributes(
                        [.format: format, .paragraphStyle: look, .font: font(format, [])],
                        range: NSRange(location: place.location + 1, length: range.length - 1))
                }
                continue
            }
            guard range.length > 0 else { continue }
            textStorage.enumerateAttributes(in: range) { old, part, _ in
                let new = attributes(format, RichText.Marks(rawValue: old[.marks] as? Int ?? 0), old[.address] as? String, old[.linkTitle] as? String, look)
                if restyles || !(old as NSDictionary).isEqual(to: new) { textStorage.setAttributes(new, range: part) }
            }
        }
        textStorage.endEditing()
    }

    static func list(_ format: Format) -> NSTextList {
        let list = NSTextList(markerFormat: format.kind == .number ? .init(rawValue: "{decimal}.") : format.depth % 2 == 0 ? .disc : .circle, options: 0)
        if let start = format.start { list.startingItemNumber = start }
        return list
    }

    private func scaled(_ size: CGFloat) -> CGFloat { UIFontMetrics(forTextStyle: .body).scaledValue(for: size, compatibleWith: traitCollection) }

    func font(_ format: Format, _ marks: RichText.Marks) -> UIFont {
        var (weight, size): (UIFont.Weight, CGFloat) = (.regular, 17)
        if case .heading(let level) = format.kind { (weight, size) = (.semibold, level <= 2 ? 24 : level == 3 ? 20 : 17) }
        if marks.contains(.bold) { weight = .semibold }
        let isCode = marks.contains(.code)
        let font = isCode ? UIFont.monospacedSystemFont(ofSize: scaled(size - 2), weight: .regular) : .systemFont(ofSize: scaled(size), weight: weight)
        guard marks.contains(.italic) else { return font }
        let traits = font.fontDescriptor.symbolicTraits.union(.traitItalic)
        return font.fontDescriptor.withSymbolicTraits(traits).map { UIFont(descriptor: $0, size: font.pointSize) } ?? font
    }

    func paragraphStyle(_ format: Format, _ lists: [NSTextList], isLast: Bool = false) -> NSParagraphStyle {
        let style = NSMutableParagraphStyle()
        style.lineSpacing = 4
        style.paragraphSpacing = isLine ? 0 : format.isList && !isLast ? 4 : 12
        if case .heading = format.kind {
            style.paragraphSpacingBefore = 8
            style.paragraphSpacing = 6
        }
        if format.isList {
            let indent = scaled(22) * CGFloat(format.depth + 1)
            style.textLists = lists
            style.firstLineHeadIndent = indent
            style.headIndent = indent
        }
        if format.kind == .quote {
            style.firstLineHeadIndent = 20
            style.headIndent = 20
            style.tailIndent = -20
        }
        return style
    }

    func attributes(_ format: Format, _ marks: RichText.Marks, _ link: String?, _ title: String?, _ look: NSParagraphStyle) -> [NSAttributedString.Key: Any] {
        var all = Self.own(marks, link, title)
        all[.format] = format
        all[.paragraphStyle] = look
        all[.font] = font(format, marks)
        all[.foregroundColor] = link != nil ? UIColor.malachite : format.kind == .quote ? .inkMuted : .ink
        if link != nil { all[.underlineStyle] = NSUnderlineStyle.single.rawValue }
        if marks.contains(.strike) { all[.strikethroughStyle] = NSUnderlineStyle.single.rawValue }
        if marks.contains(.code) { all[.backgroundColor] = UIColor.strataSoft }
        return all
    }

    func piece(_ node: JSON) -> NSTextAttachment {
        let face = face(node)
        let attachment = NSTextAttachment()
        let image = face.image(width: max(200, (width > 0 ? width : 390) - 34), hasHandle: !isLocked, traits: traitCollection)
        attachment.image = image
        attachment.bounds = CGRect(origin: .zero, size: image.size)
        attachment.accessibilityLabel = face.label
        return attachment
    }
}
