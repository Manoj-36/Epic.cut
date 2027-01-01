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
  func test1Options() { let a = XCUIApplication(); a.launch(); opened(a); tap(video(a, 0)); sleep(1)
    let dots = a.buttons["Sort and Filter"].firstMatch; try? a.debugDescription.write(toFile: "/tmp/shots/o-tree0.txt", atomically: true, encoding: .utf8); if dots.exists { dots.tap() }; sleep(2); shot("o-1dots"); try? a.debugDescription.write(toFile: "/tmp/shots/o-tree1.txt", atomically: true, encoding: .utf8)
    for n in ["Options", "Options…", "Photos Options", "Format"] { let x = a.buttons[n].firstMatch; if x.exists { x.tap(); break } }; sleep(2); shot("o-2options"); try? a.debugDescription.write(toFile: "/tmp/shots/o-tree2.txt", atomically: true, encoding: .utf8)
    for n in ["Current", "Most Compatible"] { for q in [a.buttons, a.staticTexts, a.cells] { let x = q[n].firstMatch; if x.exists { shot("o-3has-\(n)") } } } }
  func test2First() { let a = XCUIApplication(); a.launch(); opened(a); tap(video(a, 0)); sleep(1); finish(a, "v0") }
  func test3Second() { let a = XCUIApplication(); a.launch(); opened(a); tap(video(a, 1)); sleep(1); finish(a, "v1") }
}
