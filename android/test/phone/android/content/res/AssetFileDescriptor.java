package android.content.res;
import java.io.*;
public class AssetFileDescriptor implements Closeable { private final File f; public AssetFileDescriptor(File f) { this.f = f; } public long getLength() { return f.length(); } public FileInputStream createInputStream() throws IOException { return new FileInputStream(f); } @Override public void close() { } }
