package org.json;
import java.util.*;
import java.util.regex.*;
/** Just enough for one flat object. */
public class JSONObject {
    private final Map<String, String> all = new LinkedHashMap<>(); public JSONObject() { }
    public JSONObject(String s) throws JSONException { Matcher m = Pattern.compile("\"(\\w+)\":(?:\"([^\"]*)\"|(\\d+))").matcher(s); while (m.find()) all.put(m.group(1), m.group(2) != null ? m.group(2) : m.group(3)); if (all.isEmpty()) throw new JSONException("no object: " + s); }
    public String getString(String k) throws JSONException { if (!all.containsKey(k)) throw new JSONException("No value for " + k); return all.get(k); } public long getLong(String k) throws JSONException { return Long.parseLong(getString(k)); }
    public JSONObject put(String k, Object v) throws JSONException { all.put(k, String.valueOf(v)); return this; } @Override public String toString() { return all.toString(); }
}
