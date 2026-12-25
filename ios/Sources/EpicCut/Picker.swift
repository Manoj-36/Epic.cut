#if canImport(UIKit)
import PhotosUI
import Shell
import UIKit
import UniformTypeIdentifiers

/// Fetches files for the page's file fields: from Photos or from the Files app. Photos hands over the original, not a version made
/// smaller for sending, and needs no permission, because the person chooses in a window of iOS's own.
@MainActor
final class Picker: NSObject, PHPickerViewControllerDelegate, UIDocumentPickerDelegate {
    private unowned let page: Page
    private var done: (@MainActor ([URL]?) -> Void)?
    init(_ page: Page) { self.page = page }

    func pick(_ a: Asked, many: Bool, done: @escaping @MainActor ([URL]?) -> Void) {
        finish(nil); self.done = done
        guard a.video || a.picture else { documents(many); return } // sound, subtitles, looks, project copies
        let m = UIAlertController(title: nil, message: nil, preferredStyle: .actionSheet)
        m.addAction(UIAlertAction(title: "Photos", style: .default) { [weak self] _ in self?.photos(a, many) })
        m.addAction(UIAlertAction(title: "Files", style: .default) { [weak self] _ in self?.documents(many) })
        m.addAction(UIAlertAction(title: "Cancel", style: .cancel) { [weak self] _ in self?.finish(nil) })
        if let p = m.popoverPresentationController { p.sourceView = page.view; p.sourceRect = CGRect(x: page.view.bounds.midX, y: page.view.bounds.midY, width: 0, height: 0); p.permittedArrowDirections = [] }
        page.top.present(m, animated: true)
    }

    /// WebKit must get exactly one answer to each question.
    private func finish(_ urls: [URL]?) { let d = done; done = nil; d?(urls) }

    private func photos(_ a: Asked, _ many: Bool) {
        var c = PHPickerConfiguration(); c.selectionLimit = many ? 0 : 1; c.selection = .ordered
        c.preferredAssetRepresentationMode = .current // the file as it is; the other way turns HEVC into H.264 first
        var kinds: [PHPickerFilter] = []; if a.video { kinds.append(.videos) }; if a.picture { kinds.append(.images) }
        c.filter = .any(of: kinds)
        let p = PHPickerViewController(configuration: c); p.delegate = self; p.isModalInPresentation = true
        page.top.present(p, animated: true)
    }

    func picker(_ p: PHPickerViewController, didFinishPicking results: [PHPickerResult]) {
        p.dismiss(animated: true)
        guard !results.isEmpty, let folder = try? Folders.fresh(in: Folders.coming) else { finish(nil); return }
        let cover = wait(), all = DispatchGroup(), got = Basket(results.count)
        for (i, r) in results.enumerated() {
            let from = r.itemProvider, kinds = from.registeredTypeIdentifiers.compactMap { UTType($0) }
            guard let kind = kinds.first(where: { $0.conforms(to: .movie) }) ?? kinds.first(where: { $0.conforms(to: .image) }) else { continue }
            all.enter()
            // The file is ours only until this block ends. Moving it costs nothing, a copy would need its room twice.
            _ = from.loadFileRepresentation(forTypeIdentifier: kind.identifier) { url, _ in
                let kept = url.flatMap { Picker.keep($0, folder) }
                DispatchQueue.main.async { got.files[i] = kept; all.leave() }
            }
        }
        all.notify(queue: .main) { [weak self] in
            cover.removeFromSuperview(); let urls = got.files.compactMap { $0 }; self?.finish(urls.isEmpty ? nil : urls)
            let lost = got.files.count - urls.count
            if lost > 0 { self?.page.say("\(lost) of \(got.files.count) could not be fetched", "If they are in iCloud, check the connection and the free space, then add them again.") }
        }
    }

    private nonisolated static func keep(_ url: URL, _ folder: URL) -> URL? {
        guard let own = try? Folders.fresh(in: folder) else { return nil }
        let to = own.appendingPathComponent(url.lastPathComponent), disk = FileManager.default
        return (try? disk.moveItem(at: url, to: to)) != nil || (try? disk.copyItem(at: url, to: to)) != nil ? to : nil
    }
    /// The chosen files in the order they were tapped. Only touched on the screen's queue.
    private final class Basket: @unchecked Sendable { var files: [URL?]; init(_ n: Int) { files = Array(repeating: nil, count: n) } }

    private func documents(_ many: Bool) {
        let p = UIDocumentPickerViewController(forOpeningContentTypes: [.item], asCopy: true) // the page looks at the kind itself
        p.allowsMultipleSelection = many; p.delegate = self; page.top.present(p, animated: true)
    }
    func documentPicker(_ p: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) { finish(urls) }
    func documentPickerWasCancelled(_ p: UIDocumentPickerViewController) { finish(nil) }

    /// Videos that lie in iCloud have to come down first, and iOS says nothing while they do.
    private func wait() -> UIView {
        let v = UIVisualEffectView(effect: UIBlurEffect(style: .systemThinMaterialDark)), turn = UIActivityIndicatorView(style: .large), words = UILabel()
        words.text = "Fetching from Photos"; words.font = .preferredFont(forTextStyle: .headline); words.textColor = .white; turn.color = .white; turn.startAnimating()
        let s = UIStackView(arrangedSubviews: [turn, words]); s.axis = .vertical; s.spacing = 16; s.alignment = .center; s.translatesAutoresizingMaskIntoConstraints = false
        v.frame = page.view.bounds; v.autoresizingMask = [.flexibleWidth, .flexibleHeight]; v.contentView.addSubview(s); page.view.addSubview(v)
        NSLayoutConstraint.activate([s.centerXAnchor.constraint(equalTo: v.contentView.centerXAnchor), s.centerYAnchor.constraint(equalTo: v.contentView.centerYAnchor)])
        UIAccessibility.post(notification: .screenChanged, argument: words); return v
    }
}
#endif
