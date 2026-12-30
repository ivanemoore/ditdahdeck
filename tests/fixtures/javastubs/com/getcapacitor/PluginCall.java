package com.getcapacitor;
// Like Capacitor's: getLong only takes a Long (a JS number under 2^31 arrives as an Integer), getInt an Integer.
public class PluginCall {
  public JSObject data = new JSObject(); public JSObject result; public String error;
  public void resolve() {} public void resolve(JSObject o) { result = o; } public void reject(String m) { error = m; }
  public JSObject getData() { return data; }
  public Long getLong(String k, Long d) { Object v = data.get(k); return v instanceof Long ? (Long) v : d; }
  public Integer getInt(String k, Integer d) { Object v = data.get(k); return v instanceof Integer ? (Integer) v : d; }
}
