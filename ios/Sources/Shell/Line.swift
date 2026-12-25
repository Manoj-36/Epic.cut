import Foundation

/// A message from the page: "number|word|rest". The answer is "number|ok|" or "number|no|why". The page's side is
/// web/src/ui/home/shell.ts, the same line as in the Android app.
public struct Line: Equatable {
    public let id: String, word: String, rest: String
    public init?(_ s: String) {
        let a = s.split(separator: "|", maxSplits: 2, omittingEmptySubsequences: false)
        guard a.count == 3, !a[0].isEmpty, a[0].utf8.allSatisfy({ (48...57).contains($0) }) else { return nil }
        id = String(a[0]); word = String(a[1]); rest = String(a[2])
    }
    public var ok: String { "\(id)|ok|" }
    public func no(_ why: String) -> String { "\(id)|no|\(why)" }
}

/// What the page says about a file it is about to hand over, piece by piece.
public struct Parcel: Codable, Equatable {
    public let name: String, mime: String, size: Int64
    /// Only to be shared: then it does not go to Photos first, because the share sheet offers that itself.
    public let share: Bool?

    public enum Place { case video, picture, files }
    /// Photos takes MP4 and MOV and the usual pictures. All else goes to the app's own folder in Files.
    public var place: Place {
        switch mime.lowercased().prefix(while: { $0 != ";" }) {
        case "video/mp4", "video/quicktime": return .video
        case "image/jpeg", "image/png", "image/heic", "image/gif", "image/webp": return .picture
        default: return .files
        }
    }

    /// The name without anything that could lead out of the folder, hide the file or be too long for the disk.
    public var safe: String {
        let bad = CharacterSet(charactersIn: "/\\:").union(.controlCharacters)
        let s = name.components(separatedBy: bad).joined(separator: " ").trimmingCharacters(in: CharacterSet(charactersIn: ". ").union(.whitespaces))
        guard !s.isEmpty else { return "Epic Cut" }
        guard s.utf8.count > 180 else { return s }
        let end = NSString(string: s).pathExtension; var stem = NSString(string: s).deletingPathExtension
        while stem.utf8.count > 160 { stem.removeLast() }
        return end.isEmpty || end.utf8.count > 12 ? stem : stem + "." + end
    }
}

/// How often the page's process ended lately. After four times within a minute something is wrong, and starting it again and again
/// would only make the phone hot.
public struct Ends {
    private var at: [Date] = []
    public init() {}
    public mutating func again(_ now: Date = Date()) -> Bool { at = at.filter { now.timeIntervalSince($0) < 60 } + [now]; return at.count < 4 }
    public mutating func forget() { at = [] }
}

/// What a file field asks for, from its "accept" words.
public struct Asked: Equatable {
    public let video: Bool, picture: Bool
    public init(_ accept: String) {
        let a = accept.lowercased().split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }
        video = a.contains { $0.hasPrefix("video/") || [".mp4", ".mov", ".m4v"].contains($0) }
        picture = a.contains { $0.hasPrefix("image/") || [".jpg", ".jpeg", ".png", ".heic"].contains($0) }
    }
}
