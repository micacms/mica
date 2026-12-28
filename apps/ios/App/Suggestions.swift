import FoundationModels
import MicaContent
import SwiftUI
import Translation

// What the models on this iPhone suggest. No text and no photo leaves the phone, and a person reads each suggestion before it goes to the website.

struct PhotoHint: View { var body: some View { Help("From the photo. Check it before you publish.").frame(maxWidth: .infinity, alignment: .leading) } }
struct SuggestionHint: View {
    var body: some View { Help("A suggestion of this iPhone. Read it before you publish.").frame(maxWidth: .infinity, alignment: .leading) }
}

/// The name of a language in the language of the app.
private func name(_ language: String) -> String { Speech.shared.locale.localizedString(forIdentifier: language) ?? language.uppercased() }

/// Texts that wait for their translation.
private struct TranslationJob: Equatable {
    let id = UUID()
    let from: String, to: String
    let texts: [String]
    let done: @MainActor ([String]) -> Void
    let failed: @MainActor (any Error) -> Void
    static func == (a: Self, b: Self) -> Bool { a.id == b.id }

    /// iOS knows the two languages, or can get them.
    static func isPossible(from: String, to: String) async -> Bool {
        guard #available(iOS 18, macCatalyst 26, *) else { return false }
        return await LanguageAvailability().status(from: .init(identifier: from), to: .init(identifier: to)) != .unsupported
    }
}

/// iOS translates for a view: it asks there when it must first load a language.
@available(iOS 18, macCatalyst 26, *)
private struct Translator: ViewModifier {
    @Binding var job: TranslationJob?
    @State private var languages: TranslationSession.Configuration?

    func body(content: Content) -> some View {
        content
            .onChange(of: job, initial: true) { languages = job.map { .init(source: .init(identifier: $0.from), target: .init(identifier: $0.to)) } }
            .translationTask(languages) { session in
                guard let now = job else { return }
                do {
                    let answers = try await session.translations(from: now.texts.enumerated().map { .init(sourceText: $1, clientIdentifier: "\($0)") })
                    let texts = Dictionary(answers.map { ($0.clientIdentifier, $0.targetText) }) { first, _ in first }
                    guard job == now else { return }
                    now.done(now.texts.indices.map { localSpelling(texts["\($0)"] ?? "", language: now.to, region: Locale.current.region?.identifier) })
                } catch { if job == now { now.failed(error) } }
                if job == now { job = nil }
            }
    }
}

extension View {
    @ViewBuilder fileprivate func translates(_ job: Binding<TranslationJob?>) -> some View {
        if #available(iOS 18, macCatalyst 26, *) { modifier(Translator(job: job)) } else { self }
    }
}

/// Translates the empty texts of a form from a language that has them.
struct TranslateButton: View {
    let editor: Editor
    let missing: MissingTexts?
    @State private var job: TranslationJob?
    @State private var isPossible = false
    @State private var hasFailed = false
    @Environment(Shell.self) private var shell: Shell?

    var body: some View {
        // It stays while there is nothing to do, so that the work ends in the same view.
        VStack(alignment: .leading, spacing: 6) {
            if let missing, isPossible {
                Button {
                    hideKeyboard()
                    start(missing)
                } label: {
                    HStack(spacing: 8) {
                        if job == nil { Image(systemName: "translate") } else { ProgressView().controlSize(.small) }
                        Text("Translate \(missing.texts.count) empty texts").multilineTextAlignment(.leading)
                    }
                }
                .buttonStyle(.glass).disabled(job != nil)
                if hasFailed { Issue(text: String(localized: "This iPhone cannot translate the texts now.")) }
                Help(verbatim: "\(name(missing.from)) → \(name(missing.to))")
            }
        }
        .translates($job)
        .task(id: missing.map { [$0.from, $0.to] }) {
            hasFailed = false
            isPossible = if let missing { await TranslationJob.isPossible(from: missing.from, to: missing.to) } else { false }
        }
    }

    private func start(_ missing: MissingTexts) {
        hasFailed = false
        job = TranslationJob(from: missing.from, to: missing.to, texts: missing.texts.map(\.text)) { texts in
            guard let new = editor.suggest(zip(missing.texts, texts).map { ($0.field, $1) }) else { return }
            shell?.offer(String(localized: "\(new.count) texts translated"), new.back)
        } failed: { error in
            hasFailed = !(error is CancellationError)
        }
    }
}

/// Says what a photo shows. The model writes the best sentences in English, so iOS translates them.
struct DescribeButton: View {
    let workspace: Workspace
    let editor: Editor
    let node: Node
    let index: Int
    let path: String
    @State private var job: TranslationJob?
    @State private var isPossible = false
    @State private var works = false
    @State private var hasFailed = false

    private var language: String { workspace.language(of: node, in: editor) ?? Speech.shared.language }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if isPossible {
                Button {
                    hideKeyboard()
                    describe()
                } label: {
                    HStack(spacing: 8) {
                        if works { ProgressView().controlSize(.small) } else { Image(systemName: "sparkles") }
                        Text("Suggest a description")
                    }.font(.subheadline)
                }
                .buttonStyle(.borderless).disabled(works)
                if hasFailed { Issue(text: String(localized: "This iPhone has no suggestion for this photo.")) }
            }
        }
        .translates($job)
        .task {
            guard #available(iOS 27, macCatalyst 27, *), SystemLanguageModel.default.isAvailable else { return }
            let language = language
            isPossible = language.hasPrefix("en") ? true : await TranslationJob.isPossible(from: "en", to: language)
        }
    }

    private func describe() {
        guard #available(iOS 27, macCatalyst 27, *) else { return }
        (works, hasFailed) = (true, false)
        Task {
            do {
                await workspace.load(path)
                let file = workspace.file(path)
                let language = language
                guard let image = await Task.detached(operation: { Photo.thumbnail(of: file, longestSide: 1024) }).value else { throw CancellationError() }
                let text = try await Self.sentence(about: image)
                if language.hasPrefix("en") {
                    finish(text)
                } else {
                    job = TranslationJob(from: "en", to: language, texts: [text]) {
                        finish($0[0])
                    } failed: { _ in
                        finish("")
                    }
                }
            } catch { finish("") }
        }
    }

    private func finish(_ text: String) {
        (works, hasFailed) = (false, text.isEmpty)
        // Somebody else can have written one by now, or chosen another photo.
        guard !text.isEmpty, let now = editor.node(node.id), let file = now.files.flatMap({ index < $0.count ? $0[index] : nil }), file.path == path,
            file.alt.isEmpty
        else { return }
        editor.suggestAlt(now, index, text)
    }

    @available(iOS 27, macCatalyst 27, *)
    private static func sentence(about image: CGImage) async throws -> String {
        let session = LanguageModelSession(
            instructions: """
                You write the alternative text of an image on a website, for people who cannot see it. Write one plain English sentence of at most 15 words. \
                Say what the image shows, with the detail that matters most. Do not begin with words such as image, picture or photo. Do not guess names, places or feelings.
                """)
        let answer = try await session.respond(options: GenerationOptions(temperature: 0)) {
            "Describe this image."
            Attachment(image)
        }
        return answer.content.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}
