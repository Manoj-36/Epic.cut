import XCTest
@testable import Shell

/// The parts without UIKit, the same cases as android/test/app/epiccut/SiteTest.java. Run: swift test (Linux or Mac).
final class ShellTests: XCTestCase {
    let home = Site.origin

    func testAddresses() {
        for (url, path) in ["": "index.html", "/": "index.html", "/index.html": "index.html", "/assets/a%20b.js?x=1#y": "assets/a b.js", "/%E0%B2%95.txt": "ಕ.txt", "/?a=../b": "index.html"] { XCTAssertEqual(Site.path(home + url), path, url) }
        for url in ["/../a", "/a/../b", "/%2e%2e/a", "/a//b", "/a/", "/./a", "/a%5Cb", "/a%00", "/%zz", "/%2", "/ಕ"] { XCTAssertNil(Site.path(home + url), url) }
        for url in ["epiccut://localhost.evil/", "epiccut://other/", "https://localhost/", "file:///etc/passwd", "epiccut://localhost:80/"] { XCTAssertNil(Site.path(url), url); XCTAssertFalse(Site.ours(url)) }
        // A coded slash is a slash: it may not lead out either.
        XCTAssertNil(Site.path(home + "/a%2F..%2Fb"))
    }

    func testTypes() {
        for (f, t) in ["a.js": "text/javascript", "a.mjs": "text/javascript", "A.WASM": "application/wasm", "a.webmanifest": "application/manifest+json", "a.woff2": "font/woff2", "a.onnx": "application/octet-stream", "none": "application/octet-stream"] { XCTAssertEqual(Site.type(f), t) }
    }

    func testRanges() {
        let n: Int64 = 100
        let cases: [(String?, Site.Wanted)] = [
            (nil, .whole), ("", .whole), ("bytes=0-", .part(0, 99)), ("bytes=0-0", .part(0, 0)), ("bytes=5-14", .part(5, 14)), ("bytes=90-500", .part(90, 99)), ("bytes=-10", .part(90, 99)), ("bytes=-500", .part(0, 99)),
            (" Bytes=5 - 14 ", .part(5, 14)), ("bytes=100-", .outside), ("bytes=-0", .outside), ("bytes=9-5", .whole), ("bytes=-", .whole), ("bytes=0-1,5-6", .whole), ("items=0-1", .whole), ("bytes=a-b", .whole), ("bytes=5", .whole), ("bytes=-5-9", .whole), ("bytes=99999999999999999999-", .whole),
        ]
        for (h, w) in cases { XCTAssertEqual(Site.range(h, n), w, h ?? "none") }
        XCTAssertEqual(Site.range("bytes=0-", 0), .outside); XCTAssertEqual(Site.range("bytes=-5", 0), .outside)
    }

    func testAnswers() {
        let size: (String) -> Int64? = { ["index.html": 10, "a.js": 1000, "empty.txt": 0][$0] }
        let page = Site.answer("GET", home + "/", range: nil, size: size)
        XCTAssertEqual(page.status, 200); XCTAssertEqual(page.path, "index.html"); XCTAssertEqual(page.headers["Content-Security-Policy"], Site.policy); XCTAssertEqual(page.headers["Content-Type"], "text/html; charset=utf-8")
        let part = Site.answer("GET", home + "/a.js", range: "bytes=10-19", size: size)
        XCTAssertEqual(part.status, 206); XCTAssertEqual(part.from, 10); XCTAssertEqual(part.length, 10); XCTAssertEqual(part.headers["Content-Range"], "bytes 10-19/1000"); XCTAssertEqual(part.headers["Content-Length"], "10"); XCTAssertNil(part.headers["Content-Security-Policy"])
        let head = Site.answer("HEAD", home + "/a.js", range: nil, size: size); XCTAssertEqual(head.headers["Content-Length"], "1000"); XCTAssertNil(head.path)
        XCTAssertEqual(Site.answer("GET", home + "/a.js", range: "bytes=1000-", size: size).headers["Content-Range"], "bytes */1000")
        for (m, u, s) in [("POST", home + "/", 405), ("GET", home + "/no", 404), ("GET", home + "/../index.html", 404), ("GET", "https://example.com/", 403)] { XCTAssertEqual(Site.answer(m, u, range: nil, size: size).status, s, u) }
        XCTAssertEqual(Site.answer("GET", home + "/empty.txt", range: nil, size: size).length, 0)
    }

    func testLine() {
        XCTAssertEqual(Line("12|piece|a|b")?.rest, "a|b"); XCTAssertEqual(Line("0|leave|")?.word, "leave"); XCTAssertEqual(Line("3|awake|1")?.ok, "3|ok|"); XCTAssertEqual(Line("3|end|")?.no("why"), "3|no|why")
        for bad in ["", "1|end", "x|end|", "|end|", "-1|end|"] { XCTAssertNil(Line(bad), bad) }
    }

    func testParcels() throws {
        func parcel(_ name: String, _ mime: String) -> Parcel { Parcel(name: name, mime: mime, size: 1, share: nil) }
        let p = try JSONDecoder().decode(Parcel.self, from: Data(#"{"name":"My film.mp4","mime":"video/mp4","size":5000000000}"#.utf8)); XCTAssertEqual(p.size, 5_000_000_000); XCTAssertNil(p.share); XCTAssertEqual(p.place, .video)
        XCTAssertEqual(parcel("a", "video/webm").place, .files); XCTAssertEqual(parcel("a", "image/png").place, .picture); XCTAssertEqual(parcel("a", "video/mp4; codecs=avc1").place, .video); XCTAssertEqual(parcel("a", "audio/wav").place, .files)
        for (n, s) in [".hidden": "hidden", "a/b:c.srt": "a b c.srt", "": "Epic Cut", "..": "Epic Cut", "ಮೈಸೂರು.mp4": "ಮೈಸೂರು.mp4"] { XCTAssertEqual(parcel(n, "").safe, s) }
        XCTAssertFalse(parcel("../../a.mp4", "").safe.contains("/")); XCTAssertFalse(parcel("../../a.mp4", "").safe.hasPrefix("."))
        let long = parcel(String(repeating: "ಮ", count: 200) + ".mp4", "").safe; XCTAssertTrue(long.utf8.count <= 180 && long.hasSuffix(".mp4"))
    }

    func testEnds() {
        var e = Ends(); let t = Date(); XCTAssertTrue(e.again(t)); XCTAssertTrue(e.again(t + 1)); XCTAssertTrue(e.again(t + 2)); XCTAssertFalse(e.again(t + 3)); XCTAssertTrue(e.again(t + 100)); e.forget(); XCTAssertTrue(e.again(t + 101))
    }

    func testAsked() {
        XCTAssertEqual(Asked("video/*,image/*,.heic"), Asked("image/png, .MOV")); let s = Asked(".srt,text/vtt"); XCTAssertFalse(s.video || s.picture); XCTAssertFalse(Asked("audio/*").video); XCTAssertFalse(Asked("image/*").video)
    }
}
