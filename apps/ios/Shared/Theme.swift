import SwiftUI

/// The colours of Mica, from docs/brand/tokens.json: Stone in the light, Basalt in the dark.
extension UIColor {
    static let ground = token(0xF4F0E6, 0x121816)
    static let surface = token(0xFFFCF4, 0x1A2320)
    static let sidebar = token(0xEDE6D6, 0x161E1B)
    static let ink = token(0x1C2522, 0xF1EBDD)
    static let inkMuted = token(0x3A4642, 0xCFC7B6, strong: (0x1C2522, 0xF1EBDD))
    static let inkSubtle = token(0x55615C, 0xA9A291, strong: (0x3A4642, 0xCFC7B6))
    static let line = token(0xE2D6BE, 0x2F3A36, strong: (0x857B69, 0x76837D))
    static let lineStrong = token(0x857B69, 0x76837D, strong: (0x55615C, 0xA9A291))
    static let malachite = token(0x17694F, 0x6CC9A1, strong: (0x0F4A38, 0x8FE0BD))
    static let onMalachite = token(0xFFFCF4, 0x0E1F18)
    static let malachiteSoft = token(0xDCEBDF, 0x1D3A2E)
    static let glint = token(0xF2C230, 0xF2C230)
    static let onGlint = token(0x1C2522, 0x1C2522)
    static let glintSoft = token(0xFBEBB5, 0x3D3216)
    static let strata = token(0x2F5B80, 0x8DB8DD)
    static let strataSoft = token(0xDCE6EE, 0x1B2C3A)
    /// A bar that lies over the page: ink in the light, and the line of the dark theme.
    static let bar = token(0x1C2522, 0x2F3A36)
    static let onBar = token(0xFFFCF4, 0xF1EBDD)
    static let danger = token(0xA3402F, 0xF2998A)
    static let dangerSoft = token(0xF6DED8, 0x3A1D18)

    /// `strong`: for a person who chose Increase Contrast.
    private static func token(_ light: UInt32, _ dark: UInt32, strong: (UInt32, UInt32)? = nil) -> UIColor {
        UIColor {
            let (light, dark) = $0.accessibilityContrast == .high ? strong ?? (light, dark) : (light, dark)
            return UIColor(hex: $0.userInterfaceStyle == .dark ? dark : light)
        }
    }

    convenience init(hex: UInt32) {
        self.init(red: CGFloat(hex >> 16 & 0xFF) / 255, green: CGFloat(hex >> 8 & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

extension ShapeStyle where Self == Color {
    static var ground: Color { Color(uiColor: .ground) }
    static var surface: Color { Color(uiColor: .surface) }
    static var sidebar: Color { Color(uiColor: .sidebar) }
    static var ink: Color { Color(uiColor: .ink) }
    static var inkMuted: Color { Color(uiColor: .inkMuted) }
    static var inkSubtle: Color { Color(uiColor: .inkSubtle) }
    static var line: Color { Color(uiColor: .line) }
    static var lineStrong: Color { Color(uiColor: .lineStrong) }
    static var malachite: Color { Color(uiColor: .malachite) }
    static var onMalachite: Color { Color(uiColor: .onMalachite) }
    static var malachiteSoft: Color { Color(uiColor: .malachiteSoft) }
    static var glint: Color { Color(uiColor: .glint) }
    static var onGlint: Color { Color(uiColor: .onGlint) }
    static var glintSoft: Color { Color(uiColor: .glintSoft) }
    static var strata: Color { Color(uiColor: .strata) }
    static var strataSoft: Color { Color(uiColor: .strataSoft) }
    static var bar: Color { Color(uiColor: .bar) }
    static var onBar: Color { Color(uiColor: .onBar) }
    static var danger: Color { Color(uiColor: .danger) }
    static var dangerSoft: Color { Color(uiColor: .dangerSoft) }
}

/// The text styles of iOS, by what a text is for.
@MainActor enum TextStyle {
    case title, heading, body, strong, label, help, code

    private var style: UIFont.TextStyle {
        switch self {
        case .title: .title1
        case .heading: .title3
        case .body, .strong: .body
        default: .subheadline
        }
    }
    private var weight: UIFont.Weight {
        switch self {
        case .title: .bold
        case .heading, .strong, .label: .semibold
        default: .regular
        }
    }

    var font: Font {
        switch self {
        case .title: .title.bold()
        case .heading: .title3.weight(.semibold)
        case .body: .body
        case .strong: .body.weight(.semibold)
        case .label: .subheadline.weight(.semibold)
        case .help: .subheadline
        case .code: .system(.subheadline, design: .monospaced)
        }
    }

    /// For the text views of UIKit, in the size that the person set on the phone.
    func font(_ size: CGFloat? = nil) -> UIFont {
        let size = size ?? UIFont.preferredFont(forTextStyle: style, compatibleWith: .init(preferredContentSizeCategory: .large)).pointSize
        return self == .code ? .monospacedSystemFont(ofSize: size, weight: weight) : .systemFont(ofSize: size, weight: weight)
    }
}

extension View {
    func text(_ style: TextStyle) -> some View { font(style.font) }
}
