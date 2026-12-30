package com.ditdahdeck.app;

import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStreamWriter;
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.BitSet;
import java.util.Enumeration;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.GZIPOutputStream;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * The offline US callsign database on Android: the same as electron/fcc.cjs. Downloads the FCC's weekly amateur
 * license file (l_amat.zip, ~170 MB) to the app's cache, reads HD.dat (active licenses) and EN.dat (names and
 * addresses), and writes "CALL|Name|City|ST|ZIP" lines, gzipped, which the app reads back in pieces with read().
 * Memory stays small: active licenses are a BitSet of their numeric IDs, and lines go straight to the gzip file.
 */
@CapacitorPlugin(name = "RigFcc")
public class RigFccPlugin extends Plugin {
    static final String FCC_URL = "https://data.fcc.gov/download/pub/uls/complete/l_amat.zip";
    private volatile boolean busy = false;

    private File zipFile() { return new File(getContext().getCacheDir(), "fcc-l_amat.zip"); }
    private File outFile() { return new File(getContext().getCacheDir(), "fcc-callsigns.txt.gz"); }

    private void progress(String msg) { JSObject o = new JSObject(); o.put("msg", msg); notifyListeners("progress", o); }

    @PluginMethod
    public void build(PluginCall call) {
        if (busy) { call.reject("Already building the FCC database"); return; }
        busy = true;
        new Thread(() -> {
            try {
                download(zipFile());
                int n = buildFromZip(zipFile(), outFile());
                JSObject r = new JSObject();
                r.put("count", n);
                r.put("bytes", outFile().length());
                call.resolve(r);
            } catch (Exception e) {
                outFile().delete();
                call.reject(e.getMessage() == null ? e.toString() : e.getMessage());
            } finally {
                zipFile().delete();
                busy = false;
            }
        }, "fcc-build").start();
    }

    /** A piece of the built file, base64 (offset, length in bytes). */
    @PluginMethod
    public void read(PluginCall call) {
        // Not call.getLong: Capacitor's getLong only accepts a Long, and a JavaScript number under 2^31 arrives as an
        // Integer, so every offset read as 0 and the second 4 MB piece failed ("offset is out of bounds", Dec 2026).
        long off = call.getData().optLong("offset", 0L);
        int len = call.getInt("length", 4 << 20);
        try (RandomAccessFile f = new RandomAccessFile(outFile(), "r")) {
            long left = f.length() - off;
            byte[] b = new byte[(int) Math.max(0, Math.min(len, left))];
            f.seek(off);
            f.readFully(b);
            JSObject r = new JSObject();
            r.put("data", Base64.encodeToString(b, Base64.NO_WRAP));
            call.resolve(r);
        } catch (Exception e) { call.reject("Couldn't read the FCC database: " + e.getMessage()); }
    }

    /** Deletes the built file once the app has saved it. */
    @PluginMethod
    public void done(PluginCall call) { outFile().delete(); zipFile().delete(); call.resolve(); }

