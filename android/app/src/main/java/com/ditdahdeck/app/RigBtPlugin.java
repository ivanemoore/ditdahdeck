package com.ditdahdeck.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.os.Build;
import android.util.Base64;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;

/** Radio CAT over a Bluetooth serial adapter (classic Bluetooth SPP, paired in Android's settings). */
@CapacitorPlugin(name = "RigBt", permissions = {
        @Permission(alias = "bt", strings = { "android.permission.BLUETOOTH_CONNECT" }),
})
public class RigBtPlugin extends Plugin {
    private static final UUID SPP = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private BluetoothSocket socket;
    private OutputStream out;
    private Thread reader;

    private boolean needPerm() { return Build.VERSION.SDK_INT >= 31 && getPermissionState("bt") != PermissionState.GRANTED; }

    private BluetoothAdapter adapter() {
        BluetoothManager bm = (BluetoothManager) getContext().getSystemService(Context.BLUETOOTH_SERVICE);
        return bm == null ? null : bm.getAdapter();
    }

    @PluginMethod
    public void list(PluginCall call) {
        if (needPerm()) { requestPermissionForAlias("bt", call, "listCb"); return; }
        doList(call);
    }
    @PermissionCallback
    private void listCb(PluginCall call) {
        if (needPerm()) { call.reject("Bluetooth permission is needed to see paired adapters"); return; }
        doList(call);
    }
    @SuppressLint("MissingPermission")
    private void doList(PluginCall call) {
        BluetoothAdapter a = adapter();
        if (a == null) { call.reject("This phone has no Bluetooth"); return; }
        if (!a.isEnabled()) { call.reject("Bluetooth is off. Turn it on in Android's settings."); return; }
        JSArray arr = new JSArray();
        for (BluetoothDevice d : a.getBondedDevices()) {
            JSObject o = new JSObject();
            o.put("name", d.getName() == null ? d.getAddress() : d.getName());
            o.put("address", d.getAddress());
            arr.put(o);
        }
        JSObject r = new JSObject();
        r.put("devices", arr);
        call.resolve(r);
    }

    @SuppressLint("MissingPermission")
    @PluginMethod
    public void open(final PluginCall call) {
        if (needPerm()) { call.reject("Bluetooth permission is needed"); return; }
        final String addr = call.getString("address", "");
        new Thread(() -> {
            try {
                close0();
                BluetoothAdapter a = adapter();
                if (a == null) throw new Exception("no Bluetooth");
                a.cancelDiscovery();
                BluetoothDevice d = a.getRemoteDevice(addr);
                BluetoothSocket s = d.createRfcommSocketToServiceRecord(SPP);
                try { s.connect(); }
                catch (Exception first) {
                    // Some adapters only answer on channel 1 without an SDP lookup.
                    s.close();
                    s = (BluetoothSocket) d.getClass().getMethod("createRfcommSocket", int.class).invoke(d, 1);
                    s.connect();
                }
                socket = s;
                out = s.getOutputStream();
                final InputStream in = s.getInputStream();
                reader = new Thread(() -> {
                    byte[] buf = new byte[1024];
                    String why = "closed";
                    try {
                        int n;
                        while ((n = in.read(buf)) > 0) {
                            JSObject o = new JSObject();
                            o.put("data", Base64.encodeToString(buf, 0, n, Base64.NO_WRAP));
                            notifyListeners("data", o);
                        }
                    } catch (Exception e) { why = e.getMessage(); }
                    JSObject o = new JSObject();
                    o.put("reason", why);
                    notifyListeners("closed", o);
                });
                reader.start();
                call.resolve();
            } catch (Exception e) {
                call.reject("Couldn't connect to the Bluetooth adapter: " + e.getMessage());
            }
        }).start();
    }

    @PluginMethod
    public void write(PluginCall call) {
        try {
            if (out == null) throw new Exception("not connected");
            out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            out.flush();
            call.resolve();
        } catch (Exception e) { call.reject("Bluetooth write failed: " + e.getMessage()); }
    }

    @PluginMethod
    public void close(PluginCall call) { close0(); call.resolve(); }

    private void close0() {
        try { if (socket != null) socket.close(); } catch (Exception ignored) { }
        socket = null; out = null;
    }

    @Override
    protected void handleOnDestroy() { close0(); }
}
