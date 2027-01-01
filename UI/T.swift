import XCTest
final class T: XCTestCase {
  func shot(_ n: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "/tmp/shots/\(n).png")) }
  func tap(_ e: XCUIElement) { e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.55)).tap() }
  func opened(_ app: XCUIApplication) {
    let b = app.webViews.buttons["pick"].firstMatch; XCTAssertTrue(b.waitForExistence(timeout: 90)); sleep(4)
    let lib = app.buttons["Photo Library"].firstMatch
    for i in 0..<5 { if i % 2 == 0 { b.tap() } else { tap(b) }; if lib.waitForExistence(timeout: 6) { break } }
    lib.tap(); _ = app.images.matching(NSPredicate(format: "label BEGINSWITH[c] 'Video'")).firstMatch.waitForExistence(timeout: 90); sleep(3)
  }
  func finish(_ app: XCUIApplication, _ name: String) {
    app.buttons["Done"].firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); let t0 = Date(); let got = app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH 'GOT'")).firstMatch
    for i in 0..<200 { if i % 4 == 0 { shot(String(format: "\(name)-d-%03d-%.0fs", i, Date().timeIntervalSince(t0))) }; if got.exists { break }; sleep(1) }
    try? "\(name): \(Date().timeIntervalSince(t0)) \(got.exists ? got.label : "never")".write(toFile: "/tmp/shots/\(name)-time.txt", atomically: true, encoding: .utf8); shot("\(name)-z")
  }
  func video(_ app: XCUIApplication, _ k: Int) -> XCUIElement { app.images.matching(NSPredicate(format: "label BEGINSWITH[c] 'Video'")).element(boundBy: k) }
  func options(_ a: XCUIApplication, _ n: String, _ k: Int) {
    opened(a); tap(video(a, k)); sleep(1); a.buttons["Sort and Filter"].firstMatch.tap(); sleep(2)
    a.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Options'")).firstMatch.tap(); sleep(3); shot("\(n)-1options"); try? a.debugDescription.write(toFile: "/tmp/shots/\(n)-tree.txt", atomically: true, encoding: .utf8)
    for w in ["Current", "Keep Original", "Original"] { var hit = false; for q in [a.buttons, a.staticTexts, a.cells] { let x = q[w].firstMatch; if x.exists { x.tap(); hit = true; break } }; if hit { break } }; sleep(1); shot("\(n)-2chosen")
    for w in ["Done", "Close", "Back"] { let x = a.navigationBars.buttons[w].firstMatch; if x.exists { x.tap(); break } }; sleep(2); shot("\(n)-3back")
  }
  func look(_ a: XCUIApplication, _ n: String) { opened(a); tap(video(a, 1)); sleep(1); a.buttons["Sort and Filter"].firstMatch.tap(); sleep(2); a.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Options'")).firstMatch.tap(); sleep(3); shot("\(n)-look") }
  func test1Kept() { let a = XCUIApplication(); a.launch(); options(a, "k1", 1); finish(a, "k1"); a.terminate(); sleep(2); a.launch(); look(a, "k2"); a.terminate(); sleep(1); a.launch(); opened(a); tap(video(a, 1)); sleep(1); finish(a, "k3") }
}
