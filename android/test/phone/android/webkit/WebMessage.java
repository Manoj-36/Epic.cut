package android.webkit;
public class WebMessage { private final String s; private final WebMessagePort[] p; public WebMessage(String s) { this(s, null); } public WebMessage(String s, WebMessagePort[] p) { this.s = s; this.p = p; } public String getData() { return s; } public WebMessagePort[] getPorts() { return p; } }
