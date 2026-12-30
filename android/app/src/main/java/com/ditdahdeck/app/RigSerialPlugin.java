package com.ditdahdeck.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.util.Base64;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.hoho.android.usbserial.driver.UsbSerialDriver;
import com.hoho.android.usbserial.driver.UsbSerialPort;
import com.hoho.android.usbserial.driver.UsbSerialProber;
import com.hoho.android.usbserial.util.SerialInputOutputManager;

import java.util.List;

/** Native USB serial for radios (CP210x, FTDI, CH34x, Prolific, CDC-ACM) via usb-serial-for-android. */
@CapacitorPlugin(name = "RigSerial")
public class RigSerialPlugin extends Plugin {
    private static final String ACTION_USB_PERMISSION = "com.ditdahdeck.app.USB_PERMISSION";
    private volatile UsbSerialPort port;
    /** Second port used only for CW keying with DTR/RTS (e.g. the FT-710's Standard COM port). */
    private UsbSerialPort keyPort;
    private volatile SerialInputOutputManager io;

    private BroadcastReceiver usbWatch;

    /** Report USB plug/unplug events so the CAT log shows whether the whole radio dropped off the USB bus. */
    @Override public void load() {
        usbWatch = new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent intent) {
                UsbDevice d = intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                JSObject o = new JSObject();
                o.put("event", UsbManager.ACTION_USB_DEVICE_DETACHED.equals(intent.getAction()) ? "detached" : "attached");
                if (d != null) {
                    String n = RigAudioPlugin.clean(d.getProductName()); if (n.isEmpty()) n = null;
                    o.put("name", (n != null ? n : d.getDeviceName()) + String.format(" [%04x:%04x]", d.getVendorId(), d.getProductId()));
                }
                notifyListeners("usb", o);
            }
        };
        IntentFilter f = new IntentFilter();
        f.addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED);
        f.addAction(UsbManager.ACTION_USB_DEVICE_DETACHED);
        ContextCompat.registerReceiver(getContext(), usbWatch, f, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    private UsbManager usb() { return (UsbManager) getContext().getSystemService(Context.USB_SERVICE); }

    @PluginMethod
    public void list(PluginCall call) {
        List<UsbSerialDriver> drivers = UsbSerialProber.getDefaultProber().findAllDrivers(usb());
        JSArray out = new JSArray();
        for (UsbSerialDriver d : drivers) {
            UsbDevice dev = d.getDevice();
            for (int i = 0; i < d.getPorts().size(); i++) {
                JSObject o = new JSObject();
                o.put("deviceId", dev.getDeviceId());
                o.put("port", i);
                o.put("vendorId", dev.getVendorId());
                o.put("productId", dev.getProductId());
                String name = RigAudioPlugin.clean(dev.getProductName()); if (name.isEmpty()) name = null;
                o.put("name", name != null ? name : dev.getDeviceName());
                o.put("driver", d.getClass().getSimpleName().replace("SerialDriver", ""));
                out.put(o);
            }
        }
        JSObject ret = new JSObject();
        ret.put("devices", out);
        call.resolve(ret);
    }

    @PluginMethod
    public void open(final PluginCall call) {
        final int deviceId = call.getInt("deviceId", -1);
        UsbSerialDriver driver = null;
        for (UsbSerialDriver d : UsbSerialProber.getDefaultProber().findAllDrivers(usb())) {
            if (d.getDevice().getDeviceId() == deviceId) driver = d;
        }
        if (driver == null) { call.reject("USB device not found"); return; }
        final UsbSerialDriver drv = driver;
        if (usb().hasPermission(drv.getDevice())) { doOpen(call, drv); return; }

        // Ask the user for USB permission, then continue.
        final BroadcastReceiver receiver = new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent intent) {
                try { getContext().unregisterReceiver(this); } catch (Exception ignored) {}
                if (usb().hasPermission(drv.getDevice())) doOpen(call, drv);
                else call.reject("USB permission denied");
            }
        };
        ContextCompat.registerReceiver(getContext(), receiver, new IntentFilter(ACTION_USB_PERMISSION),
                ContextCompat.RECEIVER_NOT_EXPORTED);
        Intent intent = new Intent(ACTION_USB_PERMISSION).setPackage(getContext().getPackageName());
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0;
        usb().requestPermission(drv.getDevice(), PendingIntent.getBroadcast(getContext(), 0, intent, flags));
    }

    private void doOpen(PluginCall call, UsbSerialDriver drv) {
        // Work on a local port until it's fully set up: a late error from the previous port's reader can't null it.
        UsbSerialPort p = null;
        try {
            closePort();
            int idx = call.getInt("port", 0);
            int baud = call.getInt("baudRate", 38400);
            int stop = call.getInt("stopBits", 1) == 2 ? UsbSerialPort.STOPBITS_2 : UsbSerialPort.STOPBITS_1;
            UsbDeviceConnection conn = usb().openDevice(drv.getDevice());
            if (conn == null) { call.reject("Could not open USB device"); return; }
            p = drv.getPorts().get(idx);
            p.open(conn);
            p.setParameters(baud, 8, stop, UsbSerialPort.PARITY_NONE);
            try { p.setDTR(false); p.setRTS(false); } catch (Exception ignored) {}
            PortListener l = new PortListener();
            SerialInputOutputManager m = new SerialInputOutputManager(p, l);
            l.owner = m;
            synchronized (this) { port = p; io = m; }
            m.start();
            call.resolve();
        } catch (Exception e) {
            if (p != null) { try { p.close(); } catch (Exception ignored) {} }
            synchronized (this) { if (port == p) { port = null; io = null; } }
            call.reject("Open failed: " + e.getMessage());
        }
    }

    @PluginMethod
    public void write(PluginCall call) {
        if (port == null) { call.reject("Port not open"); return; }
        try {
            byte[] data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
            port.write(data, 1000);
            call.resolve();
        } catch (Exception e) { call.reject("Write failed: " + e.getMessage()); }
    }

    @PluginMethod
    public void setSignals(PluginCall call) {
        if (port == null) { call.reject("Port not open"); return; }
        try {
            if (call.getData().has("dtr")) port.setDTR(call.getBoolean("dtr", false));
            if (call.getData().has("rts")) port.setRTS(call.getBoolean("rts", false));
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void close(PluginCall call) { closePort(); call.resolve(); }

    @PluginMethod
    public void openKey(PluginCall call) {
        final int deviceId = call.getInt("deviceId", -1);
        UsbSerialDriver drv = null;
        for (UsbSerialDriver d : UsbSerialProber.getDefaultProber().findAllDrivers(usb())) {
            if (d.getDevice().getDeviceId() == deviceId) drv = d;
        }
        if (drv == null) { call.reject("Keying port's USB device not found"); return; }
        if (!usb().hasPermission(drv.getDevice())) { call.reject("No USB permission for the keying port; connect the radio first"); return; }
        try {
            closeKeyPort();
            UsbDeviceConnection conn = usb().openDevice(drv.getDevice());
            if (conn == null) { call.reject("Could not open the keying port"); return; }
            keyPort = drv.getPorts().get(call.getInt("port", 1));
            keyPort.open(conn);
            keyPort.setParameters(9600, 8, UsbSerialPort.STOPBITS_1, UsbSerialPort.PARITY_NONE);
            try { keyPort.setDTR(false); keyPort.setRTS(false); } catch (Exception ignored) {}
            call.resolve();
        } catch (Exception e) { closeKeyPort(); call.reject("Keying port open failed: " + e.getMessage()); }
    }

    @PluginMethod
    public void setKey(PluginCall call) {
        if (keyPort == null) { call.reject("Keying port not open"); return; }
        try {
            if (call.getData().has("dtr")) keyPort.setDTR(call.getBoolean("dtr", false));
            if (call.getData().has("rts")) keyPort.setRTS(call.getBoolean("rts", false));
            call.resolve();
        } catch (Exception e) { call.reject(e.getMessage()); }
    }

    @PluginMethod
    public void closeKey(PluginCall call) { closeKeyPort(); call.resolve(); }

    private void closeKeyPort() {
        if (keyPort != null) { try { keyPort.setDTR(false); keyPort.setRTS(false); } catch (Exception ignored) {} try { keyPort.close(); } catch (Exception ignored) {} keyPort = null; }
    }

    private void closePort() {
        SerialInputOutputManager m; UsbSerialPort p;
        synchronized (this) { m = io; p = port; io = null; port = null; }
        if (m != null) { try { m.stop(); } catch (Exception ignored) {} }
        if (p != null) { try { p.close(); } catch (Exception ignored) {} }
    }

    /** One per opened port: events from a reader that has since been replaced or closed are ignored. */
    private class PortListener implements SerialInputOutputManager.Listener {
        volatile SerialInputOutputManager owner;
        @Override public void onNewData(byte[] data) {
            if (owner != io) return;
            JSObject o = new JSObject();
            o.put("data", Base64.encodeToString(data, Base64.NO_WRAP));
            notifyListeners("data", o);
        }
        @Override public void onRunError(Exception e) {
            synchronized (RigSerialPlugin.this) { if (owner != io) return; }
            closePort();
            JSObject o = new JSObject();
            o.put("reason", e == null ? "unknown" : e.getClass().getSimpleName() + ": " + e.getMessage());
            notifyListeners("closed", o);
        }
    }

    // ---- Transmit watchdog (like the desktop app's): the page sends a heartbeat every second while transmitting, with
    // the radio's "receive" command. If the heartbeats stop for 10 s (the page hung), this side un-keys the radio itself:
    // the receive command on the CAT port, and the PTT line (RTS or DTR) dropped.
    private volatile boolean txOn = false;
    private volatile long txBeatAt = 0;
    private volatile byte[] unkeyCmd = null;
    /** Which CAT-port line keys PTT ("rts", "dtr" or null); a separate key/PTT port gets both lines dropped. */
    private volatile String pttLine = null;
    private static volatile long firedSilentMs = 0;
    private android.os.HandlerThread wdThread;
    private android.os.Handler wd;
    private final Runnable wdCheck = new Runnable() {
        @Override public void run() {
            try {
                long quiet = android.os.SystemClock.elapsedRealtime() - txBeatAt;
                if (txOn && quiet > 10_000) unkeyNow(quiet);
            } catch (Exception ignored) {
            } finally { android.os.Handler h = wd; if (h != null) h.postDelayed(this, 1000); }
        }
    };

    @PluginMethod
    public void txBeat(PluginCall call) {
        txOn = Boolean.TRUE.equals(call.getBoolean("on", false));
        String u = call.getString("unkey");
        if (u != null) unkeyCmd = u.isEmpty() ? null : Base64.decode(u, Base64.NO_WRAP);
        if (call.getData().has("line")) pttLine = call.getString("line");
        txBeatAt = android.os.SystemClock.elapsedRealtime();
        synchronized (this) {
            if (wd == null) { wdThread = new android.os.HandlerThread("tx-watchdog"); wdThread.start(); wd = new android.os.Handler(wdThread.getLooper()); wd.postDelayed(wdCheck, 1000); }
        }
        call.resolve();
    }

    /** Did the watchdog un-key the radio since the page last asked? (The page says so and reconnects.) */
    @PluginMethod
    public void txResetTaken(PluginCall call) {
        JSObject o = new JSObject();
        long ms = firedSilentMs; firedSilentMs = 0;
        if (ms > 0) o.put("silentMs", ms);
        call.resolve(o);
    }

    private void unkeyNow(long silentMs) {
        txOn = false;
        firedSilentMs = Math.max(1, silentMs);
        android.util.Log.w("DitDahDeck", "Transmit watchdog: no heartbeat for " + silentMs + " ms, un-keying the radio");
        UsbSerialPort p = port;
        if (p != null) {
            byte[] cmd = unkeyCmd;
            if (cmd != null) { try { p.write(cmd, 500); } catch (Exception ignored) {} }
            try { if ("rts".equals(pttLine)) p.setRTS(false); else if ("dtr".equals(pttLine)) p.setDTR(false); } catch (Exception ignored) {}
        }
        UsbSerialPort k = keyPort;
        if (k != null) { try { k.setDTR(false); k.setRTS(false); } catch (Exception ignored) {} }
    }

    @Override protected void handleOnDestroy() {
        // The app is going away while transmitting: un-key first.
        if (txOn) unkeyNow(android.os.SystemClock.elapsedRealtime() - txBeatAt);
        synchronized (this) { if (wdThread != null) { wdThread.quitSafely(); wdThread = null; wd = null; } }
        closePort();
        if (usbWatch != null) { try { getContext().unregisterReceiver(usbWatch); } catch (Exception ignored) {} usbWatch = null; }
    }
}
