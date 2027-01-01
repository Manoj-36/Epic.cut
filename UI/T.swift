import XCTest
final class T: XCTestCase {
  func shot(_ n: String) { try? XCUIScreen.main.screenshot().pngRepresentation.write(to: URL(fileURLWithPath: "/tmp/shots/\(n).png")) }
  func go(_ app: XCUIApplication, _ name: String) {
    let b = app.webViews.buttons["pick"].firstMatch; XCTAssertTrue(b.waitForExistence(timeout: 60)); sleep(2); b.tap(); sleep(2); shot("\(name)-a-menu")
    let lib = app.buttons["Photo Library"].firstMatch; if lib.waitForExistence(timeout: 8) { lib.tap() }; sleep(6); shot("\(name)-b-picker"); try? app.debugDescription.write(toFile: "/tmp/shots/\(name)-tree.txt", atomically: true, encoding: .utf8)
    let v = app.images.matching(NSPredicate(format: "label BEGINSWITH[c] 'Video'")).firstMatch
    if v.exists { v.tap() } else { app.images.matching(identifier: "PXGGridLayout-Info").element(boundBy: 0).tap() }; sleep(2); shot("\(name)-c-chosen")
    for t in ["Add", "Done", "checkmark"] { let x = app.buttons[t].firstMatch; if x.exists && x.isHittable { x.tap(); break } }
    for i in 0..<70 { shot(String(format: "\(name)-d-%02d", i)); usleep(250_000) }
  }
  func testApp() { let a = XCUIApplication(); a.launch(); go(a, "app") }
  func testSafari() { let s = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari"); XCUIDevice.shared.system.open(URL(string: "http://127.0.0.1:8123/t.html")!); _ = s.wait(for: .runningForeground, timeout: 30); go(s, "safari") }
  func testSafariVideoOnly() { let s = XCUIApplication(bundleIdentifier: "com.apple.mobilesafari"); XCUIDevice.shared.system.open(URL(string: "http://127.0.0.1:8123/t.html?a=video/*")!); _ = s.wait(for: .runningForeground, timeout: 30); go(s, "safvid") }
}
