import CoreText
import SwiftUI

/// The colours of Mica, from docs/brand/tokens.json: Stone in the light, Basalt in the dark.
extension UIColor {
    static let ground = token(0xF4F0E6, 0x121816)
    static let surface = token(0xFFFCF4, 0x1A2320)
    static let sidebar = token(0xEDE6D6, 0x161E1B)
    static let ink = token(0x1C2522, 0xF1EBDD)
    static let inkMuted = token(0x3A4642, 0xCFC7B6)
    static let inkSubtle = token(0x55615C, 0xA9A291)
    static let line = token(0xE2D6BE, 0x2F3A36)
    static let lineStrong = token(0x857B69, 0x76837D)
    static let malachite = token(0x17694F, 0x6CC9A1)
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

    private static func token(_ light: UInt32, _ dark: UInt32) -> UIColor { UIColor { UIColor(hex: $0.userInterfaceStyle == .dark ? dark : light) } }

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

/// The fonts of the Mica editor in the sizes of iOS: Instrument Sans, and IBM Plex Mono for what a computer reads.
@MainActor enum TextStyle {
    case title, heading, body, strong, label, help, code

    fileprivate var size: CGFloat {
        switch self {
        case .title: 28
        case .heading: 20
        case .body, .strong: 17
        case .label: 15
        case .help, .code: 14
        }
    }
    fileprivate var height: CGFloat {
        switch self {
        case .title: 34
        case .heading: 26
        case .body, .strong: 24
        case .label: 20
        case .help: 20
        case .code: 21
        }
    }
    fileprivate var weight: Int {
        switch self {
        case .title, .heading, .strong, .label: 600
        default: 400
        }
    }
    /// The style of the system that this one grows with, when somebody sets a larger text on the phone.
    fileprivate var grows: Font.TextStyle {
        switch self {
        case .title: .title
        case .heading: .title3
        case .body, .strong: .body
        default: .subheadline
        }
    }

    func font(_ size: CGFloat? = nil) -> UIFont { BrandFont.font(mono: self == .code, weight: weight, size: size ?? self.size) }
}

@MainActor private enum BrandFont {
    private static var made: [String: UIFont] = [:]

    static func font(mono: Bool, weight: Int, size: CGFloat) -> UIFont {
        let key = "\(mono) \(weight) \(size)"
        if let font = made[key] { return font }
        let name = mono ? "IBMPlexMono-Regular" : "InstrumentSans-Variable"
        // The second file has the other Latin letters, such as those of Turkish and Croatian names.
        guard let other = descriptor("\(name)-LatinExt", weight, more: []),
            let all = descriptor(name, weight, more: [other])
        else { return .systemFont(ofSize: size) }
        let font = CTFontCreateWithFontDescriptor(all, size, nil) as UIFont
        made[key] = font
        return font
    }

    private static func descriptor(_ file: String, _ weight: Int, more: [CTFontDescriptor]) -> CTFontDescriptor? {
        guard let url = Bundle.main.url(forResource: file, withExtension: "ttf"),
            let font = (CTFontManagerCreateFontDescriptorsFromURL(url as CFURL) as? [CTFontDescriptor])?.first
        else { return nil }
        var attributes: [CFString: Any] = [kCTFontVariationAttribute: [0x7767_6874: weight]]  // wght
        if !more.isEmpty { attributes[kCTFontCascadeListAttribute] = more }
        return CTFontDescriptorCreateCopyWithAttributes(font, attributes as CFDictionary)
    }
}

private struct Styled: ViewModifier {
    let style: TextStyle
    @ScaledMetric private var size: CGFloat

    init(_ style: TextStyle) {
        self.style = style
        _size = ScaledMetric(wrappedValue: style.size, relativeTo: style.grows)
    }

    func body(content: Content) -> some View {
        let font = style.font(size)
        content.font(Font(font)).lineSpacing(max(0, style.height * size / style.size - font.lineHeight))
    }
}

extension View {
    func text(_ style: TextStyle) -> some View { modifier(Styled(style)) }
}

enum Look {
    /// The bars of the system, which SwiftUI does not style.
    @MainActor static func apply() {
        let bar = UINavigationBarAppearance()
        bar.configureWithTransparentBackground()
        let back = UIBarButtonItemAppearance()
        back.normal.titleTextAttributes = [.font: TextStyle.label.font(), .foregroundColor: UIColor.inkSubtle]
        bar.backButtonAppearance = back
        bar.titleTextAttributes = [
            .font: UIFontMetrics(forTextStyle: .headline).scaledFont(for: TextStyle.strong.font(), maximumPointSize: 24), .foregroundColor: UIColor.ink,
        ]
        bar.largeTitleTextAttributes = [
            .font: UIFontMetrics(forTextStyle: .largeTitle).scaledFont(for: TextStyle.title.font(32), maximumPointSize: 48), .foregroundColor: UIColor.ink,
        ]
        UINavigationBar.appearance().scrollEdgeAppearance = bar
        let scrolled = bar.copy()
        // From iOS 26 on, the system fades the content out below the bar.
        if #unavailable(iOS 26) { scrolled.backgroundColor = .ground }
        UINavigationBar.appearance().standardAppearance = scrolled
        UINavigationBar.appearance().compactAppearance = scrolled

        let tabs = UITabBarAppearance()
        tabs.configureWithOpaqueBackground()
        tabs.backgroundColor = .sidebar
        tabs.shadowColor = .line
        for item in [tabs.stackedLayoutAppearance, tabs.inlineLayoutAppearance, tabs.compactInlineLayoutAppearance] {
            for (state, color) in [(item.normal, UIColor.inkMuted), (item.selected, .malachite)] {
                state.iconColor = color
                state.titleTextAttributes = [.font: TextStyle.label.font(11), .foregroundColor: color]
                state.badgeBackgroundColor = .glint
                state.badgeTextAttributes = [.font: TextStyle.label.font(11), .foregroundColor: UIColor.onGlint]
            }
        }
        UITabBar.appearance().standardAppearance = tabs
        UITabBar.appearance().scrollEdgeAppearance = tabs
    }
}
