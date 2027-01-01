import MicaContent
import SwiftUI

/// The format of a paragraph, on each of its characters.
final class Format: NSObject {
    let kind: RichText.Kind, depth: Int, start: Int?
    /// Tells a piece from another one that looks the same.
    let id: UUID?
    init(_ kind: RichText.Kind, depth: Int = 0, start: Int? = nil, id: UUID? = nil) {
        self.kind = kind
        self.depth = depth
        self.start = start
        if case .fixed = kind { self.id = id ?? UUID() } else { self.id = nil }
    }
    override func isEqual(_ other: Any?) -> Bool {
        (other as? Format).map { $0.kind == kind && $0.depth == depth && $0.start == start && $0.id == id } ?? false
    }
    override var hash: Int { kind.hashValue }
    var isList: Bool { kind == .bullet || kind == .number }
    var isFixed: Bool { if case .fixed = kind { true } else { false } }
}

extension NSAttributedString.Key {
    static let format = NSAttributedString.Key("mica.format"), marks = NSAttributedString.Key("mica.marks"),
        address = NSAttributedString.Key("mica.link"), linkTitle = NSAttributedString.Key("mica.title")
}

/// Gives the gestures of iOS the steps of the text view. The text view of the system also reports its own steps here, which do not know the formats.
private final class Steering: UndoManager {
    weak var view: LinesView?
    init(_ view: LinesView) {
        self.view = view
        super.init()
        levelsOfUndo = 1
    }
    override var canUndo: Bool { MainActor.assumeIsolated { view?.canGoBack ?? false } }
    override var canRedo: Bool { MainActor.assumeIsolated { view?.canGoOn ?? false } }
    override func undo() { MainActor.assumeIsolated { view?.goBack() } }
    override func redo() { MainActor.assumeIsolated { view?.goOn() } }
}

/// The text view. A paragraph is a line of `RichText`. The view keeps the format in attributes of its own, and makes the look from them.
final class LinesView: UITextView, UITextViewDelegate {
    var onChange: (RichText) -> Void = { _ in }
    let tools: TextTools
    let face: (JSON) -> PieceFace
    var pictures = 0 {
        didSet {
            if pictures != oldValue {
                hasNewPictures = true
                drawPictures()
            }
        }
    }
    private var hasNewPictures = false
    let isLine: Bool, isLocked: Bool
    /// The format of the last line while it is empty: it has no character to keep it.
    private var tail = Format(.text)
    typealias Step = (text: NSAttributedString, tail: Format, selection: NSRange)
    private var steps: [Step] = [], undone: [Step] = []
    private lazy var steering = Steering(self)
    private var isTyping = false
    /// The piece whose changes are all one step.
    var changing: UUID?
    var width: CGFloat = 0
    var drag: Drag?
    private(set) var touch: PieceTouch?
    static let piece = "\u{FFFC}"

    init(tools: TextTools, face: @escaping (JSON) -> PieceFace, isLine: Bool = false, isLocked: Bool = false) {
        self.tools = tools
        self.face = face
        self.isLine = isLine
        self.isLocked = isLocked
        super.init(frame: .zero, textContainer: nil)
        tools.view = self
        delegate = self
        backgroundColor = .clear
        tintColor = .malachite
        textContainerInset = UIEdgeInsets(top: 16, left: 12, bottom: 48, right: 12)
        alwaysBounceVertical = true
        if isLine {
            textContainerInset = .zero
            textContainer.lineFragmentPadding = 0
            isScrollEnabled = false
        } else {
            touch = PieceTouch(self)
        }
        keyboardDismissMode = .interactive
        allowsEditingTextAttributes = false
        registerForTraitChanges([UITraitPreferredContentSizeCategory.self, UITraitUserInterfaceStyle.self]) { (view: Self, _: UITraitCollection) in
            view.style(all: true)
        }
    }
    required init?(coder: NSCoder) { fatalError() }

    /// The pieces are as wide as the text.
    override func layoutSubviews() {
        super.layoutSubviews()
        guard !isLine, bounds.width > 0, bounds.width != width else { return }
        width = bounds.width
        style(all: true)
    }

    // MARK: The text and its lines

    func show(_ text: RichText) {
        let all = NSMutableAttributedString()
        for (index, line) in text.lines.enumerated() {
            let format = Format(line.kind, depth: line.depth, start: line.start)
            let start = all.length
            if format.isFixed { all.append(NSAttributedString(string: Self.piece)) }
            for run in line.runs { all.append(NSAttributedString(string: run.text, attributes: Self.own(run.marks, run.link, run.title))) }
            if index < text.lines.count - 1 { all.append(NSAttributedString(string: "\n")) } else { tail = format }
            all.addAttribute(.format, value: format, range: NSRange(location: start, length: all.length - start))
        }
        if text.lines.isEmpty { tail = Format(.text) }
        textStorage.setAttributedString(all)
        // There is always a place to write after a table.
        if tail.isFixed {
            textStorage.append(NSAttributedString(string: "\n", attributes: [.format: tail]))
            tail = Format(.text)
        }
        style(all: true)
        follow()
    }

