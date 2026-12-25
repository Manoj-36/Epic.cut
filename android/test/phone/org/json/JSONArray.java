package org.json;
public class JSONArray { private final java.util.List<Object> all = new java.util.ArrayList<>(); public JSONArray put(Object o) { all.add(o); return this; } @Override public String toString() { return all.toString(); } }
