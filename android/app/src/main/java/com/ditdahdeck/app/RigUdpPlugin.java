package com.ditdahdeck.app;

import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetSocketAddress;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.net.InetAddress;
import java.net.MulticastSocket;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Sends WSJT-X style UDP packets (unicast or multicast) to loggers such as PoLo. */
@CapacitorPlugin(name = "RigUdp")
public class RigUdpPlugin extends Plugin {
    private final ExecutorService exec = Executors.newSingleThreadExecutor();
    private MulticastSocket socket;

    private synchronized MulticastSocket sock() throws Exception {
        if (socket == null || socket.isClosed()) {
            socket = new MulticastSocket();
            socket.setTimeToLive(1);           // stay on the local network
            socket.setLoopbackMode(false);     // false = loopback ENABLED, so apps on this device hear it
            socket.setBroadcast(true);
        }
        return socket;
    }

    @PluginMethod
    public void send(final PluginCall call) {
        final String host = call.getString("host", "127.0.0.1");
        final int port = call.getInt("port", 2237);
        final byte[] data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        exec.execute(() -> {
            try {
                InetAddress addr = InetAddress.getByName(host);
                sock().send(new DatagramPacket(data, data.length, addr, port));
                call.resolve();
            } catch (Exception e) {
                call.reject("UDP send failed: " + e.getMessage());
            }
        });
    }

    /** Short telnet session with a DX cluster: log in with the callsign, send the lines, return what came back. */
    @PluginMethod
    public void telnet(final PluginCall call) {
        final String host = call.getString("host", "");
        final int port = call.getInt("port", 23);
        final String login = call.getString("login", "");
        final JSArray lines = call.getArray("lines");
        new Thread(() -> {
            StringBuilder out = new StringBuilder();
            try (java.net.Socket so = new java.net.Socket()) {
                so.connect(new InetSocketAddress(host, port), 8000);
                so.setSoTimeout(500);
                java.io.InputStream in = so.getInputStream();
                java.io.OutputStream os = so.getOutputStream();
                readFor(in, out, 2500, "login:", "call:", "callsign");
                os.write((login + "\r\n").getBytes("UTF-8")); os.flush();
                readFor(in, out, 3000, ">", "dxspider", "arc", "cc-cluster");
                for (int i = 0; i < lines.length(); i++) {
                    os.write((lines.getString(i) + "\r\n").getBytes("UTF-8")); os.flush();
                    readFor(in, out, 2500);
                }
                os.write("bye\r\n".getBytes("UTF-8")); os.flush();
                JSObject r = new JSObject(); r.put("text", out.toString()); call.resolve(r);
            } catch (Exception e) { call.reject("Cluster connection failed: " + e.getMessage()); }
        }).start();
    }

    // ---- TCP connections (rigctld, FLRig and fldigi XML-RPC): "tcpData" / "tcpClosed" events ----
    private final Map<Integer, java.net.Socket> tcp = new java.util.concurrent.ConcurrentHashMap<>();
    private int tcpNext = 1;

    @PluginMethod
    public void tcpOpen(final PluginCall call) {
        final String host = call.getString("host", "");
        final int port = call.getInt("port", 0);
        new Thread(() -> {
            final java.net.Socket so = new java.net.Socket();
            try {
                so.connect(new InetSocketAddress(host, port), 8000);
                so.setTcpNoDelay(true);
            } catch (Exception e) { call.reject("Couldn't connect to " + host + ":" + port + ": " + e.getMessage()); return; }
            final int id;
            synchronized (this) { id = tcpNext++; }
            tcp.put(id, so);
            new Thread(() -> {
                byte[] buf = new byte[4096];
                try {
                    java.io.InputStream in = so.getInputStream();
                    int n;
                    while ((n = in.read(buf)) >= 0) {
                        JSObject o = new JSObject();
                        o.put("id", id);
                        o.put("data", android.util.Base64.encodeToString(buf, 0, n, android.util.Base64.NO_WRAP));
                        notifyListeners("tcpData", o);
                    }
                } catch (Exception ignored) { }
                tcp.remove(id);
                try { so.close(); } catch (Exception ignored) { }
                JSObject o = new JSObject(); o.put("id", id); notifyListeners("tcpClosed", o);
            }, "RigTcpRead").start();
            JSObject r = new JSObject(); r.put("id", id); call.resolve(r);
        }).start();
    }

