import Foundation

/// A number as a person types it, with a point or a comma.
public enum TypedNumber {
    /// Nil for a text that is no number, and for one that can be two, such as `1,200`. `locales`: the ones whose sign for decimals counts there.
    public static func read(_ text: String, _ locales: [Locale] = [Speech.shared.locale, .current]) -> Double? {
        let clean = text.trimmingCharacters(in: .whitespaces)
        if let thousands = clean.wholeMatch(of: #/-?[1-9][0-9]{0,2}([.,])[0-9]{3}/#), !locales.contains(where: { ($0.decimalSeparator ?? ".") == thousands.1 })
        {
            return nil
        }
        return Double(clean.replacingOccurrences(of: ",", with: ".")).flatMap { $0.isFinite ? $0 : nil }
    }
}
