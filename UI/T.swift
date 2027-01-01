import XCTest
final class T: XCTestCase {
  func shot(_ n: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "/tmp/shots/\(n).png")) }
  func go(_ app: XCUIApplication, _ name: String) {
    let b = app.webViews.buttons["pick"].firstMatch; XCTAssertTrue(b.waitForExistence(timeout: 90)); sleep(5)
    let lib = app.buttons["Photo Library"].firstMatch
    for i in 0..<5 { if i % 2 == 0 { b.tap() } else { b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap() }; if lib.waitForExistence(timeout: 6) { break } }
    shot("\(name)-a-menu"); lib.tap()
    let v = app.images.matching(NSPredicate(format: "label BEGINSWITH[c] 'Video'")).firstMatch; _ = v.waitForExistence(timeout: 90); sleep(4); shot("\(name)-b-picker"); v.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6)).tap(); sleep(2); shot("\(name)-c-chosen")
    app.buttons["Done"].firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap(); let t0 = Date()
    for i in 0..<90 { shot(String(format: "\(name)-d-%02d-%.1fs", i, Date().timeIntervalSince(t0))); usleep(200_000) }
    try? app.debugDescription.write(toFile: "/tmp/shots/\(name)-tree.txt", atomically: true, encoding: .utf8)
  }
  func testApp() { let a = XCUIApplication(); a.launch(); go(a, "app") }
  func testSafari() { let s = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari"); XCUIDevice.shared.system.open(URL(string: "http://127.0.0.1:8123/t.html")!); _ = s.wait(for: .runningForeground, timeout: 30); go(s, "safari") }
  func testSafariVideoOnly() { let s = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari"); XCUIDevice.shared.system.open(URL(string: "http://127.0.0.1:8123/t.html?a=video/*")!); _ = s.wait(for: .runningForeground, timeout: 30); go(s, "safvid") }
}
