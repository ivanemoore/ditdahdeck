package com.ditdahdeck.app;

import android.Manifest;
import android.content.Context;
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

    private static boolean isUsb(AudioDeviceInfo d) {
        int t = d.getType();
        return t == AudioDeviceInfo.TYPE_USB_DEVICE || t == AudioDeviceInfo.TYPE_USB_HEADSET;
    }

    private AudioDeviceInfo usbDevice(int which) {
        for (AudioDeviceInfo d : am().getDevices(which)) if (isUsb(d)) return d;
        return null;
    }

    /** Is there a USB sound card (input and output)? */
    @PluginMethod
    public void info(PluginCall call) {
        AudioDeviceInfo in = usbDevice(AudioManager.GET_DEVICES_INPUTS), out = usbDevice(AudioManager.GET_DEVICES_OUTPUTS);
        JSObject r = new JSObject();
        r.put("usbIn", in != null);
        r.put("usbOut", out != null);
        r.put("name", in != null ? String.valueOf(in.getProductName()) : out != null ? String.valueOf(out.getProductName()) : "");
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
        ret.put("rate", r.getSampleRate());
        AudioDeviceInfo routed = r.getRoutedDevice();
        ret.put("device", routed != null ? String.valueOf(routed.getProductName()) : String.valueOf(usb.getProductName()));
        ret.put("source", r.getAudioSource() == MediaRecorder.AudioSource.UNPROCESSED ? "unprocessed" : r.getAudioSource() == MediaRecorder.AudioSource.VOICE_RECOGNITION ? "voice-recognition" : "mic");
        call.resolve(ret);
    }

    @PluginMethod
    public void stop(PluginCall call) { stopRec(); call.resolve(); }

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
        ret.put("device", String.valueOf(usb.getProductName()));
        ret.put("volume", volume);
        AudioDeviceInfo routed = t.getRoutedDevice();
        ret.put("routed", routed != null ? String.valueOf(routed.getProductName()) + (isUsb(routed) ? " (USB)" : " (not USB)") : "");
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

    @Override protected void handleOnDestroy() { stopRec(); stopTrack(); }
}
