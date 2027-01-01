import MicaContent
import SwiftUI

/// The images, blocks and tables between the lines.
extension LinesView {
    // MARK: Pieces

    /// The place of a piece in the text.
    private func place(of id: UUID) -> (line: Int, range: NSRange, node: JSON)? {
        for (line, range) in paragraphs.enumerated() {
            let format = format(range)
            if format.id == id, case .fixed(let node) = format.kind { return (line, range, node) }
        }
        return nil
    }

    private func top(_ place: Int) -> CGFloat { position(from: beginningOfDocument, offset: place).map { caretRect(for: $0).minY } ?? 0 }

    private func frame(of range: NSRange) -> CGRect {
        guard let start = position(from: beginningOfDocument, offset: range.location), let end = position(from: start, offset: 1),
            let piece = textRange(from: start, to: end)
        else { return .zero }
        return firstRect(for: piece)
    }

    func piece(at point: CGPoint) -> (id: UUID, isHandle: Bool)? {
        guard let near = closestPosition(to: point) else { return nil }
        let range = paragraph(at: offset(from: beginningOfDocument, to: near))
        let frame = frame(of: range)
        guard range.length > 0, let id = format(range).id, frame.contains(point) else { return nil }
        guard isEditable, point.x > frame.maxX - PieceFace.handle, case .fixed(let node) = format(range).kind else { return (id, false) }
        // Below the line with the name, a finger scrolls the page.
        return (id, point.y < frame.minY + face(node).bar(traitCollection))
    }

    func open(_ id: UUID) {
        guard isEditable, let place = place(of: id), face(place.node).opens else { return }
        changing = nil
        tools.open(place.node, at: id)
    }

    /// Puts a piece after the paragraph with the cursor.
    func insert(piece: JSON) -> UUID? {
        remember()
        var text = content
        let place = selectedRange.location
        let line = text.insert(piece, at: paragraphs.lastIndex { $0.location <= place } ?? 0)
        rebuild(text, line: line)
        changing = format(paragraphs[line]).id
        return changing
    }

    func replace(_ id: UUID, _ piece: JSON) {
        guard let place = place(of: id), place.node != piece else { return }
        if changing != id {
            remember()
            changing = id
        }
        textStorage.removeAttribute(.attachment, range: place.range)
        textStorage.addAttribute(.format, value: Format(.fixed(piece), id: id), range: place.range)
        changed()
    }

    func remove(_ id: UUID) {
        guard let place = place(of: id) else { return }
        remember()
        textStorage.deleteCharacters(in: place.range)
        selectedRange = NSRange(location: place.range.location, length: 0)
        changed()
    }

    /// Shows a text with other lines at the same place of the page, with the cursor after a line.
    private func rebuild(_ text: RichText, line: Int) {
        let offset = contentOffset
        show(text)
        let all = paragraphs
        selectedRange = NSRange(location: line + 1 < all.count ? all[line + 1].location : textStorage.length, length: 0)
        contentOffset = offset
        onChange(content)
        follow()
    }

    // MARK: The drag of a piece

    struct Drag {
        let line: Int, from: Int, gaps: [CGFloat], start: CGFloat, lift: UIImageView, mark: UIView
        var gap: Int
    }

    func lift(_ id: UUID, _ y: CGFloat) {
        guard let place = place(of: id), let from = content.sections.firstIndex(where: { $0.contains(place.line) }) else { return }
        let all = paragraphs
        let frame = frame(of: place.range)
        let gaps = content.sections.map { top(all[$0.lowerBound].location) } + [caretRect(for: endOfDocument).maxY]
        // Only the line with the name follows the finger, so that the text below stays in sight.
        let picture = (textStorage.attribute(.attachment, at: place.range.location, effectiveRange: nil) as? NSTextAttachment)?.image ?? UIImage()
        let size = CGSize(width: picture.size.width, height: min(picture.size.height, face(place.node).bar(traitCollection)))
        let lift = UIImageView(image: UIGraphicsImageRenderer(size: size).image { _ in picture.draw(at: .zero) })
        lift.frame = CGRect(origin: CGPoint(x: textContainerInset.left + textContainer.lineFragmentPadding, y: frame.minY), size: size)
        lift.alpha = 0.9
        lift.layer.shadowOpacity = 0.2
        lift.layer.shadowRadius = 8
        lift.layer.shadowOffset = CGSize(width: 0, height: 2)
        let mark = UIView(frame: CGRect(x: lift.frame.minX, y: 0, width: lift.frame.width, height: 3))
        mark.backgroundColor = .malachite
        mark.layer.cornerRadius = 1.5
        mark.isHidden = true
        addSubview(lift)
        addSubview(mark)
        drag = Drag(line: place.line, from: from, gaps: gaps, start: y - frame.minY, lift: lift, mark: mark, gap: from)
        UIImpactFeedbackGenerator(style: .light).impactOccurred()
    }

    func drag(to y: CGFloat) {
        guard var now = drag else { return }
        now.lift.frame.origin.y = y - now.start
        // The finger holds the top line of the piece.
        let gap = now.gaps.indices.min { abs(now.gaps[$0] - y) < abs(now.gaps[$1] - y) } ?? now.from
        if gap != now.gap { UISelectionFeedbackGenerator().selectionChanged() }
        now.gap = gap
        now.mark.isHidden = gap == now.from || gap == now.from + 1
        now.mark.frame.origin.y = now.gaps[gap] + (gap == now.gaps.count - 1 ? 4 : -8)
        drag = now
    }

    func drop(_ isDone: Bool) {
        guard let end = drag else { return }
        drag = nil
        end.mark.removeFromSuperview()
        end.lift.removeFromSuperview()
        if isDone { move(section: end.from, to: end.gap > end.from ? end.gap - 1 : end.gap) }
    }

    private func move(section from: Int, to: Int) {
        var text = content
        guard from != to, text.sections.indices.contains(to) else { return }
        remember()
        let line = text.moveSection(from: from, to: to)
        rebuild(text, line: line)
    }

    /// Nobody can tap or drag a picture in a text with VoiceOver.
    override var accessibilityCustomActions: [UIAccessibilityCustomAction]? {
        get {
            guard isEditable, !isLine else { return super.accessibilityCustomActions }
            let sections = content.sections
            return paragraphs.enumerated().flatMap { line, range -> [UIAccessibilityCustomAction] in
                let format = format(range)
                guard let id = format.id, case .fixed(let node) = format.kind, let section = sections.firstIndex(where: { $0.contains(line) }) else {
                    return []
                }
                let face = face(node)
                var all: [UIAccessibilityCustomAction] = []
                if face.opens {
                    all.append(
                        .init(name: String(localized: "Open: \(face.label)")) { [weak self] _ in
                            self?.open(id)
                            return true
                        })
                }
                if section > 0 {
                    all.append(
                        .init(name: String(localized: "Move up: \(face.label)")) { [weak self] _ in
                            self?.move(section: section, to: section - 1)
                            return true
                        })
                }
                if section < sections.count - 1 {
                    all.append(
                        .init(name: String(localized: "Move down: \(face.label)")) { [weak self] _ in
                            self?.move(section: section, to: section + 1)
                            return true
                        })
                }
                return all
            }
        }
        set { super.accessibilityCustomActions = newValue }
    }
}
