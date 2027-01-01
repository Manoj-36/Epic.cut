import SwiftUI
import WebKit
struct Web: UIViewRepresentable { func makeUIView(context: Context) -> WKWebView { let w = WKWebView(); w.load(URLRequest(url: URL(string: "http://127.0.0.1:8123/t.html")!)); return w }; func updateUIView(_ v: WKWebView, context: Context) {} }
@main struct Pick: App { var body: some Scene { WindowGroup { Web().ignoresSafeArea() } } }
