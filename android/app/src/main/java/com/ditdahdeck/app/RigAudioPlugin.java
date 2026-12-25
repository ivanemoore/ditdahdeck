package com.ditdahdeck.app;

import android.Manifest;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.hardware.usb.UsbConstants;
import android.hardware.usb.UsbDevice;
import android.hardware.usb.UsbDeviceConnection;
import android.hardware.usb.UsbInterface;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioDeviceInfo;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.util.Base64;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import com.getcapacitor.JSArray;

/**
 * The radio's USB sound card, through Android's own audio system (AudioRecord / AudioTrack) instead of the WebView.
 * Listening through the WebView also kept a sound output running to the same USB sound card, and the FT-710 dropped
 * off the phone's USB every ~20 s with that. Here audio goes to the radio only while transmitting, as other FT8 apps do.
 */
@CapacitorPlugin(name = "RigAudio")
public class RigAudioPlugin extends Plugin {
    private AudioRecord rec;
    private Thread recThread;
    private volatile boolean recording;
    /** Each start gets a new id; a stop for an older one (a reopen closing the previous recording late) is ignored. */
    private int recId = 0;
    private AudioTrack track;
    private Thread playThread;
    private volatile boolean playing;
    /** Media volume before a transmission raised it (-1: not changed). */
    private int savedVolume = -1;

    /** Android scales audio to a USB sound card by the media volume: full volume while transmitting, then back. */
    private String raiseVolume() {
        AudioManager a = am();
        try {
            int max = a.getStreamMaxVolume(AudioManager.STREAM_MUSIC), cur = a.getStreamVolume(AudioManager.STREAM_MUSIC);
            if (a.isVolumeFixed()) return "fixed";
            if (cur < max) { if (savedVolume < 0) savedVolume = cur; a.setStreamVolume(AudioManager.STREAM_MUSIC, max, 0); }
            int now = a.getStreamVolume(AudioManager.STREAM_MUSIC);
            return (cur < max ? cur + "/" + max + " → " : "") + now + "/" + max;
        } catch (Exception e) { return "couldn't change it (" + e.getClass().getSimpleName() + ")"; }
    }
    private void restoreVolume() {
        if (savedVolume < 0) return;
        try { am().setStreamVolume(AudioManager.STREAM_MUSIC, savedVolume, 0); } catch (Exception ignored) {}
        savedVolume = -1;
    }

    private AudioManager am() { return (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE); }

    /** Product names can come padded with spaces or NULs ("USB Audio Device\0\0…"). */
    static String clean(CharSequence s) {
        if (s == null) return "";
        return s.toString().replaceAll("[\\u0000-\\u001f\\ufffd]", " ").trim().replaceAll("\\s{2,}", " ");
    }

    private static boolean isUsb(AudioDeviceInfo d) {
        int t = d.getType();
        return t == AudioDeviceInfo.TYPE_USB_DEVICE || t == AudioDeviceInfo.TYPE_USB_HEADSET;
    }

    /** The chosen USB sound card (by its address, then its name), or the first one. */
    private String preferAddress = "", preferName = "";
    private AudioDeviceInfo usbDevice(int which) {
        AudioDeviceInfo first = null, byName = null;
        for (AudioDeviceInfo d : am().getDevices(which)) {
            if (!isUsb(d)) continue;
            if (first == null) first = d;
            if (!preferAddress.isEmpty() && preferAddress.equals(d.getAddress())) return d;
            if (byName == null && !preferName.isEmpty() && preferName.equals(clean(d.getProductName()))) byName = d;
        }
        return byName != null ? byName : first;
    }

    /** Pick which USB sound card to use when there are several ({ address, name }; empty = the first one). */
    @PluginMethod
    public void choose(PluginCall call) {
        preferAddress = call.getString("address", "");
        preferName = call.getString("name", "");
        call.resolve();
    }

    /** The USB sound cards Android sees. */
    @PluginMethod
    public void list(PluginCall call) {
        JSArray arr = new JSArray();
        java.util.Set<String> seen = new java.util.HashSet<>();
        for (int which : new int[] { AudioManager.GET_DEVICES_INPUTS, AudioManager.GET_DEVICES_OUTPUTS }) {
            for (AudioDeviceInfo d : am().getDevices(which)) {
                if (!isUsb(d) || !seen.add(d.getAddress())) continue;
                JSObject o = new JSObject();
                o.put("address", d.getAddress());
                o.put("name", clean(d.getProductName()));
                arr.put(o);
            }
        }
        JSObject r = new JSObject();
        r.put("cards", arr);
        call.resolve(r);
    }

