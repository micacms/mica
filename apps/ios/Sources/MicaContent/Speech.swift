import Foundation
import Observation
import os

/// The language of the app: the one of the phone, or the one that a person chose. The texts on the screen change at once.
/// The choice is the value that the settings of iOS write too, so both show the same.
@Observable
public final class Speech: @unchecked Sendable {
    public static let shared = Speech()
    public static let languages = ["en", "de"]
    private static let key = "AppleLanguages"

    private struct Voice { let language: String, locale: Locale, bundle: Bundle }
    @ObservationIgnored private let voice: OSAllocatedUnfairLock<Voice>
    /// What iOS itself shows until the next start of the app, such as the choice of a photo.
    @ObservationIgnored private let first: String

    private init() {
        first = Self.match(Bundle.main.preferredLocalizations)
        voice = .init(initialState: Self.voice(first))
    }

    // Any thread can ask for a text.
    private var now: Voice {
        access(keyPath: \.language)
        return voice.withLock { $0 }
    }
    public var language: String { now.language }
    public var locale: Locale { now.locale }
    fileprivate var bundle: Bundle { now.bundle }
    public var needsStart: Bool { language != first }

    /// Nil when the app follows the phone.
    public var choice: String? {
        access(keyPath: \.language)
        let own = Bundle.main.bundleIdentifier.flatMap { UserDefaults.standard.persistentDomain(forName: $0)?[Self.key] as? [String] }
        return own.map(Self.match)
    }

    public func choose(_ language: String?) {
        withMutation(keyPath: \.language) {
            // Without the own value, the settings give the languages of the phone.
            UserDefaults.standard.removeObject(forKey: Self.key)
            let phone = UserDefaults.standard.stringArray(forKey: Self.key) ?? []
            // Swiss German stays Swiss German.
            if let language {
                UserDefaults.standard.set([phone.first { Self.match([$0]) == language && $0.hasPrefix(language) } ?? language], forKey: Self.key)
            }
            let next = Self.voice(language ?? Self.match(phone))
            voice.withLock { $0 = next }
        }
    }

    private static func match(_ wanted: [String]) -> String { Bundle.preferredLocalizations(from: languages, forPreferences: wanted).first ?? languages[0] }

    private static func voice(_ language: String) -> Voice {
        var locale = Locale.current
        if locale.language.languageCode?.identifier != language {
            // The region stays, with its way to write a date or a number.
            var parts = Locale.Components(locale: locale)
            parts.languageComponents = .init(languageCode: .init(language), region: locale.region)
            locale = Locale(components: parts)
        }
        return Voice(
            language: language, locale: locale, bundle: Bundle.main.url(forResource: language, withExtension: "lproj").flatMap(Bundle.init(url:)) ?? .main)
    }
}

extension String {
    /// The text in the language of the app. It takes the place of the one of Foundation, which knows only the language of the start.
    public init(localized key: LocalizationValue) { self.init(localized: key, bundle: Speech.shared.bundle, locale: Speech.shared.locale) }
}
