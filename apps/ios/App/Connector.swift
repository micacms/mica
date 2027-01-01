import MicaContent
import MicaGit
import SwiftUI

/// One try to bring a website to the phone, and how far it is.
@MainActor @Observable
final class Connector {
    private(set) var address: Address?
    private(set) var work: Work?
    private(set) var stops = false
    private(set) var problem: Error?
    /// The project has several websites, and the try waits for a person.
    fileprivate private(set) var question: Question?
    private var attempt: Task<Void, Never>?
    var isRunning: Bool { attempt != nil }
    var asksPerson: Bool { question != nil }

    fileprivate struct Question {
        let sites: [FoundSite]
        let answer: CheckedContinuation<FoundSite, Error>
    }

    /// `asPerson`: with the sign-in, and not with a key.
    func start(_ address: Address, asPerson: Bool = false, in app: AppModel, done: @escaping () -> Void) {
        guard !isRunning else { return }
        let new = Work(.connect)
        (self.address, work, problem) = (address, new, nil)
        attempt = Task {
            defer { (attempt, work, stops) = (nil, nil, false) }
            do {
                try await app.connect(address, asPerson: asPerson) {
                    new.reach($0)
                } choose: { sites in
                    try await withCheckedThrowingContinuation { question = Question(sites: sites, answer: $0) }
                }
                done()
            } catch is CancellationError {
            } catch { problem = error }
        }
    }

    func stop() {
        stops = true
        attempt?.cancel()
    }

    func forget() { problem = nil }

    /// Nil: the person does not want one of them.
    fileprivate func answer(_ site: FoundSite?) {
        let answer = question?.answer
        question = nil
        answer?.resume(with: site.map { .success($0) } ?? .failure(CancellationError()))
    }
}

/// The rows while a website comes to the phone.
struct ConnectorRows: View {
    let connector: Connector

    var body: some View {
        if let question = connector.question {
            SiteChoice(sites: question.sites) { connector.answer($0) }
        } else if let address = connector.address, let work = connector.work {
            Section {
                WorkPanel(work: work, host: address.host.name).padding(.vertical, 8)
            } header: {
                Text(verbatim: address.path)
            } footer: {
                Text("Keep the app open until the website is here. This is necessary only once.")
            }
        }
    }
}

struct StopButton: View {
    let connector: Connector
    var body: some View {
        Button {
            connector.stop()
        } label: {
            if connector.stops { Working("Stopping…", tint: .ink) } else { Text("Cancel") }
        }
        .buttonStyle(.glass).buttonSizing(.flexible).controlSize(.large).allowsHitTesting(!connector.stops)
    }
}

/// The websites of a project that has several. A tap opens one.
private struct SiteChoice: View {
    let sites: [FoundSite]
    let done: (FoundSite?) -> Void

    var body: some View {
        Section {
            ForEach(sites) { site in
                Button {
                    done(site)
                } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(verbatim: site.name).foregroundStyle(Color.ink)
                        Text(verbatim: site.path).font(.subheadline).foregroundStyle(Color.inkSubtle)
                    }
                }
            }
        } header: {
            Text("Which website do you want to edit?")
        } footer: {
            Text("One website of a project can be on this phone. For another one, take it off the phone and connect the project again.")
        }
        Button("Cancel", role: .cancel) { done(nil) }
    }
}