    /** Is there a USB sound card (input and output)? */
    @PluginMethod
    public void info(PluginCall call) {
        AudioDeviceInfo in = usbDevice(AudioManager.GET_DEVICES_INPUTS), out = usbDevice(AudioManager.GET_DEVICES_OUTPUTS);
        JSObject r = new JSObject();
        r.put("usbIn", in != null);
        r.put("usbOut", out != null);
        r.put("name", in != null ? clean(in.getProductName()) : out != null ? clean(out.getProductName()) : "");
        r.put("permission", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED);
        call.resolve(r);
    }

    /** Listen to the USB sound card: 16-bit mono chunks as "audio" events ({ data: base64 little-endian PCM }). */
    @PluginMethod
    public void start(PluginCall call) {
        stopRec();
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) { call.reject("no-permission"); return; }
        final AudioDeviceInfo usb = usbDevice(AudioManager.GET_DEVICES_INPUTS);
        if (usb == null) { call.reject("no-usb"); return; }
        int rate = call.getInt("rate", 48000);
        if (AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT) <= 0) rate = 48000;
        int min = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        int bufBytes = Math.max(min * 4, rate / 2 * 2); // ~0.5 s
        boolean unprocessed = "true".equals(am().getProperty(AudioManager.PROPERTY_SUPPORT_AUDIO_SOURCE_UNPROCESSED));
        int[] sources = unprocessed
            ? new int[] { MediaRecorder.AudioSource.UNPROCESSED, MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC }
            : new int[] { MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.MIC };
        AudioRecord r = null;
        for (int src : sources) {
            try {
                r = new AudioRecord(src, rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, bufBytes);
                if (r.getState() == AudioRecord.STATE_INITIALIZED) break;
                r.release(); r = null;
            } catch (Exception e) { if (r != null) r.release(); r = null; }
        }
        if (r == null) { call.reject("Could not open the USB sound card"); return; }
        r.setPreferredDevice(usb);
        try { r.startRecording(); } catch (Exception e) { r.release(); call.reject("Could not start recording: " + e.getMessage()); return; }
        rec = r;
        recording = true;
        final AudioRecord fr = r;
        final int chunk = Math.max(256, rate / 20); // 50 ms
        recThread = new Thread(() -> {
            short[] s = new short[chunk];
            ByteBuffer bb = ByteBuffer.allocate(chunk * 2).order(ByteOrder.LITTLE_ENDIAN);
            int checks = 0;
            String ended = null;
            while (recording) {
                int n = fr.read(s, 0, s.length);
                if (n < 0) { ended = "read error " + n; break; }
                if (n == 0) continue;
                // The radio went away: Android quietly switches to the phone's microphone. Stop instead.
                if (++checks % 10 == 0) {
                    AudioDeviceInfo d = fr.getRoutedDevice();
                    if (d != null && !isUsb(d)) { ended = "the USB sound card went away"; break; }
                }
                bb.clear();
                bb.asShortBuffer().put(s, 0, n);
                JSObject o = new JSObject();
                o.put("data", Base64.encodeToString(bb.array(), 0, n * 2, Base64.NO_WRAP));
                notifyListeners("audio", o);
            }
            if (ended != null && recording) {
                JSObject o = new JSObject();
                o.put("reason", ended);
                notifyListeners("audioEnded", o);
            }
        }, "RigAudioRec");
        recThread.start();
        JSObject ret = new JSObject();
        ret.put("id", ++recId);
        ret.put("rate", r.getSampleRate());
        AudioDeviceInfo routed = r.getRoutedDevice();
        ret.put("device", routed != null ? clean(routed.getProductName()) : clean(usb.getProductName()));
        ret.put("source", r.getAudioSource() == MediaRecorder.AudioSource.UNPROCESSED ? "unprocessed" : r.getAudioSource() == MediaRecorder.AudioSource.VOICE_RECOGNITION ? "voice-recognition" : "mic");
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Integer id = call.getInt("id");
        if (id == null || id == recId) stopRec();
        call.resolve();
    }

    private void stopRec() {
        recording = false;
        Thread t = recThread; recThread = null;
        AudioRecord r = rec; rec = null;
        if (r != null) { try { r.stop(); } catch (Exception ignored) {} }
        if (t != null) { try { t.join(500); } catch (InterruptedException ignored) {} }
        if (r != null) r.release();
    }

    /** Play 16-bit mono PCM ({ data: base64 little-endian, rate }) on the USB sound card; "playDone" when it has played. */
    @PluginMethod
    public void play(PluginCall call) {
        stopTrack();
        final AudioDeviceInfo usb = usbDevice(AudioManager.GET_DEVICES_OUTPUTS);
        if (usb == null) { call.reject("no-usb"); return; }
        final byte[] data = Base64.decode(call.getString("data", ""), Base64.DEFAULT);
        final int rate = call.getInt("rate", 48000);
        int min = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
        if (min <= 0) { call.reject("This sample rate can't be played: " + rate); return; }
        final AudioTrack t;
        try {
            t = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build())
                .setAudioFormat(new AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_16BIT).setSampleRate(rate).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setTransferMode(AudioTrack.MODE_STREAM)
                .setBufferSizeInBytes(Math.max(min * 4, rate / 5 * 2))
                .build();
        } catch (Exception e) { call.reject("Could not open audio to the radio: " + e.getMessage()); return; }
        t.setPreferredDevice(usb);
        final String volume = raiseVolume();
        track = t;
        playing = true;
        final int frames = data.length / 2;
        playThread = new Thread(() -> {
            boolean done = false;
            try {
                t.play();
                int off = 0;
                while (playing && off < data.length) {
                    int n = t.write(data, off, Math.min(8192, data.length - off));
                    if (n < 0) break;
                    off += n;
                }
                // Wait until it has actually played out.
                while (playing && t.getPlaybackHeadPosition() < frames) Thread.sleep(20);
                done = playing;
            } catch (Exception ignored) {}
            try { t.stop(); } catch (Exception ignored) {}
            t.release();
            if (track == t) { track = null; playing = false; restoreVolume(); }
            JSObject o = new JSObject();
            o.put("completed", done);
            notifyListeners("playDone", o);
        }, "RigAudioPlay");
        playThread.start();
        JSObject ret = new JSObject();
        ret.put("device", clean(usb.getProductName()));
        ret.put("volume", volume);
        AudioDeviceInfo routed = t.getRoutedDevice();
        ret.put("routed", routed != null ? clean(routed.getProductName()) + (isUsb(routed) ? " (USB)" : " (not USB)") : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void stopPlay(PluginCall call) { stopTrack(); call.resolve(); }

    private void stopTrack() {
        playing = false;
        restoreVolume();
        AudioTrack t = track; track = null;
        if (t != null) { try { t.pause(); t.flush(); } catch (Exception ignored) {} }
        Thread th = playThread; playThread = null;
        if (th != null) { try { th.join(500); } catch (InterruptedException ignored) {} }
    }


    // ---------------------------------------------------------------------------------------------------------------
    // The USB sound chip's own playback volume and mute (USB Audio Class 1 feature units). A Mac or PC sets these when
    // the sound card connects; Android doesn't, and some C-Media chips (the FT-710's, 0d8c:0013) start muted or at a
    // level so low the radio puts out nothing. Reading or setting them takes the chip's control interface from
    // Android for a moment; Android reconnects its audio driver straight after, and the radio's audio comes back.
    // ---------------------------------------------------------------------------------------------------------------
    private static final String ACTION_PERM = "com.ditdahdeck.app.USB_AUDIO_PERMISSION";

    private UsbManager usb() { return (UsbManager) getContext().getSystemService(Context.USB_SERVICE); }

    private static boolean hasAudioControl(UsbDevice d) {
        for (int i = 0; i < d.getInterfaceCount(); i++) {
            UsbInterface f = d.getInterface(i);
            if (f.getInterfaceClass() == UsbConstants.USB_CLASS_AUDIO && f.getInterfaceSubclass() == 1) return true;
        }
        return false;
    }

    private UsbDevice audioUsbDevice() {
        UsbDevice best = null;
        for (UsbDevice d : usb().getDeviceList().values()) {
            if (!hasAudioControl(d)) continue;
            if (d.getVendorId() == 0x0d8c) return d; // C-Media: the FT-710's sound chip
            if (best == null) best = d;
        }
        return best;
    }

    /** { set: false } reads; { set: true, level: 0..1 } unmutes and sets the playback volume (1 = the chip's maximum). */
    @PluginMethod
    public void usbMixer(final PluginCall call) {
        final UsbDevice dev = audioUsbDevice();
        if (dev == null) { call.reject("No USB sound card found"); return; }
        if (usb().hasPermission(dev)) { new Thread(() -> doMixer(call, dev)).start(); return; }
        final BroadcastReceiver rcv = new BroadcastReceiver() {
            @Override public void onReceive(Context ctx, Intent intent) {
                try { getContext().unregisterReceiver(this); } catch (Exception ignored) {}
                if (usb().hasPermission(dev)) new Thread(() -> doMixer(call, dev)).start();
                else call.reject("USB permission for the sound card was declined");
            }
        };
        ContextCompat.registerReceiver(getContext(), rcv, new IntentFilter(ACTION_PERM), ContextCompat.RECEIVER_NOT_EXPORTED);
        Intent intent = new Intent(ACTION_PERM).setPackage(getContext().getPackageName());
        int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.S ? PendingIntent.FLAG_MUTABLE : 0;
        usb().requestPermission(dev, PendingIntent.getBroadcast(getContext(), 1, intent, flags));
    }

    private static class Unit { int id; int kind; int type; int source; int ctlSize; byte[] raw; }

    private void doMixer(PluginCall call, UsbDevice dev) {
        boolean set = call.getBoolean("set", false);
        double level = Math.max(0, Math.min(1, call.getDouble("level", 1.0)));
        UsbDeviceConnection c = usb().openDevice(dev);
        if (c == null) { call.reject("Could not open the USB sound card"); return; }
        List<String> lines = new ArrayList<>();
        UsbInterface ac = null;
        try {
            for (int i = 0; i < dev.getInterfaceCount(); i++) {
                UsbInterface f = dev.getInterface(i);
                if (f.getInterfaceClass() == UsbConstants.USB_CLASS_AUDIO && f.getInterfaceSubclass() == 1) { ac = f; break; }
            }
            if (ac == null) { call.reject("No audio control interface"); return; }
            final int ifn = ac.getId();
            // Parse the class-specific audio control descriptors (UAC1).
            byte[] d = c.getRawDescriptors();
            Map<Integer, Unit> units = new HashMap<>();
            int curIf = -1, curClass = -1, curSub = -1;
            for (int p = 0; d != null && p + 2 <= d.length; ) {
                int len = d[p] & 0xff, type = d[p + 1] & 0xff;
                if (len < 2 || p + len > d.length) break;
                if (type == 4 && len >= 9) { curIf = d[p + 2] & 0xff; curClass = d[p + 5] & 0xff; curSub = d[p + 6] & 0xff; }
                else if (type == 0x24 && curIf == ifn && curClass == 1 && curSub == 1 && len >= 4) {
                    int sub = d[p + 2] & 0xff;
                    Unit u = new Unit(); u.kind = sub; u.raw = new byte[len]; System.arraycopy(d, p, u.raw, 0, len);
                    if (sub == 0x02 && len >= 6) { u.id = d[p + 3] & 0xff; u.type = (d[p + 4] & 0xff) | ((d[p + 5] & 0xff) << 8); units.put(u.id, u); }
                    else if (sub == 0x03 && len >= 8) { u.id = d[p + 3] & 0xff; u.type = (d[p + 4] & 0xff) | ((d[p + 5] & 0xff) << 8); u.source = d[p + 7] & 0xff; units.put(u.id, u); }
                    else if (sub == 0x06 && len >= 7) { u.id = d[p + 3] & 0xff; u.source = d[p + 4] & 0xff; u.ctlSize = d[p + 5] & 0xff; units.put(u.id, u); }
                    else if ((sub == 0x04 || sub == 0x05) && len >= 6) { u.id = d[p + 3] & 0xff; u.source = d[p + 5] & 0xff; units.put(u.id, u); }
                }
                p += len;
            }
            if (!c.claimInterface(ac, true)) { call.reject("Android wouldn't let the app reach the sound card's controls"); return; }
            // Playback path: output terminals that aren't USB streaming (speaker/line out), back to the USB stream.
            for (Unit ot : units.values()) {
                if (ot.kind != 0x03) continue;
                boolean playback = ot.type != 0x0101;
                String path = playback ? "Playback (to the radio)" : "Capture (from the radio)";
                Unit u = units.get(ot.source);
                for (int hops = 0; u != null && hops < 8; hops++) {
                    if (u.kind == 0x06) lines.addAll(featureUnit(c, ifn, u, path, playback && set, level));
                    if (u.kind == 0x02) break;
                    u = units.get(u.source);
                }
            }
            if (lines.isEmpty()) lines.add("No volume or mute controls found on this sound card");
        } catch (Exception e) {
            lines.add("Error: " + e.getMessage());
        } finally {
            if (ac != null) { try { c.releaseInterface(ac); } catch (Exception ignored) {} }
            c.close();
        }
        JSObject r = new JSObject();
        r.put("device", String.format("%s [%04x:%04x]", clean(dev.getProductName()), dev.getVendorId(), dev.getProductId()));
        r.put("lines", new JSArray(lines));
        call.resolve(r);
    }

    private static final int GET_CUR = 0x81, GET_MIN = 0x82, GET_MAX = 0x83, SET_CUR = 0x01;

    private static Integer get16(UsbDeviceConnection c, int req, int cs, int ch, int unit, int ifn) {
        byte[] b = new byte[2];
        int n = c.controlTransfer(0xA1, req, (cs << 8) | ch, (unit << 8) | ifn, b, 2, 500);
        return n == 2 ? (int) (short) ((b[0] & 0xff) | ((b[1] & 0xff) << 8)) : null;
    }
    private static String db(Integer v) { return v == null ? "?" : String.format("%.1f dB", v / 256.0); }

    private List<String> featureUnit(UsbDeviceConnection c, int ifn, Unit u, String path, boolean set, double level) {
        List<String> out = new ArrayList<>();
        int cs = Math.max(1, u.ctlSize);
        int nch = (u.raw.length - 7) / cs; // master + channels
        for (int ch = 0; ch < nch; ch++) {
            int ctl = 0;
            for (int k = 0; k < cs; k++) ctl |= (u.raw[6 + ch * cs + k] & 0xff) << (8 * k);
            if ((ctl & 3) == 0) continue;
            String name = path + ", unit " + u.id + (ch == 0 ? ", master" : ", channel " + ch);
            StringBuilder sb = new StringBuilder(name).append(':');
            if ((ctl & 1) != 0) {
                byte[] m = new byte[1];
                int n = c.controlTransfer(0xA1, GET_CUR, (1 << 8) | ch, (u.id << 8) | ifn, m, 1, 500);
                sb.append(" mute ").append(n == 1 ? (m[0] != 0 ? "ON" : "off") : "?");
                if (set && n == 1 && m[0] != 0) {
                    byte[] z = { 0 };
                    int w = c.controlTransfer(0x21, SET_CUR, (1 << 8) | ch, (u.id << 8) | ifn, z, 1, 500);
                    sb.append(w == 1 ? " → off" : " → (couldn't change)");
                }
            }
            if ((ctl & 2) != 0) {
                Integer cur = get16(c, GET_CUR, 2, ch, u.id, ifn), min = get16(c, GET_MIN, 2, ch, u.id, ifn), max = get16(c, GET_MAX, 2, ch, u.id, ifn);
                sb.append(", volume ").append(db(cur)).append(" (range ").append(db(min)).append(" to ").append(db(max)).append(')');
                if (set && min != null && max != null) {
                    int v = (int) Math.round(min + (max - min) * level);
                    byte[] b = { (byte) (v & 0xff), (byte) ((v >> 8) & 0xff) };
                    int w = c.controlTransfer(0x21, SET_CUR, (2 << 8) | ch, (u.id << 8) | ifn, b, 2, 500);
                    Integer now = get16(c, GET_CUR, 2, ch, u.id, ifn);
                    sb.append(w == 2 ? " → " + db(now) : " → (couldn't change)");
                }
            }
            out.add(sb.toString());
        }
        return out;
    }

    @Override protected void handleOnDestroy() { stopRec(); stopTrack(); }
}
