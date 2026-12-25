import Foundation

/// Decides how the page's requests are answered from the files in the package: addresses, types, ranges, policy. Plain Swift
/// without UIKit, so that it is tested on any computer. The same rules as android/src/app/epiccut/Site.java.
public enum Site {
    public static let scheme = "epiccut"
    /// "localhost" is on purpose: WebKit takes it for a safe place, and only there are WebCodecs and private files allowed.
    /// Never change it: projects belong to this address.
    public static let origin = "epiccut://localhost"
    /// What the page may do. The same words as POLICY in web/vite.config.ts; ios/test.sh compares them.
    public static let policy = "default-src 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; connect-src 'self' blob: data:; "
        + "img-src 'self' blob: data:; media-src 'self' blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; "
        + "manifest-src 'self'; base-uri 'none'; form-action 'none'; frame-src 'self'; object-src 'none'"

    public static func ours(_ url: String) -> Bool { url == origin || url.hasPrefix(origin + "/") }

    /// The file an address stands for, or nil for anything that is not a plain path inside the site.
    public static func path(_ url: String) -> String? {
        guard ours(url), url.utf8.allSatisfy({ $0 < 128 }) else { return nil } // the browser sends other letters as %XX
        let raw = url.dropFirst(origin.count).prefix { $0 != "#" && $0 != "?" }
        guard let p = String(raw).removingPercentEncoding, !p.contains("\\"), !p.contains("\0") else { return nil }
        if p.isEmpty || p == "/" { return "index.html" }
        let parts = p.dropFirst().split(separator: "/", omittingEmptySubsequences: false)
        return parts.contains { $0.isEmpty || $0 == "." || $0 == ".." } ? nil : parts.joined(separator: "/")
    }

    /// Scripts and WebAssembly are refused by the browser unless their type is exactly right.
    public static func type(_ path: String) -> String {
        switch NSString(string: path).pathExtension.lowercased() {
        case "html": return "text/html"
        case "js", "mjs": return "text/javascript"
        case "css": return "text/css"
        case "json": return "application/json"
        case "webmanifest": return "application/manifest+json"
        case "txt": return "text/plain"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "webp": return "image/webp"
        case "wasm": return "application/wasm"
        case "woff2": return "font/woff2"
        case "ttf": return "font/ttf"
        case "mp4": return "video/mp4"
        case "webm": return "video/webm"
        case "mp3": return "audio/mpeg"
        case "m4a": return "audio/mp4"
        case "wav": return "audio/wav"
        default: return "application/octet-stream"
        }
    }

    public enum Wanted: Equatable { case whole, part(Int64, Int64) /* first and last byte */, outside }

    /// What a Range header asks of a file of this size. Whatever is not understood means the whole file, as the rules of HTTP want it.
    public static func range(_ header: String?, _ size: Int64) -> Wanted {
        guard let h = header?.trimmingCharacters(in: .whitespaces).lowercased(), h.hasPrefix("bytes=") else { return .whole }
        let two = h.dropFirst(6).split(separator: "-", maxSplits: 1, omittingEmptySubsequences: false).map { $0.trimmingCharacters(in: .whitespaces) }
        guard two.count == 2, two.allSatisfy({ $0.utf8.allSatisfy { (48...57).contains($0) } }) else { return .whole } // several ranges end here too
        let from = Int64(two[0]), to = Int64(two[1])
        if two[0].isEmpty { guard let last = to else { return .whole }; return last == 0 || size == 0 ? .outside : .part(max(0, size - last), size - 1) }
        guard let a = from, two[1].isEmpty || to != nil else { return .whole }
        if let b = to, b < a { return .whole }
        return a >= size ? .outside : .part(a, min(to ?? size - 1, size - 1))
    }

    public struct Answer: Equatable {
        public var status: Int, headers: [String: String], path: String?, from: Int64 = 0, length: Int64 = 0
    }

    /// `size` gives a file's length, or nil where there is none.
    public static func answer(_ method: String, _ url: String, range wanted: String?, size: (String) -> Int64?) -> Answer {
        func none(_ s: Int, _ more: [String: String] = [:]) -> Answer { Answer(status: s, headers: more.merging(["Content-Type": "text/plain; charset=utf-8", "Content-Length": "0"]) { a, _ in a }, path: nil) }
        guard ours(url) else { return none(403) }
        guard method == "GET" || method == "HEAD" else { return none(405) }
        guard let p = path(url), let n = size(p) else { return none(404) }
        let t = type(p), words = t.hasPrefix("text/") || t.hasSuffix("json") || t.hasSuffix("+xml")
        var a = Answer(status: 200, headers: [
            "Content-Type": words ? t + "; charset=utf-8" : t, "Accept-Ranges": "bytes",
            "X-Content-Type-Options": "nosniff", "Cache-Control": "no-cache", "Referrer-Policy": "no-referrer",
        ], path: p, length: n)
        switch range(wanted, n) {
        case .outside: return none(416, ["Content-Range": "bytes */\(n)"])
        case .part(let x, let y): a.status = 206; a.from = x; a.length = y - x + 1; a.headers["Content-Range"] = "bytes \(x)-\(y)/\(n)"
        case .whole: break
        }
        a.headers["Content-Length"] = String(a.length)
        if p == "index.html" { a.headers["Content-Security-Policy"] = policy }
        if method == "HEAD" { a.path = nil }
        return a
    }
}