    /// Shows a text that somebody else changed.
    func start(_ text: RichText) {
        steps = []
        undone = []
        isTyping = false
        changing = nil
        show(text)
        selectedRange = NSRange(location: textStorage.length, length: 0)
    }

    static func own(_ marks: RichText.Marks, _ link: String?, _ title: String? = nil) -> [NSAttributedString.Key: Any] {
        var own: [NSAttributedString.Key: Any] = [:]
        if !marks.isEmpty { own[.marks] = marks.rawValue }
        if let link { own[.address] = link }
        if let title { own[.linkTitle] = title }
        return own
    }

    var paragraphs: [NSRange] {
        let text = textStorage.string as NSString
        var found: [NSRange] = []
        var place = 0
        while place < text.length {
            let range = text.paragraphRange(for: NSRange(location: place, length: 0))
            found.append(range)
            place = NSMaxRange(range)
        }
        if text.length == 0 || text.hasSuffix("\n") { found.append(NSRange(location: text.length, length: 0)) }
        return found
    }

    func paragraph(at place: Int) -> NSRange {
        let text = textStorage.string as NSString
        return place == text.length && (text.length == 0 || text.hasSuffix("\n"))
            ? NSRange(location: place, length: 0) : text.paragraphRange(for: NSRange(location: place, length: 0))
    }

    private func words(_ range: NSRange) -> String {
        (textStorage.string as NSString).substring(with: range).trimmingCharacters(in: CharacterSet(charactersIn: "\n"))
    }

    func format(_ range: NSRange) -> Format {
        guard range.length > 0 else { return tail.isFixed ? Format(.text) : tail }
        let format = textStorage.attribute(.format, at: range.location, effectiveRange: nil) as? Format ?? Format(.text)
        // A paragraph that lost its table is a text again.
        return format.isFixed && !words(range).hasPrefix(Self.piece) ? Format(.text) : format
    }

    var content: RichText {
        RichText(
            paragraphs.map { range in
                let format = format(range)
                var runs: [RichText.Run] = []
                if !format.isFixed {
                    let inside = NSRange(location: range.location, length: (words(range) as NSString).length)
                    textStorage.enumerateAttributes(in: inside) { attributes, part, _ in
                        let text = (textStorage.string as NSString).substring(with: part).replacingOccurrences(of: Self.piece, with: "")
                        runs.append(
                            RichText.Run(
                                text, RichText.Marks(rawValue: attributes[.marks] as? Int ?? 0), link: attributes[.address] as? String,
                                title: attributes[.linkTitle] as? String))
                    }
                }
                return RichText.Line(format.kind, depth: format.depth, start: format.start, runs)
            })
    }

    // MARK: Changes

    /// Before a change: a step to go back to. Typing without a pause is one step.
    func remember(typing: Bool = false) {
        if typing, isTyping { return }
        isTyping = typing
        changing = nil
        steps.append(now)
        undone = []
        if steps.count > 60 { steps.removeFirst() }
    }

    private var now: Step { (NSAttributedString(attributedString: textStorage), tail, selectedRange) }
    var canGoBack: Bool { !steps.isEmpty }
    var canGoOn: Bool { !undone.isEmpty }

    func goBack() {
        guard let step = steps.popLast() else { return }
        undone.append(now)
        show(step)
    }

    func goOn() {
        guard let step = undone.popLast() else { return }
        steps.append(now)
        show(step)
    }

    /// Not in a word that the keyboard still builds: then it comes with the next change.
    private func drawPictures() {
        guard hasNewPictures, markedTextRange == nil else { return }
        hasNewPictures = false
        style(all: true)
    }

    private func show(_ step: Step) {
        isTyping = false
        changing = nil
        textStorage.setAttributedString(step.text)
        tail = step.tail
        // An image can be here that was not when this step was made.
        style(all: true)
        selectedRange = step.selection
        changed()
    }

    func changed() {
        style()
        onChange(content)
        follow()
    }

    private func setFormat(_ format: Format, _ range: NSRange) {
        if range.length > 0 { textStorage.addAttribute(.format, value: format, range: range) }
        if NSMaxRange(range) == textStorage.length, range.length == 0 || !textStorage.string.hasSuffix("\n") { tail = format }
    }

