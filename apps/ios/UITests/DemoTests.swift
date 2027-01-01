import XCTest

/// Taps through the demo as a person does. `scripts/check-ui.sh` runs it on a new iPhone in the simulator.
/// Only the main ways: what the app writes, sends and shows is in the other checks.
@MainActor
final class DemoTests: XCTestCase {
    private let app = XCUIApplication()

    override func setUp() async throws { continueAfterFailure = false }

    func testChangeAndDiscard() {
        start()
        open("Projects", "River town", "General")
        type("2024", into: "Year")
        app.buttons["Changes"].tap()
        XCTAssert(publish.waitForExistence(timeout: 5))
        row("River town").swipeLeft()
        app.buttons["Discard"].tap()
        app.sheets.buttons["Discard"].tap()
        XCTAssert(row("River town").waitForNonExistence(timeout: 5))
    }

    func testNewEntry() {
        start()
        newPost()
    }

    func testIncorrectNumber() {
        start()
        open("Projects", "River town", "General")
        type("1,200", into: "Year")
        app.buttons["Changes"].tap()
        XCTAssert(app.staticTexts["Year must be a number."].waitForExistence(timeout: 5))
        XCTAssertFalse(publish.exists)
    }

    func testPreviewAndLink() {
        start()
        open("Preview the website")
        let map = app.webViews.links["On the map"]
        XCTAssert(map.waitForExistence(timeout: 30))
        app.buttons["Edit"].tap()
        scroll(to: map)
        map.tap()
        XCTAssert(XCUIApplication(bundleIdentifier: "com.apple.Maps").wait(for: .runningForeground, timeout: 20))
    }

    /// iOS can end the app here: it did for a question at a menu.
    func testLargestText() {
        start("-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL")
        newPost()
    }

    // MARK: Steps

    private func start(_ more: String...) {
        app.launchArguments = ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"] + more
        app.launch()
        let demo = app.buttons["Try the demo"]
        if demo.waitForExistence(timeout: 5) { demo.tap() }
        XCTAssert(app.buttons["Websites and settings"].waitForExistence(timeout: 30))
    }

    /// A new entry, and away with it.
    private func newPost() {
        open("Journal", "Add Post", "Start empty")
        let title = app.descendants(matching: .any).matching(NSPredicate(format: "hasKeyboardFocus == true")).firstMatch
        XCTAssert(title.waitForExistence(timeout: 5))
        title.typeText("A test")
        app.navigationBars.buttons["More"].tap()
        app.buttons["Discard"].tap()
        app.alerts.buttons["Discard"].tap()
        XCTAssert(app.buttons["Add Post"].waitForExistence(timeout: 5))
        XCTAssertFalse(row("A test").exists)
    }

    /// The button, when a person can use it.
    private var publish: XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Publish' AND enabled == true")).firstMatch }

    private func row(_ name: String) -> XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch }

    private func open(_ names: String...) {
        for name in names {
            let row = row(name)
            _ = row.waitForExistence(timeout: 5)
            scroll(to: row)
            row.tap()
        }
    }

    private func type(_ text: String, into name: String) {
        let field = app.textFields[name]
        scroll(to: field)
        field.tap()
        field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 8) + text)
        while app.buttons["BackButton"].exists { app.buttons["BackButton"].firstMatch.tap() }
    }

    private func scroll(to element: XCUIElement) {
        for _ in 0..<12 where !element.isHittable { app.swipeUp() }
        XCTAssert(element.isHittable, app.debugDescription)
    }
}
