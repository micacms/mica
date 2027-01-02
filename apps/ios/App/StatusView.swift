import MicaContent
import SwiftUI

/// Which colour and which symbol a state has.
enum Mood { case draft, success, error, busy }

extension Workspace {
    /// How the website is, in one word with a dot: what needs a person comes first.
    var summary: (kind: Mood, text: LocalizedStringKey) { summary(countsNetwork: true) }

    private func summary(countsNetwork: Bool) -> (kind: Mood, text: LocalizedStringKey) {
        if isSignedOut { return (.error, "Sign in again") }
        if isPublishing { return (.busy, "Publishing…") }
        switch outcome {
        case .conflict, .refused, .broken: return (.error, "Needs your attention")
        default: break
        }
        if waiting > 0 { return (.busy, "Waits for the network") }
        if !drafts.isEmpty { return (.draft, "\(drafts.count) unpublished changes") }
        if connection != nil, countsNetwork { return (.busy, "No connection") }
        switch live {
        case .building: return (.busy, "The website is being updated")
        case .late: return (.draft, "Not on the website yet")
        default: break
        }
        return (.success, "Everything is published")
    }

    /// One line in the list of the websites. When a website needs nothing, the line says when it got its last content: the same
    /// "Everything is published" below each name would hide the one that needs something. Nil when this phone does not know it.
    /// Without a network, "No connection" would be below each name too.
    func headline(hasNetwork: Bool) -> Text? {
        let now = summary(countsNetwork: hasNetwork)
        guard now.kind == .success else { return Text(now.text) }
        return lastChange.map { Text("Published \(Self.day($0))") }
    }

    /// "today", "3 days ago", and after a week the date. No hours: iOS keeps a menu for a while, and they would be wrong by then.
    static func day(_ date: Date, now: Date = .now) -> String {
        let calendar = Calendar.current
        let locale = Speech.shared.locale
        let days = calendar.dateComponents([.day], from: calendar.startOfDay(for: date), to: calendar.startOfDay(for: now)).day ?? 0
        guard (0..<7).contains(days) else { return date.formatted(Date.FormatStyle(date: .abbreviated, time: .omitted, locale: locale)) }
        let words = RelativeDateTimeFormatter()
        (words.dateTimeStyle, words.locale) = (.named, locale)
        return words.localizedString(from: DateComponents(day: -days))
    }
}

/// How the website's repository is: the connection, what is open, and what was published last.
struct StatusView: View {
    let workspace: Workspace
    @Environment(AppModel.self) private var app
    @State private var status: Status?