    private var selectedParagraphs: [NSRange] {
        paragraphs.filter {
            $0.location <= NSMaxRange(selectedRange)
                && (NSMaxRange($0) > selectedRange.location || $0.location == selectedRange.location || $0.length == 0
                    || (NSMaxRange($0) == selectedRange.location && !words($0).isEmpty && NSMaxRange($0) == textStorage.length
                        && !textStorage.string.hasSuffix("\n")))
        }
    }

    func setKind(_ kind: RichText.Kind) {
        remember()
        for range in selectedParagraphs {
            let old = format(range)
            guard !old.isFixed else { continue }
            setFormat(Format(kind, depth: old.isList && (kind == .bullet || kind == .number) ? old.depth : 0), range)
        }
        changed()
    }

    func toggle(_ mark: RichText.Marks) {
        var marks = tools.marks
        if marks.contains(mark) { marks.remove(mark) } else { marks.insert(mark) }
        if selectedRange.length > 0 {
            remember()
            let isOn = marks.contains(mark)
            textStorage.enumerateAttribute(.marks, in: selectedRange) { old, part, _ in
                var now = RichText.Marks(rawValue: old as? Int ?? 0)
                if isOn { now.insert(mark) } else { now.remove(mark) }
                textStorage.addAttribute(.marks, value: now.rawValue, range: part)
            }
            changed()
        } else {
            tools.marks = marks
            type(marks, nil)
        }
    }

    func setLink(_ link: String?) {
        var range = selectedRange
        if tools.link != nil, textStorage.length > 0 {
            // The cursor in a link means the whole link.
            var whole = NSRange()
            let place = min(max(0, range.length == 0 ? range.location - 1 : range.location), textStorage.length - 1)
            if textStorage.attribute(.address, at: place, longestEffectiveRange: &whole, in: NSRange(location: 0, length: textStorage.length)) != nil {
                range = range.length == 0 ? whole : NSUnionRange(range, whole)
            }
        }
        guard range.length > 0 else { return }
        remember()
        // The title was for the old address.
        if link != tools.link { textStorage.removeAttribute(.linkTitle, range: range) }
        if let link { textStorage.addAttribute(.address, value: link, range: range) } else { textStorage.removeAttribute(.address, range: range) }
        changed()
    }

    /// The format of what somebody types next.
    private func type(_ marks: RichText.Marks, _ link: String?, _ title: String? = nil) {
        let range = paragraph(at: selectedRange.location)
        let format = format(range)
        let look = range.length > 0 ? textStorage.attribute(.paragraphStyle, at: range.location, effectiveRange: nil) as? NSParagraphStyle : nil
        typingAttributes = attributes(
            format.isFixed ? Format(.text) : format, marks, link, title,
            look ?? paragraphStyle(format, format.isList ? (0...format.depth).map { _ in Self.list(format) } : []))
    }

    /// Shows the format at the cursor in the tools, and types with it.
    func follow() {
        let range = paragraph(at: selectedRange.location)
        let format = format(range)
        // The format of the letter before the cursor, or of the selection.
        let place = selectedRange.length > 0 ? selectedRange.location : selectedRange.location > range.location ? selectedRange.location - 1 : range.location
        let own = place < NSMaxRange(range) && !(words(range).isEmpty) ? textStorage.attributes(at: place, effectiveRange: nil) : [:]
        tools.marks = RichText.Marks(rawValue: own[.marks] as? Int ?? 0)
        tools.link = own[.address] as? String
        tools.kind = format.kind
        tools.hasSelection = selectedRange.length > 0
        tools.canUndo = !steps.isEmpty
        // After the end of a link, the next letter is not a part of it.
        let isInside =
            tools.link != nil && selectedRange.location < NSMaxRange(range) && selectedRange.location < textStorage.length
            && textStorage.attribute(.address, at: selectedRange.location, effectiveRange: nil) as? String == tools.link
        type(tools.marks, isInside ? tools.link : nil, isInside ? own[.linkTitle] as? String : nil)
    }

    // MARK: Keys

    /// The steps of this view, for the gestures of iOS: a shake, and three fingers.
    override var undoManager: UndoManager? { steering }

    override func insertText(_ text: String) {
        if text.plainLines.contains("\n") { _ = textView(self, shouldChangeTextIn: selectedRange, replacementText: text) } else { super.insertText(text) }
    }

    override func deleteBackward() {
        let range = paragraph(at: selectedRange.location)
        let format = format(range)
        guard selectedRange.length == 0, selectedRange.location == range.location else { return super.deleteBackward() }
        if format.kind != .text, !format.isFixed {
            // At the start of a list or a heading, the first step back takes the format away.
            remember()
            setFormat(format.isList && format.depth > 0 ? Format(format.kind, depth: format.depth - 1) : Format(.text), range)
            return changed()
        }
        if range.location > 0 {
            let above = paragraph(at: range.location - 1)
            if self.format(above).isFixed {
                // Text cannot join a table: the step back takes the table away.
                remember()
                textStorage.deleteCharacters(in: above)
                selectedRange = NSRange(location: above.location, length: 0)
                return changed()
            }
        }
        super.deleteBackward()
    }

