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
public class RigSerialPlugin extends Plugin implements SerialInputOutputManager.Listener {
    private static final String ACTION_USB_PERMISSION = "com.ditdahdeck.app.USB_PERMISSION";
    private UsbSerialPort port;
    /** Second port used only for CW keying with DTR/RTS (e.g. the FT-710's Standard COM port). */
    private UsbSerialPort keyPort;
    private SerialInputOutputManager io;

    private BroadcastReceiver usbWatch;

    /** Report USB plug/unplug events so the CAT log shows whether the whole radio dropped off the USB bus. */
    @Override public void load() {
        usbWatch = new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent intent) {
                UsbDevice d = intent.getParcelableExtra(UsbManager.EXTRA_DEVICE);
                JSObject o = new JSObject();
                o.put("event", UsbManager.ACTION_USB_DEVICE_DETACHED.equals(intent.getAction()) ? "detached" : "attached");
                if (d != null) {
                    String n = d.getProductName();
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
                String name = dev.getProductName();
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
        try {
            closePort();
            int idx = call.getInt("port", 0);
            int baud = call.getInt("baudRate", 38400);
            int stop = call.getInt("stopBits", 1) == 2 ? UsbSerialPort.STOPBITS_2 : UsbSerialPort.STOPBITS_1;
            UsbDeviceConnection conn = usb().openDevice(drv.getDevice());
            if (conn == null) { call.reject("Could not open USB device"); return; }
            port = drv.getPorts().get(idx);
            port.open(conn);
            port.setParameters(baud, 8, stop, UsbSerialPort.PARITY_NONE);
            try { port.setDTR(false); port.setRTS(false); } catch (Exception ignored) {}
            io = new SerialInputOutputManager(port, this);
            io.start();
            call.resolve();
        } catch (Exception e) {
            closePort();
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
        if (io != null) { io.stop(); io = null; }
        if (port != null) { try { port.close(); } catch (Exception ignored) {} port = null; }
    }

    @Override public void onNewData(byte[] data) {
        JSObject o = new JSObject();
        o.put("data", Base64.encodeToString(data, Base64.NO_WRAP));
        notifyListeners("data", o);
    }

    @Override public void onRunError(Exception e) {
        closePort();
        JSObject o = new JSObject();
        o.put("reason", e == null ? "unknown" : e.getClass().getSimpleName() + ": " + e.getMessage());
        notifyListeners("closed", o);
    }

    @Override protected void handleOnDestroy() {
        closePort();
        if (usbWatch != null) { try { getContext().unregisterReceiver(usbWatch); } catch (Exception ignored) {} usbWatch = null; }
    }
}