    var body: some View {
        ListPage(title: String(localized: "Status")) {
            Section {
                LabeledContent {
                    Text(workspace.summary.text)
                } label: {
                    Image(systemName: symbol.name).foregroundStyle(symbol.color).accessibilityHidden(true)
                }
            }
            if workspace.isSignedOut {
                SignedOutNotice(workspace: workspace).bare()
            } else if let problem = workspace.connection {
                Notice(
                    kind: .warning,
                    text: Text("The last contact with \(app.website?.address?.host.name ?? "Git") did not work. Your changes are safe on this phone."),
                    detail: problem.text
                ).bare()
            }
            if app.website?.address != nil, workspace.canPublishAgain {
                Section {
                    PublishAgainButton(workspace: workspace)
                } footer: {
                    Text("When the last update of the website failed, this starts it again. The content stays the same.")
                }
            }
            if let status {
                Section("Connection") {
                    Fact("Project", app.current ?? "", isCode: true)
                    Fact("Branch", status.branch, isCode: true)
                    Fact("Version of the content", String(status.commit.prefix(7)), isCode: true)
                    Fact("Last contact", status.lastSync.map(moment) ?? String(localized: "not yet"))
                    if let live { Fact("Last change on the website", live) }
                }
                Section("Not on the website yet") {
                    Fact("Drafts", "\(workspace.drafts.count)")
                    Fact("Waiting for the network", "\(status.unsent.count)")
                    ForEach(status.unsent) { Entry(publication: $0) }
                }
                Section {
                    ForEach(status.published) { Entry(publication: $0) }
                } header: {
                    Text("Published last")
                } footer: {
                    Text("The app knows the publications since you connected this phone.")
                }
                Section("Content") {
                    Fact("Entries", "\(status.entries)")
                    Fact("Media", "\(status.media) · \(status.mediaBytes.asBytes)")
                    Fact("Space on this phone", status.bytes.asBytes)
                }
                if !workspace.problems.isEmpty {
                    Section {
                        ForEach(workspace.problems) { problem in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(verbatim: moment(problem.date)).font(.subheadline).foregroundStyle(Color.inkSubtle)
                                Text(verbatim: problem.text).font(.subheadline.monospaced()).textSelection(.enabled)
                            }
                        }
                    } header: {
                        Text("Problems")
                    } footer: {
                        Text("The last ones since the app started.")
                    }
                }
                Section {
                    CopyButton(title: "Copy report", text: report(status))
                } footer: {
                    Text("For the person who looks after the website, when something does not work.")
                }
            }
        }
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button {
                    Task { _ = await workspace.update() }
                } label: {
                    if workspace.isUpdating || workspace.isBusy { ProgressView() } else { Image(systemName: "arrow.clockwise") }
                }
                .accessibilityLabel("Refresh").disabled(workspace.isUpdating || workspace.isBusy)
            }
        }
        .refreshable { _ = await workspace.update() }
        .task(id: "\(workspace.version) \(workspace.isBusy) \(workspace.isUpdating) \(workspace.drafts.count)") {
            status = await workspace.status() ?? status
        }
    }

    private var symbol: (name: String, color: Color) {
        switch workspace.summary.kind {
        case .success: ("checkmark.circle.fill", .malachite)
        case .error: ("exclamationmark.triangle.fill", .danger)
        case .draft: ("circle.fill", .glint)
        case .busy: ("arrow.triangle.2.circlepath", .inkSubtle)
        }
    }

    /// Nil when the website does not say what it shows.
    private var live: String? {
        switch workspace.live {
        case .building: String(localized: "is being updated")
        case .late: String(localized: "not yet")
        case .shown(let date): moment(date)
        case nil: nil
        }
    }

    private func moment(_ date: Date) -> String { date.formatted(Date.FormatStyle(date: .abbreviated, time: .shortened, locale: Speech.shared.locale)) }

    /// In English, as the report of the Mica editor: it is for a developer.
    private func report(_ status: Status) -> String {
        let system = ProcessInfo.processInfo.operatingSystemVersion
        let time = { (date: Date) in date.formatted(.iso8601) }
        var lines = [
            "Mica for iPhone \(AppModel.version), core \(status.core), iOS \(system.majorVersion).\(system.minorVersion).\(system.patchVersion)",
            "Project \(app.current ?? "?") (branch \(status.branch), at \(status.commit.prefix(7)))",
            "Last contact \(status.lastSync.map(time) ?? "never")" + (workspace.connection.map { ", failing since \(time($0.date)): \($0.text)" } ?? ""),
            "Drafts \(workspace.drafts.count), waiting \(status.unsent.count), last change on the website: \(workspace.live.map { "\($0)" } ?? "unknown")",
            "Content \(status.entries) entries, \(status.media) media files (\(status.mediaBytes) bytes), \(status.bytes) bytes on the phone",
            "",
            workspace.problems.isEmpty ? "No problems since the app started." : "Last problems, the newest first:",
        ]
        lines += workspace.problems.map { "\(time($0.date)) \($0.text)" }
        return lines.joined(separator: "\n")
    }
}

/// A name with its value.
private struct Fact: View {
    let name: LocalizedStringKey, value: String, isCode: Bool
    init(_ name: LocalizedStringKey, _ value: String, isCode: Bool = false) {
        self.name = name
        self.value = value
        self.isCode = isCode
    }

    var body: some View {
        LabeledContent(name) { Text(verbatim: value).font(isCode ? .subheadline.monospaced() : .body).monospacedDigit().textSelection(.enabled) }
    }
}

private struct Entry: View {
    let publication: Publication
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(verbatim: publication.title).lineLimit(2)
            Text(verbatim: "\(publication.author) · \(publication.date.inWords)")
                .font(.subheadline).foregroundStyle(Color.inkSubtle)
        }
        .accessibilityElement(children: .combine)
    }
}
