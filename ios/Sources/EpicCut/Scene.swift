#if canImport(UIKit)
import UIKit

@main
final class App: UIResponder, UIApplicationDelegate {
    func application(_ app: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        Folders.tidy(); return true
    }
}

/// The app's one window. Named in Info.plist.
@objc(EpicScene)
final class Scene: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let s = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: s); w.overrideUserInterfaceStyle = .dark
        w.rootViewController = Page(); w.makeKeyAndVisible(); window = w
    }
}

/// Places for files that only pass through. iOS may empty them at any time while the app is closed; nothing in them is the only copy.
enum Folders {
    static let passing = FileManager.default.temporaryDirectory
    static let coming = passing.appendingPathComponent("coming", isDirectory: true), going = passing.appendingPathComponent("going", isDirectory: true)
    /// Visible in the Files app as "Epic Cut".
    static let shown = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    /// Room for models the app may fetch one day (captions): kept by iOS. Answered under the address models/…, see Files.swift.
    static let more = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("more", isDirectory: true)

    /// Left over from last time. At the start nobody reads them any more.
    static func tidy() { for f in [coming, going] { try? FileManager.default.removeItem(at: f) } }
    static func fresh(in folder: URL) throws -> URL {
        let f = folder.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try FileManager.default.createDirectory(at: f, withIntermediateDirectories: true); return f
    }
}
#endif
