package com.getcapacitor;
public class JSObject extends java.util.HashMap<String,Object> {
  public JSObject put(String k, Object v) { super.put(k, v); return this; }
  // Like org.json's optLong: any number.
  public long optLong(String k, long d) { Object v = get(k); return v instanceof Number ? ((Number) v).longValue() : d; }
}
