#if canImport(UIKit)
import Foundation
import Photos
import Shell

/// Writes a finished file piece by piece, then moves it into Photos or into the app's folder in Files. Moved, not copied: a long
/// video would need its room twice. A file that is only to be shared stays here until the next one. Runs on one queue of its own.
final class Saver: @unchecked Sendable {
    private var parcel: Parcel?, file: URL?, handle: FileHandle?, got: Int64 = 0
    private let lock = NSLock(); private var ready: URL?
    /// The file the share sheet may have. Read from the screen's side.
    var last: URL? { lock.lock(); defer { lock.unlock() }; return ready }
    private func set(_ u: URL?) { lock.lock(); ready = u; lock.unlock() }

    /// Does one step and then says nil, or what went wrong.
    func take(_ l: Line, done: @escaping (String?) -> Void) {
        do {
            switch l.word {
            case "begin": try begin(JSONDecoder().decode(Parcel.self, from: Data(l.rest.utf8))); done(nil)
            case "piece":
                guard let h = handle, let d = Data(base64Encoded: l.rest) else { throw Trouble("The file came in pieces that do not fit. Try again.") }
                try h.write(contentsOf: d); got += Int64(d.count); done(nil)
            case "end": try end(done)
            default: drop(); done(nil)
            }
        } catch { drop(); done(Saver.words(error)) }
    }

    private struct Trouble: Error { let text: String; init(_ t: String) { text = t } }
    private static let full = "There is not enough free space on this iPhone."
    private static func words(_ e: Error) -> String {
        if let t = e as? Trouble { return t.text }
        let n = e as NSError, under = n.userInfo[NSUnderlyingErrorKey] as? NSError
        let noRoom = [n, under].contains { ($0?.domain == NSCocoaErrorDomain && $0?.code == NSFileWriteOutOfSpaceError) || ($0?.domain == NSPOSIXErrorDomain && $0?.code == Int(ENOSPC)) }
        return noRoom ? full : n.localizedDescription
    }

    private func begin(_ p: Parcel) throws {
        drop(); set(nil); try? FileManager.default.removeItem(at: Folders.going)
        let folder = try Folders.fresh(in: Folders.going)
        if let free = try folder.resourceValues(forKeys: [.volumeAvailableCapacityForImportantUsageKey]).volumeAvailableCapacityForImportantUsage, free < p.size + 50_000_000 { throw Trouble(Saver.full) }
        let f = folder.appendingPathComponent(p.safe); try Data().write(to: f)
        handle = try FileHandle(forWritingTo: f); parcel = p; file = f; got = 0
    }

    private func end(_ done: @escaping (String?) -> Void) throws {
        guard let p = parcel, let f = file, let h = handle else { throw Trouble("There is no file to finish.") }
        try h.synchronize(); try h.close(); handle = nil
        guard got == p.size else { throw Trouble("The file did not arrive whole. Try again.") }
        parcel = nil; file = nil
        if p.share == true { set(f); done(nil); return }
        guard p.place != .files else { try keep(f); done(nil); return }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { may in
            guard may == .authorized || may == .limited else { try? FileManager.default.removeItem(at: f); done("Epic Cut may not add to Photos. Allow it in Settings, Apps, Epic Cut, or use Share."); return }
            PHPhotoLibrary.shared().performChanges({
                let how = PHAssetResourceCreationOptions(); how.shouldMoveFile = true; how.originalFilename = p.safe
                PHAssetCreationRequest.forAsset().addResource(with: p.place == .video ? .video : .photo, fileURL: f, options: how)
            }) { ok, e in
                if ok { done(nil); return }
                // Photos does not take every kind of MP4. The work must not be lost over that.
                do { try self.keep(f); done(nil) } catch let second { try? FileManager.default.removeItem(at: f); done(Saver.words(e ?? second)) }
            }
        }
    }

    /// Into the app's folder in Files, under a name that is still free there.
    private func keep(_ f: URL) throws {
        let stem = f.deletingPathExtension().lastPathComponent, ext = f.pathExtension
        var to = Folders.shown.appendingPathComponent(f.lastPathComponent), n = 2
        while FileManager.default.fileExists(atPath: to.path) { to = Folders.shown.appendingPathComponent(ext.isEmpty ? "\(stem) \(n)" : "\(stem) \(n).\(ext)"); n += 1 }
        try FileManager.default.moveItem(at: f, to: to)
    }

    /// Throws an unfinished file away.
    func drop() { try? handle?.close(); if let f = file { try? FileManager.default.removeItem(at: f) }; handle = nil; file = nil; parcel = nil; got = 0 }
}
#endif
