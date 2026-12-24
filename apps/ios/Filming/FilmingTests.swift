import XCTest

/// Plays the scenes of the TikTok videos in the simulator. The Mac side
/// (scripts/film-simulator.sh) records the screen: it is asked through files, since the simulator shares the Mac's disk.
final class FilmingTests: XCTestCase {
    private struct Destination {
        let id: String, spot: String, category: String
    }

    private let destinations = [
        Destination(id: "dubai", spot: "Burj Khalifa", category: "Luxe"),
        Destination(id: "miami", spot: "Miami Beach", category: "Plages"),
        Destination(id: "newyork", spot: "New York", category: "Villes"),
    ]
    private let signals = URL(fileURLWithPath: "/tmp/anyloc-filming")

    override func setUp() {
        continueAfterFailure = true
    }

    // MARK: - Scenes

    func testAnyloc() throws {
        // By bundle id: going through Xcode's launcher times out on a slow Mac.
        let app = XCUIApplication(bundleIdentifier: "io.anyloc.app")
        app.launchArguments = ["-UIPreviewHome"]
        for destination in destinations {
            app.launch()
            // Off camera: start from an active position in Paris, so the flight has an origin.
            pick("Paris", in: "Villes", app: app)
            app.buttons["Définir cette position"].tap()
            wait(9)

            record("anyloc-\(destination.id)") {
                wait(0.8)
                tap(app.buttons["Explorer"], "explorer")
                wait(0.7)
                if destination.category != "Villes" {
                    tap(app.buttons[destination.category].firstMatch, "categorie")
                    wait(0.5)
                }
                tap(row(destination.spot, app: app), "lieu")
                wait(1.6)
                tap(app.buttons["Définir cette position"], "definir")
                wait(9)
            }
        }
    }

    // MARK: - Gestures

    private func pick(_ spot: String, in category: String, app: XCUIApplication) {
        let explore = app.buttons["Explorer"]
        _ = explore.waitForExistence(timeout: 90)
        explore.tap()
        wait(0.6)
        app.buttons[category].firstMatch.tap()
        wait(0.4)
        row(spot, app: app).tap()
        wait(1)
    }

    private func row(_ spot: String, app: XCUIApplication) -> XCUIElement {
        app.buttons.containing(NSPredicate(format: "label CONTAINS %@", spot)).firstMatch
    }

    private func tap(_ element: XCUIElement, _ name: String) {
        guard element.waitForExistence(timeout: 4) else { return note("introuvable-\(name)") }
        let frame = element.frame
        element.tap()
        note("tap-\(name)", x: frame.midX, y: frame.midY)
    }

    // MARK: - Talking to the Mac

    private func record(_ name: String, scene: () -> Void) {
        ask("record-\(name)")
        note("debut-\(name)")
        scene()
        ask("stop-\(name)")
    }

    private func ask(_ request: String) {
        let file = signals.appendingPathComponent("ask/\(request)")
        try? Data().write(to: file)
        let deadline = Date().addingTimeInterval(20)
        // The Mac deletes the file once it is done.
        while FileManager.default.fileExists(atPath: file.path), Date() < deadline { wait(0.05) }
    }

    private func note(_ event: String, x: Double = 0, y: Double = 0) {
        let line = String(format: "%.3f %@ %.1f %.1f\n", Date().timeIntervalSince1970, event, x, y)
        let file = signals.appendingPathComponent("events.txt")
        if let handle = try? FileHandle(forWritingTo: file) {
            handle.seekToEndOfFile()
            handle.write(Data(line.utf8))
            try? handle.close()
        }
    }

    private func wait(_ seconds: Double) {
        Thread.sleep(forTimeInterval: seconds)
    }
}
