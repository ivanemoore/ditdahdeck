package android.content; public class Context { public java.io.File getCacheDir(){ String d = System.getProperty("cachedir"); return d == null ? null : new java.io.File(d); } }
