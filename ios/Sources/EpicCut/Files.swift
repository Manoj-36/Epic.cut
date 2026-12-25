#if canImport(UIKit)
import Foundation
import Shell
import WebKit

/// Gives the page its files out of the package. No server, no port, no network: other apps cannot reach it and it needs no waking
/// up after the background. What may be asked and what is answered is decided in Shell/Site.swift.
final class Files: NSObject, WKURLSchemeHandler {
    private let package = Bundle.main.bundleURL.appendingPathComponent("web", isDirectory: true)
    private let disk = DispatchQueue(label: "app.epiccut.files", qos: .userInitiated, attributes: .concurrent)
    /// Requests the page still waits for. Telling WebKit anything about one it has given up ends the app.
    private var open: [ObjectIdentifier: WKURLSchemeTask] = [:]
    private nonisolated static let piece = 1 << 20

    private nonisolated func place(_ path: String) -> URL? {
        let homes = path.hasPrefix("models/") ? [package, Folders.more] : [package]
        return homes.map { $0.appendingPathComponent(path) }.first { (try? $0.resourceValues(forKeys: [.isRegularFileKey]))?.isRegularFile == true }
    }
    private nonisolated func size(_ path: String) -> Int64? {
        guard let f = place(path), let n = (try? f.resourceValues(forKeys: [.fileSizeKey]))?.fileSize else { return nil }
        return Int64(n)
    }

    @objc(webView:startURLSchemeTask:)
    func webView(_ web: WKWebView, start task: WKURLSchemeTask) {
        let r = task.request
        guard let url = r.url else { task.didFailWithError(URLError(.badURL)); return }
        let a = Site.answer(r.httpMethod ?? "GET", url.absoluteString, range: r.value(forHTTPHeaderField: "Range"), size: size)
        guard let head = HTTPURLResponse(url: url, statusCode: a.status, httpVersion: "HTTP/1.1", headerFields: a.headers) else { task.didFailWithError(URLError(.unknown)); return }
        let id = ObjectIdentifier(task); open[id] = task
        task.didReceive(head)
        guard let path = a.path, a.length > 0, let file = place(path) else { open[id] = nil; task.didFinish(); return }
        disk.async { [weak self] in
            do {
                let h = try FileHandle(forReadingFrom: file); try h.seek(toOffset: UInt64(a.from))
                self?.next(id, h, a.length)
            } catch { DispatchQueue.main.async { self?.fail(id, error) } }
        }
    }
    @objc(webView:stopURLSchemeTask:)
    func webView(_ web: WKWebView, stop task: WKURLSchemeTask) { open[ObjectIdentifier(task)] = nil }

    /// One piece, and the next only when this one is handed over: a 50 MB model must not lie in memory twice.
    private nonisolated func next(_ id: ObjectIdentifier, _ h: FileHandle, _ left: Int64) {
        do {
            let d = try h.read(upToCount: Int(min(left, Int64(Files.piece)))) ?? Data()
            guard !d.isEmpty else { throw URLError(.cannotOpenFile) }
            DispatchQueue.main.async { [weak self] in
                guard let self, let task = self.open[id] else { try? h.close(); return }
                task.didReceive(d); let rest = left - Int64(d.count)
                if rest > 0 { self.disk.async { self.next(id, h, rest) } } else { try? h.close(); self.open[id] = nil; task.didFinish() }
            }
        } catch { try? h.close(); DispatchQueue.main.async { [weak self] in self?.fail(id, error) } }
    }
    private func fail(_ id: ObjectIdentifier, _ e: Error) { open.removeValue(forKey: id)?.didFailWithError(e) }
}
#endif
