package android.net;
public class Uri implements android.os.Parcelable {
    private final String s; private Uri(String s) { this.s = s; }
    public static Uri parse(String s) { return new Uri(s); }
    public String getScheme() { int i = s.indexOf(':'); return i < 0 ? null : s.substring(0, i); }
    @Override public String toString() { return s; } @Override public boolean equals(Object o) { return o instanceof Uri && ((Uri) o).s.equals(s); } @Override public int hashCode() { return s.hashCode(); }
    @Override public int describeContents() { return 0; } @Override public void writeToParcel(android.os.Parcel p, int f) { }
}
