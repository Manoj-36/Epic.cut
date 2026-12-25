#if canImport(UIKit)
import Shell
import UIKit
import WebKit

/// The whole app: one screen with the system's web view and the web app from the package in it.
final class Page: UIViewController, WKNavigationDelegate, WKUIDelegate {
    private var web: WKWebView!
    private var phone: Phone!
    private lazy var picker = Picker(self)
    private var ends = Ends()
    private let ink = UIColor(red: 0x0b / 255, green: 0x0b / 255, blue: 0x0d / 255, alpha: 1)

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    /// The bar at the bottom fades while nobody touches the screen, and a swipe near it needs two goes: the timeline is there.
    override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .bottom }

    override func viewDidLoad() {
        super.viewDidLoad(); view.backgroundColor = ink
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(Files(), forURLScheme: Site.scheme)
        c.websiteDataStore = .default() // on the disk, inside the app: projects live here
        c.allowsInlineMediaPlayback = true; c.mediaTypesRequiringUserActionForPlayback = []
        phone = Phone(self, c.userContentController)
        web = WKWebView(frame: view.bounds, configuration: c); phone.web = web
        web.navigationDelegate = self; web.uiDelegate = self
        web.isOpaque = false; web.backgroundColor = ink; web.underPageBackgroundColor = ink
        web.allowsBackForwardNavigationGestures = false; web.allowsLinkPreview = false
        // The page knows about notch and bars itself (env(safe-area-inset-…)) and scrolls its own lists.
        web.scrollView.contentInsetAdjustmentBehavior = .never; web.scrollView.bounces = false
        web.isInspectable = true // lets a Mac with a cable look into the test app; take it out for a store
        web.translatesAutoresizingMaskIntoConstraints = false; view.addSubview(web)
        NSLayoutConstraint.activate([web.topAnchor.constraint(equalTo: view.topAnchor), web.bottomAnchor.constraint(equalTo: view.bottomAnchor), web.leadingAnchor.constraint(equalTo: view.leadingAnchor), web.trailingAnchor.constraint(equalTo: view.trailingAnchor)])
        // The web view pushes the page up for the keyboard and sometimes leaves it there.
        NotificationCenter.default.addObserver(forName: UIResponder.keyboardDidHideNotification, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.web.scrollView.setContentOffset(.zero, animated: false) }
        }
        start()
    }

    func start() { web.load(URLRequest(url: URL(string: Site.origin + "/")!)) }

    /// A plain message with one button, for the few things the page cannot say itself.
    func say(_ title: String, _ words: String, _ button: String = "OK", then: (() -> Void)? = nil) {
        let a = UIAlertController(title: title, message: words, preferredStyle: .alert)
        a.addAction(UIAlertAction(title: button, style: .default) { _ in then?() }); top.present(a, animated: true)
    }
    var top: UIViewController { var v: UIViewController = self; while let n = v.presentedViewController, !n.isBeingDismissed { v = n }; return v }

    // MARK: Where the page may go

    // The names in @objc are the ones iOS calls by: a method whose Swift types differ by a hair would otherwise never be called.
    @objc(webView:decidePolicyForNavigationAction:decisionHandler:)
    func webView(_ w: WKWebView, decidePolicyFor go: WKNavigationAction, decisionHandler: @escaping @MainActor @Sendable (WKNavigationActionPolicy) -> Void) {
        guard let url = go.request.url else { decisionHandler(.cancel); return }
        let main = go.targetFrame?.isMainFrame ?? true
        if Site.ours(url.absoluteString) || (!main && ["about", "blob"].contains(url.scheme ?? "")) { decisionHandler(.allow); return }
        decisionHandler(.cancel); outside(go)
    }
    /// A link to another place opens in Safari, and only when it was tapped.
    private func outside(_ go: WKNavigationAction) {
        if go.navigationType == .linkActivated, let u = go.request.url, u.scheme == "https" { UIApplication.shared.open(u) }
    }
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for go: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? { outside(go); return nil }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) { phone.open(); check() }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { say("Epic Cut did not start", e.localizedDescription, "Try again") { [weak self] in self?.start() } }

    /// Everything the editor needs and an unsafe address would silently lack. Seen at once, rather than as a strange fault later.
    private func check() {
        let ask = "const m = []; if (!isSecureContext) m.push('safe place'); if (!('VideoEncoder' in window)) m.push('WebCodecs'); if (!('OffscreenCanvas' in window)) m.push('OffscreenCanvas'); try { await navigator.storage.getDirectory() } catch { m.push('private files') } return m.join(', ')"
        web.callAsyncJavaScript(ask, arguments: [:], in: nil, in: .page) { [weak self] r in
            if case .success(let v) = r, let missing = v as? String, !missing.isEmpty { self?.say("This iPhone lacks something", "Epic Cut needs: \(missing). An update of iOS may bring it.") }
        }
    }

    /// iOS ends the page's process when memory runs out. The page starts anew; projects are on the disk.
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) {
        phone.hangUp()
        if ends.again() { start() } else {
            say("Epic Cut stopped several times", "The phone may be short of memory. Close other apps, then go on. Your projects are kept.", "Go on") { [weak self] in self?.ends.forget(); self?.start() }
        }
    }

    // MARK: What the page may use

    /// Our own page asks once, in iOS's own words. Frames and the camera get nothing.
    @objc(webView:requestMediaCapturePermissionForOrigin:initiatedByFrame:type:decisionHandler:)
    func webView(_ w: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping @MainActor @Sendable (WKPermissionDecision) -> Void) {
        decisionHandler(type == .microphone && frame.isMainFrame && origin.protocol == Site.scheme ? .grant : .deny)
    }

    /// From iOS 18.4 the app may open its own chooser for a file field. Before that WebKit opens one, which may turn a video into
    /// another format first (slow, and a loss).
    @available(iOS 18.4, *)
    @objc(webView:runOpenPanelWithParameters:initiatedByFrame:completionHandler:)
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor @Sendable ([URL]?) -> Void) {
        guard frame.isMainFrame else { completionHandler(nil); return }
        picker.pick(phone.asked, many: p.allowsMultipleSelection, done: completionHandler)
    }
}
#endif