    func textView(_ textView: UITextView, shouldChangeTextIn range: NSRange, replacementText text: String) -> Bool {
        // A paste from another system or from a program for letters. The sign of a piece belongs only to this view.
        let plain = text.plainLines.replacingOccurrences(of: Self.piece, with: "")
        if plain != text {
            selectedRange = range
            if !plain.isEmpty { insert(plain) }
            return false
        }
        if isLine, text.contains(where: \.isNewline) {
            // A cell of a table is one line.
            if text == "\n" { resignFirstResponder() } else { insert(text.split(whereSeparator: \.isNewline).joined(separator: " ")) }
            return false
        }
        let first = paragraph(at: range.location)
        let last = paragraph(at: NSMaxRange(range))
        let format = format(first)
        let before = words(NSRange(location: first.location, length: range.location - first.location))
        let after = words(NSRange(location: NSMaxRange(range), length: NSMaxRange(last) - NSMaxRange(range)))
        // A table and the like stay alone on their line.
        if before.contains(Self.piece), !(text + after).isEmpty, !text.hasPrefix("\n") {
            guard range.length == 0, after.isEmpty else { return false }
            insert("\n")
            insert(text)
            return false
        }
        if after.contains(Self.piece), !(before + text).isEmpty, !(before.isEmpty && text == "\n") {
            guard range.length == 0, before.isEmpty else { return false }
            insert("\n")
            selectedRange.location -= 1
            insert(text)
            return false
        }
        if text == "\n", range.length == 0, format.isList || format.kind == .quote, words(first).isEmpty {
            // Return on an empty line ends the list.
            remember()
            setFormat(format.isList && format.depth > 0 ? Format(format.kind, depth: format.depth - 1) : Format(.text), first)
            changed()
            return false
        }
        if text.contains("\n") {
            addLines(text, in: range, format, before: before, after: after)
            return false
        }
        remember(typing: text.count == 1 && text != " ")
        return true
    }

    /// Return, and a paste of several lines. The view does this itself: the system adds signs of its own to a list.
    private func addLines(_ text: String, in range: NSRange, _ format: Format, before: String, after: String) {
        remember()
        let marks = Self.own(tools.marks, nil)
        inputDelegate?.textWillChange(self)
        let new = NSMutableAttributedString(string: text, attributes: marks)
        let above = format.isFixed ? Format(.text) : format
        new.addAttribute(.format, value: before.isEmpty || !format.isFixed ? above : format, range: NSRange(location: 0, length: new.length))
        let isAtEnd = NSMaxRange(range) == textStorage.length
        textStorage.replaceCharacters(in: range, with: new)
        let place = range.location + new.length
        // The new lines go on with the list; after a heading comes a text.
        let isHeading = if case .heading = format.kind { true } else { false }
        let next = isHeading && after.isEmpty || format.isFixed ? Format(.text) : Format(format.kind, depth: format.depth)
        var line = (textStorage.string as NSString).range(of: "\n", range: NSRange(location: range.location, length: new.length)).location + 1
        while line <= place {
            let inside = paragraph(at: line)
            if !words(inside).hasPrefix(Self.piece) { setFormat(next, inside) }
            if inside.length == 0 || NSMaxRange(inside) <= line { break }
            line = NSMaxRange(inside)
        }
        if isAtEnd, textStorage.string.hasSuffix("\n") { tail = next }
        inputDelegate?.textDidChange(self)
        selectedRange = NSRange(location: place, length: 0)
        changed()
        scrollRangeToVisible(selectedRange)
    }

    /// Types a text, by the rules of the keys.
    func insert(_ text: String) {
        if textView(self, shouldChangeTextIn: selectedRange, replacementText: text) { insertText(text) }
    }

    func textViewDidChange(_ textView: UITextView) {
        // A word that the keyboard still builds stays as it is.
        guard markedTextRange == nil else { return }
        // All letters of a paragraph have its format, also those that came with a paste.
        for range in paragraphs where range.length > 0 { textStorage.addAttribute(.format, value: format(range), range: range) }
        if !textStorage.string.hasSuffix("\n"), let last = paragraphs.last, last.length > 0 { tail = format(last) }
        changed()
        drawPictures()
    }

    func textViewDidChangeSelection(_ textView: UITextView) { if markedTextRange == nil { follow() } }
    func textViewDidBeginEditing(_ textView: UITextView) {
        tools.view = self
        tools.isActive = true
        follow()
    }
    func textViewDidEndEditing(_ textView: UITextView) {
        tools.isActive = false
        isTyping = false
    }

}
