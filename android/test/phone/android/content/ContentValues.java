package android.content;
import java.util.*;
public class ContentValues { public final Map<String, Object> all = new TreeMap<>(); public void put(String k, String v) { all.put(k, v); } public void put(String k, Integer v) { all.put(k, v); } public void put(String k, Long v) { all.put(k, v); } }
