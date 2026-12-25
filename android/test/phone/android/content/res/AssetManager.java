package android.content.res;
import java.io.*;
public class AssetManager { public static File root; public final AssetFileDescriptor openFd(String p) throws IOException { File f = new File(root, p); if (!f.isFile() || p.endsWith(".wasm")) throw new FileNotFoundException(p); return new AssetFileDescriptor(f); } public final InputStream open(String p) throws IOException { return open(p, 0); } public final InputStream open(String p, int how) throws IOException { return new FileInputStream(new File(root, p)); } }
