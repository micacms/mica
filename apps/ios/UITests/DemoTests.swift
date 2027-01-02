import XCTest

/// Taps through the demo as a person does. `scripts/check-ui.sh` runs it on a new iPhone in the simulator.
/// Only the main ways: what the app writes, sends and shows is in the other checks.
@MainActor
final class DemoTests: XCTestCase {
    private let app = XCUIApplication()
    /// How many seconds the app can take for a step. A busy Mac is much slower than a phone.
    private let patience = 20.0

    override func setUp() async throws { continueAfterFailure = false }

    func testChangeAndDiscard() {
        start()
        open("Projects", "River town", "General")
        type("2024", into: "Year")
        app.buttons["Changes"].tap()
        XCTAssert(publish.waitForExistence(timeout: patience))
        row("River town").swipeLeft()
        app.buttons["Discard"].tap()
        app.sheets.buttons["Discard"].tap()
        XCTAssert(row("River town").waitForNonExistence(timeout: patience))
    }

    func testNewEntry() {
        start()
        newPost()
    }

    /// The app saves after a short pause, and the ID must still come from the whole title.
    func testIDOfSlowTitle() {
        start()
        open("Journal", "Add Post", "Start empty")
        let title = focused("Title")
        XCTAssert(title.waitForExistence(timeout: patience))
        title.typeText("Sp")
        Thread.sleep(forTimeInterval: 2)
        title.typeText("ielabend")
        app.navigationBars.buttons["More"].tap()
        app.buttons["Show all fields"].tap()
        // The ID still follows in the whole form. The cursor can be at either end of the title.
        let field = app.textFields["Title"]
        scroll(to: field)
        field.tap()
        field.typeText("ring")
        let whole = (field.value as? String ?? "").lowercased()
        XCTAssertEqual(whole.count, "spielabendring".count, whole)
        XCTAssertEqual(app.textFields["ID"].value as? String, whole)
    }

    /// The overview after the questions says what each field is for.
    func testOverviewOfNewEntry() {
        start()
        open("Projects", "Add Project")
        let title = focused("Title")
        XCTAssert(title.waitForExistence(timeout: patience))
        // Not the button: the keyboard of a new iPhone has a tip with one of the same name.
        title.typeText("A test\n")
        for _ in 0..<4 {
            let skip = app.buttons["Skip"]
            if skip.waitForExistence(timeout: 3) { skip.tap() }
        }
        XCTAssert(app.staticTexts["Add more"].waitForExistence(timeout: patience), app.debugDescription)
        let summary = app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Summary' AND label CONTAINS 'One or two sentences'")).firstMatch
        for _ in 0..<5 where !summary.exists { app.swipeUp() }
        XCTAssert(summary.exists, app.debugDescription)
        let picture = XCTAttachment(screenshot: app.screenshot())
        picture.lifetime = .keepAlways
        add(picture)
    }

    func testIncorrectNumber() {
        start()
        open("Projects", "River town", "General")
        type("1,200", into: "Year")
        app.buttons["Changes"].tap()
        XCTAssert(app.staticTexts["Year must be a number."].waitForExistence(timeout: patience))
        XCTAssertFalse(publish.exists)
    }

    func testMoveAndUndo() {
        start()
        open("Projects")
        let first = row("Bird atlas")
        XCTAssert(first.waitForExistence(timeout: patience))
        let place = first.frame.minY
        // A person holds the row for a while: no menu may come in between.
        first.press(forDuration: 2, thenDragTo: row("The herb book"), withVelocity: .slow, thenHoldForDuration: 0.5)
        XCTAssert(app.staticTexts["“Bird atlas” moved"].waitForExistence(timeout: patience))
        XCTAssertGreaterThan(first.frame.minY, place + 50)
        app.buttons["Undo"].tap()
        XCTAssert(app.staticTexts["“Bird atlas” moved"].waitForNonExistence(timeout: patience))
        XCTAssertEqual(first.frame.minY, place, accuracy: 2)
        first.press(forDuration: 2)
        XCTAssertFalse(app.buttons["Duplicate"].exists)
        first.swipeLeft()
        XCTAssert(app.buttons["Duplicate"].waitForExistence(timeout: patience))
        XCTAssert(app.buttons["Delete"].exists)
    }

    /// The last field is far below the first, so the list must make its row first.
    func testNextField() {
        start()
        open("Projects", "River town", "General")
        app.descendants(matching: .any).matching(NSPredicate(format: "label == 'Title' AND value == 'River town'")).firstMatch.tap()
        XCTAssert(focused("Title").waitForExistence(timeout: patience))
        focused("Title").typeText("\n")
        for name in ["Summary", "Year", "Website of the project"] {
            XCTAssert(focused(name).waitForExistence(timeout: patience), name)
            let next = app.buttons["Next field"]
            XCTAssertEqual(next.isEnabled, name != "Website of the project")
            if next.isEnabled { next.tap() }
        }
        app.buttons["Previous field"].tap()
        XCTAssert(focused("Year").waitForExistence(timeout: patience))
    }

    func testPreviewAndLink() {
        start()
        open("Preview the website")
        let map = app.webViews.links["On the map"]
        XCTAssert(map.waitForExistence(timeout: 90))
        app.buttons["Edit"].tap()
        scroll(to: map)
        map.tap()
        XCTAssert(XCUIApplication(bundleIdentifier: "com.apple.Maps").wait(for: .runningForeground, timeout: 60))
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
        // The demo is there already when an earlier test opened it.
        let demo = app.buttons["Try the demo"]
        let first = app.buttons.matching(NSPredicate(format: "label IN %@", ["Try the demo", "Websites and settings"])).firstMatch
        XCTAssert(first.waitForExistence(timeout: 90))
        if demo.exists { demo.tap() }
        XCTAssert(app.buttons["Websites and settings"].waitForExistence(timeout: 30))
    }

    /// A new entry, and away with it.
    private func newPost() {
        open("Journal", "Add Post", "Start empty")
        let title = focused("Title")
        XCTAssert(title.waitForExistence(timeout: patience))
        title.typeText("A test")
        app.navigationBars.buttons["More"].tap()
        app.buttons["Discard"].tap()
        app.alerts.buttons["Discard"].tap()
        XCTAssert(app.buttons["Add Post"].waitForExistence(timeout: patience))
        XCTAssertFalse(row("A test").exists)
    }

    private func focused(_ name: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "hasKeyboardFocus == true AND label == %@", name)).firstMatch
    }

    /// The button, when a person can use it.
    private var publish: XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Publish' AND enabled == true")).firstMatch }

    private func row(_ name: String) -> XCUIElement { app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", name)).firstMatch }

    private func open(_ names: String...) {
        for name in names {
            let row = row(name)
            _ = row.waitForExistence(timeout: patience)
            scroll(to: row)
            row.tap()
        }
    }

    private func type(_ text: String, into name: String) {
        let field = app.textFields[name]
        scroll(to: field)
        field.tap()
        field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: 8) + text)
        for _ in 0..<5 where app.buttons["BackButton"].exists { app.buttons["BackButton"].firstMatch.tap() }
    }

    private func scroll(to element: XCUIElement) {
        for _ in 0..<12 where !element.isHittable { app.swipeUp() }
        // At the edge, iOS can take the tap for its own gesture.
        if element.frame.maxY > app.frame.maxY - 60 {
            let middle = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
            middle.press(forDuration: 0.1, thenDragTo: middle.withOffset(CGVector(dx: 0, dy: -150)))
        }
        XCTAssert(element.isHittable, app.debugDescription)
    }
}
