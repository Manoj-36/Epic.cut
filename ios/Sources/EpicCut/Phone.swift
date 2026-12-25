#if canImport(UIKit)
import Shell
import UIKit
import WebKit

/// Everything the page can ask of the phone, eight words in all: begin, piece, end (save a file), drop, share, awake, leave, tap.
/// The page gets one end of a private line. The other end is in a script of the app's own world, which the page's scripts and its
/// frames cannot see; only from there can a message reach this class. The page's side: web/src/ui/home/shell.ts.
@MainActor
final class Phone: NSObject, WKScriptMessageHandler {
    weak var web: WKWebView?
    /// What the file field that was pressed last wants to have.
    private(set) var asked = Asked("")
    private unowned let page: Page
    private let world = WKContentWorld.world(name: "epic-cut"), disk = DispatchQueue(label: "app.epiccut.saver"), saver = Saver()
    /// Counts the lines: an answer for a page that is gone must not reach the next one.
    private var call = 0
    private let feel = UISelectionFeedbackGenerator()

    /// The click is heard here, before the file field opens its chooser, because iOS does not tell the app what the field accepts.
    private static let script = """
    (() => {
      const phone = webkit.messageHandlers.phone; let port = null;
      globalThis.epicOpen = () => { port?.close(); const c = new MessageChannel(); port = c.port1; port.onmessage = (e) => phone.postMessage(String(e.data)); window.postMessage('epic-cut-shell-1', '/', [c.port2]); };
      globalThis.epicSay = (s) => port?.postMessage(s);
      window.addEventListener('click', (e) => { const i = e.target; if (i instanceof HTMLInputElement && i.type === 'file') phone.postMessage('0|pick|' + i.accept); }, true);
    })();
    """

    init(_ page: Page, _ c: WKUserContentController) {
        self.page = page; super.init()
        c.addUserScript(WKUserScript(source: Phone.script, injectionTime: .atDocumentStart, forMainFrameOnly: true, in: world))
        c.add(self, contentWorld: world, name: "phone")
    }

    /// Called when the page has loaded.
    func open() { hangUp(); web?.evaluateJavaScript("epicOpen()", in: nil, in: world, completionHandler: nil) }
    /// The page is gone: what it had begun is thrown away and the screen may go off again.
    func hangUp() { call += 1; awake(false); let s = saver; disk.async { s.drop() } }
    private func say(_ s: String, _ to: Int) {
        guard to == call else { return }
        web?.callAsyncJavaScript("epicSay(s)", arguments: ["s": s], in: nil, in: world, completionHandler: nil)
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        guard m.frameInfo.isMainFrame, m.frameInfo.securityOrigin.protocol == Site.scheme, let s = m.body as? String, let l = Line(s) else { return }
        let now = call
        switch l.word {
        case "pick": asked = Asked(l.rest)
        case "tap": feel.selectionChanged()
        case "leave": break // an iPhone app does not close itself
        case "awake": awake(l.rest == "1"); say(l.ok, now)
        case "share": say(share() ? l.ok : l.no("There is nothing to share yet."), now)
        case "begin", "piece", "end", "drop":
            // One step after the other beside the screen. The page sends the next piece when this one is on the disk.
            disk.async { [saver] in
                saver.take(l) { why in DispatchQueue.main.async { [weak self] in self?.say(why.map(l.no) ?? l.ok, now) } }
            }
        default: say(l.no("unknown"), now)
        }
    }

    private func awake(_ on: Bool) { UIApplication.shared.isIdleTimerDisabled = on }

    /// Shares the file handed over last. The sheet reads it from the disk, so nothing is copied into memory.
    private func share() -> Bool {
        guard let f = saver.last else { return false }
        let s = UIActivityViewController(activityItems: [f], applicationActivities: nil), on = page.top
        if let p = s.popoverPresentationController { p.sourceView = on.view; p.sourceRect = CGRect(x: on.view.bounds.midX, y: on.view.bounds.midY, width: 0, height: 0); p.permittedArrowDirections = [] } // an iPad needs a place for it
        on.present(s, animated: true); return true
    }
}
#endif