    @PluginMethod
    public void tcpWrite(final PluginCall call) {
        final java.net.Socket so = tcp.get(call.getInt("id", -1));
        if (so == null) { call.reject("Not connected"); return; }
        final byte[] data = android.util.Base64.decode(call.getString("data", ""), android.util.Base64.DEFAULT);
        new Thread(() -> {
            try { so.getOutputStream().write(data); so.getOutputStream().flush(); call.resolve(); }
            catch (Exception e) { call.reject("Write failed: " + e.getMessage()); }
        }).start();
    }

    @PluginMethod
    public void tcpClose(PluginCall call) {
        java.net.Socket so = tcp.remove(call.getInt("id", -1));
        if (so != null) { try { so.close(); } catch (Exception ignored) { } }
        call.resolve();
    }

    private static void readFor(java.io.InputStream in, StringBuilder out, long ms, String... until) {
        long end = System.currentTimeMillis() + ms;
        byte[] buf = new byte[2048];
        int start = out.length();
        while (System.currentTimeMillis() < end) {
            try {
                int n = in.read(buf);
                if (n < 0) return;
                out.append(new String(buf, 0, n, java.nio.charset.StandardCharsets.ISO_8859_1));
                String got = out.substring(start).toLowerCase();
                for (String u : until) if (got.contains(u.toLowerCase())) return;
            } catch (java.net.SocketTimeoutException t) { /* keep waiting */ } catch (Exception e) { return; }
        }
    }

    private final Map<Integer, DatagramSocket> listeners = new HashMap<>();

    /** Listen on local UDP ports (companion apps such as WSJT-X or JS8Call); emits "packet" events. */
    @PluginMethod
    public void listen(final PluginCall call) {
        JSArray arr = call.getArray("ports", new JSArray());
        Set<Integer> want = new HashSet<>();
        try { for (int i = 0; i < arr.length(); i++) { int p = arr.getInt(i); if (p > 1023 && p < 65536) want.add(p); } } catch (Exception ignored) { }
        JSArray errors = new JSArray();
        synchronized (listeners) {
            for (Integer p : new HashSet<>(listeners.keySet())) if (!want.contains(p)) { listeners.remove(p).close(); }
            for (final Integer p : want) {
                if (listeners.containsKey(p)) continue;
                try {
                    final DatagramSocket s = new DatagramSocket(null);
                    s.setReuseAddress(true);
                    s.bind(new InetSocketAddress(p));
                    listeners.put(p, s);
                    new Thread(() -> {
                        byte[] buf = new byte[65535];
                        while (!s.isClosed()) {
                            try {
                                DatagramPacket pk = new DatagramPacket(buf, buf.length);
                                s.receive(pk);
                                JSObject ev = new JSObject();
                                ev.put("port", p);
                                ev.put("data", Base64.encodeToString(pk.getData(), pk.getOffset(), pk.getLength(), Base64.NO_WRAP));
                                ev.put("from", pk.getAddress().getHostAddress());
                                notifyListeners("packet", ev);
                            } catch (Exception e) { if (s.isClosed()) break; }
                        }
                    }, "udp-listen-" + p).start();
                } catch (Exception e) { errors.put(p + ": " + e.getMessage()); }
            }
            JSArray on = new JSArray();
            for (Integer p : listeners.keySet()) on.put(p);
            JSObject res = new JSObject();
            res.put("listening", on);
            res.put("errors", errors);
            call.resolve(res);
        }
    }

    @Override protected void handleOnDestroy() {
        synchronized (listeners) { for (DatagramSocket s : listeners.values()) s.close(); listeners.clear(); }
        if (socket != null) socket.close();
        exec.shutdown();
    }
}
