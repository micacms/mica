import MicaContent
import SwiftUI

extension Workspace {
    /// How the website is, in one word with a dot: what needs a person comes first.
    var summary: (kind: StatusPill.Kind, text: LocalizedStringKey) {
        switch outcome {
        case .conflict, .refused, .broken: return (.error, "Needs your attention")
        default: break
        }
        if waiting > 0 { return (.busy, "Waits for the network") }
        if !drafts.isEmpty { return (.draft, "\(drafts.count) not published") }
        if connection != nil { return (.busy, "No connection") }
        switch live {
        case .building: return (.busy, "The website is being updated")
        case .late: return (.draft, "Not on the website yet")
        default: break
        }
        return (.success, "Everything is published")
    }
}

/// How the website's repository is: the connection, what is open, and what was published last.
struct StatusView: View {
    let workspace: Workspace
    @Environment(AppModel.self) private var app
    @State private var status: Status?
    @State private var isCopied = false

    var body: some View {
        Page(title: String(localized: "Status")) {
            StatusPill(kind: workspace.summary.kind, text: workspace.summary.text)
        } content: {
            if let problem = workspace.connection {
                Notice(
                    kind: .warning,
                    text: Text("The last contact with \(app.website?.address?.host.name ?? "Git") did not work. Your changes are safe on this phone."),
                    detail: problem.text)
            }
            if let status {
                section("Connection") {
                    Fact("Project", app.current ?? "", isCode: true)
                    Fact("Branch", status.branch, isCode: true)
                    Fact("Version of the content", String(status.commit.prefix(7)), isCode: true)
                    Fact("Last contact", status.lastSync.map(moment) ?? String(localized: "not yet"))
                    if let live { Fact("Last change on the website", live) }
                }
                section("Not on the website yet") {
                    Fact("Drafts", "\(workspace.drafts.count)")
                    Fact("Waiting for the network", "\(status.unsent.count)")
                    ForEach(status.unsent) { Entry(publication: $0) }
                }
                section("Published last", help: "The app knows the publications since you connected this phone.") {
                    ForEach(status.published) { Entry(publication: $0) }
                }
                section("Content") {
                    Fact("Entries", "\(status.entries)")
                    Fact("Media", "\(status.media) · \(size(status.mediaBytes))")
                    Fact("Space on this phone", size(status.bytes))
                }
                if !workspace.problems.isEmpty {
                    section("Problems", help: "The last ones since the app started.") {
                        ForEach(workspace.problems) { problem in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(verbatim: moment(problem.date)).text(.help).foregroundStyle(Color.inkSubtle)
                                Text(verbatim: problem.text).text(.code).foregroundStyle(Color.ink).textSelection(.enabled)
                            }
                        }
                    }
                }
                VStack(alignment: .leading, spacing: 6) {
                    Button {
                        UIPasteboard.general.string = report(status)
                        isCopied = true
                    } label: {
                        if isCopied { Titled("check", "Copied") } else { Titled("copy", "Copy report") }
                    }
                    .buttonStyle(MicaButton(isWide: true))
                    Help("For the person who looks after the website, when something does not work.")
                }
            }
        }
        .toolbar(.hidden, for: .tabBar)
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
            isCopied = false
            status = await workspace.status() ?? status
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

    private func section(_ title: LocalizedStringKey, help: LocalizedStringKey? = nil, @ViewBuilder _ rows: () -> some View) -> some View {
        Card {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).text(.strong).foregroundStyle(Color.ink).accessibilityAddTraits(.isHeader)
                if let help { Help(help) }
            }
            .padding(.horizontal, 16).padding(.vertical, 12)
            Line()
            VStack(alignment: .leading, spacing: 12) { rows() }.padding(16)
        }
    }

    private func moment(_ date: Date) -> String { date.formatted(Date.FormatStyle(date: .abbreviated, time: .shortened, locale: Speech.shared.locale)) }
    private func size(_ bytes: Int) -> String { bytes.formatted(.byteCount(style: .file).locale(Speech.shared.locale)) }

    /// In English, as the report of the Mica editor: it is for a developer.
    private func report(_ status: Status) -> String {
        let facts = Bundle.main.infoDictionary ?? [:]
        let system = ProcessInfo.processInfo.operatingSystemVersion
        let time = { (date: Date) in date.formatted(.iso8601) }
        var lines = [
            "Mica for iPhone \(facts["CFBundleShortVersionString"] ?? "?") (\(facts["CFBundleVersion"] ?? "?")), core \(status.core), iOS \(system.majorVersion).\(system.minorVersion).\(system.patchVersion)",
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
    @Environment(\.dynamicTypeSize) private var size
    init(_ name: LocalizedStringKey, _ value: String, isCode: Bool = false) {
        self.name = name
        self.value = value
        self.isCode = isCode
    }

    var body: some View {
        Beside(alignment: .firstTextBaseline, spacing: 16) {
            Text(name).text(.body).foregroundStyle(Color.inkSubtle)
        } second: {
            Text(verbatim: value).text(isCode ? .code : .body).monospacedDigit().foregroundStyle(Color.ink)
                .multilineTextAlignment(size.isAccessibilitySize ? .leading : .trailing)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct Entry: View {
    let publication: Publication
    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(verbatim: publication.title).text(.body).foregroundStyle(Color.ink).lineLimit(2)
            Text(verbatim: "\(publication.author) · \(publication.date.formatted(.relative(presentation: .named).locale(Speech.shared.locale)))").text(.help)
                .foregroundStyle(Color.inkSubtle)
        }
        .accessibilityElement(children: .combine)
    }
}
