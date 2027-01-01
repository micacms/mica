import MicaContent
import SwiftUI

/// A file that is not an image: its name, its type and its size. A tap shows it.
struct FileCard: View {
    let workspace: Workspace
    let path: String
    @State private var shown: URL?
    @State private var loads = false
    @State private var hasFailed = false
    /// The last tap on any file: only that one opens.
    private static var last = 0

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Button {
                hideKeyboard()
                loads = true
                hasFailed = false
                Self.last += 1
                let mine = Self.last
                Task {
                    let copy = await workspace.preview(path)
                    loads = false
                    hasFailed = copy == nil
                    if mine == Self.last { shown = copy }
                }
            } label: {
                HStack(spacing: 12) {
                    FileMark(path: path).frame(width: 44, height: 44)
                    VStack(alignment: .leading, spacing: 1) {
                        Text(verbatim: (path as NSString).lastPathComponent).foregroundStyle(Color.ink).lineLimit(2)
                        if let size = workspace.size(path) {
                            Text(verbatim: size.formatted(.byteCount(style: .file).locale(Speech.shared.locale)))
                                .font(.subheadline).foregroundStyle(Color.inkSubtle)
                        }
                    }
                    .multilineTextAlignment(.leading)
                    Spacer(minLength: 0)
                    if loads { ProgressView() } else { Image(systemName: "eye").foregroundStyle(Color.malachite) }
                }
                .contentShape(.rect)
            }
            .buttonStyle(.plain).disabled(loads).accessibilityHint("Shows the file")
            if hasFailed { Issue(text: String(localized: "The file is not on this phone yet. Try again when you have a connection.")) }
        }
        .quickLookPreview($shown)
        .onChange(of: shown) { old, new in if new == nil, let old { try? FileManager.default.removeItem(at: old) } }
    }
}

/// A file that is not an image, in the place where an image has its picture.
struct FileMark: View {
    let path: String
    var body: some View {
        VStack(spacing: 2) {
            Image(systemName: "doc").font(.system(size: 18))
            Text(verbatim: (path as NSString).pathExtension.uppercased()).font(.system(size: 10, weight: .semibold)).lineLimit(1).minimumScaleFactor(0.6)
        }
        .foregroundStyle(Color.inkMuted).padding(2).frame(maxWidth: .infinity, maxHeight: .infinity).background(Color.ground)
        .clipShape(.rect(cornerRadius: 6)).overlay { RoundedRectangle(cornerRadius: 6).strokeBorder(Color.line) }.accessibilityHidden(true)
    }
}
