import java.io.*;
import java.util.*;
import java.util.zip.*;
import jdk.internal.org.objectweb.asm.*;

/** Makes a phone out of the compiler's jar, in which every method only throws: afterwards each does nothing and answers 0, null or itself. */
public class Soft {
    public static void main(String[] a) throws Exception {
        try (ZipFile in = new ZipFile(a[0]); ZipOutputStream out = new ZipOutputStream(new FileOutputStream(a[1]))) {
            for (ZipEntry e : Collections.list(in.entries())) if (e.getName().startsWith("android/") && e.getName().endsWith(".class")) {
                ClassReader r = new ClassReader(in.getInputStream(e)); ClassWriter w = new ClassWriter(0); final String me = r.getClassName(); final boolean face = (r.getAccess() & Opcodes.ACC_INTERFACE) != 0;
                r.accept(new ClassVisitor(Opcodes.ASM8, w) {
                    @Override public void visit(int v, int access, String n, String s, String up, String[] i) { super.visit(v, face ? access : access & ~(Opcodes.ACC_ABSTRACT | Opcodes.ACC_FINAL), n, s, up, i); }
                    @Override public MethodVisitor visitMethod(int access, String n, String d, String s, String[] x) {
                        if (face) return super.visitMethod(access, n, d, s, x);
                        final boolean fixed = (access & Opcodes.ACC_STATIC) != 0; final MethodVisitor m = super.visitMethod(access & ~(Opcodes.ACC_ABSTRACT | Opcodes.ACC_NATIVE | Opcodes.ACC_FINAL), n, d, s, x);
                        if ((access & (Opcodes.ACC_ABSTRACT | Opcodes.ACC_NATIVE)) != 0) { m.visitCode(); end(m, d, fixed, me); m.visitEnd(); return null; }
                        return new MethodVisitor(Opcodes.ASM8, m) {
                            private boolean over;
                            @Override public void visitTypeInsn(int op, String t) { if (over) return; if (op == Opcodes.NEW && t.equals("java/lang/RuntimeException")) { over = true; end(m, d, fixed, me); } else super.visitTypeInsn(op, t); }
                            @Override public void visitInsn(int op) { if (!over) super.visitInsn(op); }
                            @Override public void visitLdcInsn(Object o) { if (!over) super.visitLdcInsn(o); }
                            @Override public void visitMethodInsn(int op, String o, String k, String t, boolean i) { if (!over) super.visitMethodInsn(op, o, k, t, i); }
                            @Override public void visitVarInsn(int op, int i) { if (!over) super.visitVarInsn(op, i); }
                            @Override public void visitMaxs(int st, int lo) { if (!over) super.visitMaxs(st, lo); }
                        };
                    }
                    @Override public void visitEnd() { // newer than the jar
                        if (me.equals("android/content/Context")) more("startForegroundService", "(Landroid/content/Intent;)Landroid/content/ComponentName;", "startService");
                        if (me.equals("android/app/NotificationManager")) more("createNotificationChannel", "(Landroid/app/NotificationChannel;)V", null);
                        if (me.equals("android/app/Notification$Builder")) more("setChannelId", "(Ljava/lang/String;)Landroid/app/Notification$Builder;", null);
                        super.visitEnd();
                    }
                    private void more(String n, String d, String calls) {
                        MethodVisitor m = super.visitMethod(Opcodes.ACC_PUBLIC, n, d, null, null); m.visitCode();
                        if (calls != null) { m.visitVarInsn(Opcodes.ALOAD, 0); m.visitVarInsn(Opcodes.ALOAD, 1); m.visitMethodInsn(Opcodes.INVOKEVIRTUAL, me, calls, d, false); m.visitInsn(Opcodes.ARETURN); m.visitMaxs(2, 2); } else end(m, d, false, me);
                        m.visitEnd();
                    }
                }, ClassReader.SKIP_DEBUG | ClassReader.SKIP_FRAMES);
                out.putNextEntry(new ZipEntry(e.getName())); out.write(w.toByteArray()); out.closeEntry();
            }
        }
    }
    static void end(MethodVisitor m, String d, boolean fixed, String me) {
        Type t = Type.getReturnType(d); int size = fixed ? 0 : 1; for (Type p : Type.getArgumentTypes(d)) size += p.getSize();
        switch (t.getSort()) {
            case Type.VOID: m.visitInsn(Opcodes.RETURN); break;
            case Type.LONG: m.visitInsn(Opcodes.LCONST_0); m.visitInsn(Opcodes.LRETURN); break;
            case Type.FLOAT: m.visitInsn(Opcodes.FCONST_0); m.visitInsn(Opcodes.FRETURN); break;
            case Type.DOUBLE: m.visitInsn(Opcodes.DCONST_0); m.visitInsn(Opcodes.DRETURN); break;
            case Type.OBJECT: case Type.ARRAY: if (!fixed && t.getInternalName().equals(me)) m.visitVarInsn(Opcodes.ALOAD, 0); else m.visitInsn(Opcodes.ACONST_NULL); m.visitInsn(Opcodes.ARETURN); break;
            default: m.visitInsn(Opcodes.ICONST_0); m.visitInsn(Opcodes.IRETURN);
        }
        m.visitMaxs(3, size);
    }
}