    private void download(File dest) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(FCC_URL).openConnection();
        c.setRequestProperty("User-Agent", "DitDahDeck");
        // Android adds "Accept-Encoding: gzip" by itself, and the FCC's server answers HTTP 403 to a request that has
        // it without an Accept-Language (Dec 2026).
        c.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
        c.setConnectTimeout(30000);
        c.setReadTimeout(60000);
        try {
            int code = c.getResponseCode();
            if (code != 200) throw new Exception("FCC download failed: HTTP " + code);
            long total = c.getContentLengthLong();
            long got = 0, last = 0;
            byte[] buf = new byte[1 << 16];
            try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(dest)) {
                int r;
                while ((r = in.read(buf)) > 0) {
                    out.write(buf, 0, r);
                    got += r;
                    if (got - last > 4_000_000) {
                        last = got;
                        progress(String.format(Locale.US, "Downloading from the FCC… %d%s MB", got / 1_000_000, total > 0 ? " of " + total / 1_000_000 : ""));
                    }
                }
            }
        } finally { c.disconnect(); }
    }

    private static ZipEntry find(ZipFile z, String suffix) {
        Enumeration<? extends ZipEntry> es = z.entries();
        while (es.hasMoreElements()) { ZipEntry e = es.nextElement(); if (e.getName().toUpperCase(Locale.US).endsWith(suffix)) return e; }
        return null;
    }

    private static int usi(String s) { try { return Integer.parseInt(s.trim()); } catch (Exception e) { return -1; } }

    private static final Pattern WORD = Pattern.compile("(^|[\\s\\-'.(])([a-z])");
    private static final Pattern ROMAN = Pattern.compile("\\b(Ii|Iii|Iv)\\b");
    /** "SMITH JR" → "Smith Jr", as in fcc.cjs. */
    static String title(String s) {
        Matcher m = WORD.matcher(s.toLowerCase(Locale.US));
        StringBuffer b = new StringBuffer();
        while (m.find()) m.appendReplacement(b, Matcher.quoteReplacement(m.group(1) + m.group(2).toUpperCase(Locale.US)));
        m.appendTail(b);
        Matcher r = ROMAN.matcher(b.toString());
        StringBuffer c = new StringBuffer();
        while (r.find()) r.appendReplacement(c, r.group(1).toUpperCase(Locale.US));
        r.appendTail(c);
        return c.toString();
    }

    private static String f(String[] a, int i) { return i < a.length && a[i] != null ? a[i].trim() : ""; }

    private int buildFromZip(File zip, File out) throws Exception {
        try (ZipFile z = new ZipFile(zip)) {
            ZipEntry hd = find(z, "HD.DAT"), en = find(z, "EN.DAT");
            if (hd == null || en == null) throw new Exception("HD.dat / EN.dat not found in the FCC file");
            BitSet active = new BitSet();
            int n = 0;
            try (BufferedReader r = new BufferedReader(new InputStreamReader(z.getInputStream(hd), StandardCharsets.ISO_8859_1), 1 << 16)) {
                String l;
                while ((l = r.readLine()) != null) {
                    String[] a = l.split("\\|", -1);
                    if (a.length > 5 && "HD".equals(a[0]) && "A".equals(a[5])) { int u = usi(a[1]); if (u >= 0) active.set(u); }
                    if (++n % 200000 == 0) progress(String.format(Locale.US, "Reading licenses… %,d", n));
                }
            }
            // Two passes over EN.dat: the licensee record ("L") first, then any other record for a license that had none.
            BitSet written = new BitSet();
            int count = 0;
            try (BufferedWriter w = new BufferedWriter(new OutputStreamWriter(new GZIPOutputStream(new FileOutputStream(out), 1 << 16), StandardCharsets.UTF_8), 1 << 16)) {
                for (int pass = 0; pass < 2; pass++) {
                    n = 0;
                    try (BufferedReader r = new BufferedReader(new InputStreamReader(z.getInputStream(en), StandardCharsets.ISO_8859_1), 1 << 16)) {
                        String l;
                        while ((l = r.readLine()) != null) {
                            if (++n % 200000 == 0) progress(String.format(Locale.US, "Reading names… %,d", n));
                            String[] a = l.split("\\|", -1);
                            if (a.length < 19 || !"EN".equals(a[0])) continue;
                            int u = usi(a[1]);
                            if (u < 0 || !active.get(u) || written.get(u)) continue;
                            if (pass == 0 && !"L".equals(f(a, 5))) continue;
                            String call = f(a, 4).toUpperCase(Locale.US);
                            if (call.isEmpty()) continue;
                            StringBuilder person = new StringBuilder();
                            for (int i : new int[] { 8, 10, 11 }) { String p = f(a, i); if (!p.isEmpty()) { if (person.length() > 0) person.append(' '); person.append(p); } }
                            String name = title(person.length() > 0 ? person.toString() : f(a, 7)).replace('|', ' ');
                            String zip5 = f(a, 18);
                            if (zip5.length() > 5) zip5 = zip5.substring(0, 5);
                            w.write(call + "|" + name + "|" + title(f(a, 16)) + "|" + f(a, 17).toUpperCase(Locale.US) + "|" + zip5);
                            w.write('\n');
                            written.set(u);
                            count++;
                        }
                    }
                }
            }
            progress(String.format(Locale.US, "Saving %,d callsigns…", count));
            return count;
        }
    }
}
