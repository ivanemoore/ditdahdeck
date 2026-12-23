package com.ditdahdeck.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.AudioManager;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.OpenableColumns;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;

/**
 * Phone features for DitDahDeck: notifications, the keep-running service, the share sheet, vibration, battery,
 * speech input, phone-call and screen-off events (so the radio is never left keyed), launch actions (shortcuts,
 * opened files) and the home-screen widget.
 */
@CapacitorPlugin(name = "RigDevice", permissions = {
        @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }),
        @Permission(alias = "microphone", strings = { Manifest.permission.RECORD_AUDIO }),
})
public class RigDevicePlugin extends Plugin {
    static final String CH_ALERTS = "alerts";
    static final String CH_RUNNING = "running";
    private static RigDevicePlugin instance;
    /** A launch action or file that arrived before the web page was ready. */
    private static JSObject pending;

    private final Handler main = new Handler(Looper.getMainLooper());
    private int lastMode = AudioManager.MODE_NORMAL;
    private BroadcastReceiver screenRx;
    private SpeechRecognizer recognizer;

    @Override
    public void load() {
        instance = this;
        channels(getContext());
        // Phone calls: the audio mode changes to ringing / in call (no phone permission needed).
        main.post(new Runnable() {
            @Override public void run() {
                try {
                    AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
                    int m = am.getMode();
                    if (m != lastMode) {
                        lastMode = m;
                        JSObject o = new JSObject();
                        o.put("state", m == AudioManager.MODE_RINGTONE ? "ringing" : (m == AudioManager.MODE_IN_CALL || m == AudioManager.MODE_IN_COMMUNICATION) ? "call" : "idle");
                        notifyListeners("phone", o);
                    }
                } catch (Exception ignored) { }
                main.postDelayed(this, 700);
            }
        });
        screenRx = new BroadcastReceiver() {
            @Override public void onReceive(Context c, Intent i) {
                JSObject o = new JSObject();
                o.put("on", Intent.ACTION_SCREEN_ON.equals(i.getAction()));
                notifyListeners("screen", o);
            }
        };
        IntentFilter f = new IntentFilter();
        f.addAction(Intent.ACTION_SCREEN_OFF);
        f.addAction(Intent.ACTION_SCREEN_ON);
        ContextCompat.registerReceiver(getContext(), screenRx, f, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    protected void handleOnDestroy() {
        try { getContext().unregisterReceiver(screenRx); } catch (Exception ignored) { }
        if (recognizer != null) recognizer.destroy();
        if (instance == this) instance = null;
    }

    static void channels(Context ctx) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        NotificationChannel a = new NotificationChannel(CH_ALERTS, "Spot and event alerts", NotificationManager.IMPORTANCE_HIGH);
        a.setDescription("Watch-list and special-event stations spotted, contests starting, activations valid");
        nm.createNotificationChannel(a);
        NotificationChannel r = new NotificationChannel(CH_RUNNING, "Running in the background", NotificationManager.IMPORTANCE_LOW);
        r.setDescription("Shown while DitDahDeck keeps the radio connected, spots and logging going with the screen off");
        r.setShowBadge(false);
        nm.createNotificationChannel(r);
    }

    // ---------- lifecycle and launch events (from MainActivity) ----------
    static void lifecycle(String state) {
        if (instance == null) return;
        JSObject o = new JSObject();
        o.put("state", state);
        instance.notifyListeners("lifecycle", o);
    }
    static void action(String what) {
        JSObject o = new JSObject();
        o.put("action", what);
        if (instance != null && instance.hasListeners("launch")) instance.notifyListeners("launch", o);
        else pending = o;
    }
    static void file(String name, String text) {
        JSObject o = new JSObject();
        o.put("action", "file");
        o.put("name", name);
        o.put("text", text);
        if (instance != null && instance.hasListeners("launch")) instance.notifyListeners("launch", o);
        else pending = o;
    }
    /** Read a shared or opened file (ADIF and the like), up to 25 MB. */
    static void openUri(Context ctx, Uri uri) {
        if (uri == null) return;
        new Thread(() -> {
            String name = "file";
            try (Cursor c = ctx.getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
                if (c != null && c.moveToFirst()) name = c.getString(0);
            } catch (Exception ignored) { }
            if (name == null || name.equals("file")) { String p = uri.getLastPathSegment(); if (p != null) name = p; }
            try (InputStream in = ctx.getContentResolver().openInputStream(uri)) {
                if (in == null) return;
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buf = new byte[65536];
                int n, total = 0;
                while ((n = in.read(buf)) > 0) { out.write(buf, 0, n); total += n; if (total > 25 * 1024 * 1024) break; }
                final String fname = name, text = out.toString(StandardCharsets.UTF_8.name());
                new Handler(Looper.getMainLooper()).post(() -> file(fname, text));
            } catch (Exception e) {
                final String fname = name;
                new Handler(Looper.getMainLooper()).post(() -> file(fname, ""));
            }
        }).start();
    }
    static boolean hasInstance() { return instance != null; }

    @PluginMethod
    public void takeLaunch(PluginCall call) {
        JSObject r = new JSObject();
        if (pending != null) { r = pending; pending = null; }
        call.resolve(r);
    }

    // ---------- notifications ----------
    @PluginMethod
    public void notifyPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < 33 || getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject r = new JSObject(); r.put("granted", NotificationManagerCompat.from(getContext()).areNotificationsEnabled()); call.resolve(r); return;
        }
        if (call.getBoolean("ask", false)) requestPermissionForAlias("notifications", call, "notifyPermCb");
        else { JSObject r = new JSObject(); r.put("granted", false); call.resolve(r); }
    }
    @PermissionCallback
    private void notifyPermCb(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(r);
    }

    static PendingIntent openApp(Context ctx, String action, int req) {
        Intent i = new Intent(ctx, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        i.setData(Uri.parse("ditdahdeck://" + action));
        i.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(ctx, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    @PluginMethod
    public void notify(PluginCall call) {
        Context ctx = getContext();
        int id = call.getInt("id", (int) (System.currentTimeMillis() & 0xffff));
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CH_ALERTS)
                .setSmallIcon(R.drawable.ic_stat_dd)
                .setContentTitle(call.getString("title", "DitDahDeck"))
                .setContentText(call.getString("text", ""))
                .setStyle(new NotificationCompat.BigTextStyle().bigText(call.getString("text", "")))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(openApp(ctx, call.getString("open", "spots"), id));
        try { NotificationManagerCompat.from(ctx).notify(id, b.build()); call.resolve(); }
        catch (SecurityException e) { call.reject("Notifications are off for DitDahDeck"); }
    }

    // ---------- keep running (foreground service) ----------
    @PluginMethod
    public void startService(PluginCall call) {
        Intent i = new Intent(getContext(), RigService.class);
        i.setAction(RigService.START);
        i.putExtra("title", call.getString("title", "DitDahDeck"));
        i.putExtra("text", call.getString("text", ""));
        i.putExtra("mic", getPermissionState("microphone") == PermissionState.GRANTED && call.getBoolean("mic", false));
        try { ContextCompat.startForegroundService(getContext(), i); call.resolve(); }
        catch (Exception e) { call.reject("Couldn't keep running in the background: " + e.getMessage()); }
    }
    @PluginMethod
    public void updateService(PluginCall call) {
        if (!RigService.running) { call.resolve(); return; }
        Intent i = new Intent(getContext(), RigService.class);
        i.setAction(RigService.UPDATE);
        i.putExtra("title", call.getString("title", "DitDahDeck"));
        i.putExtra("text", call.getString("text", ""));
        try { getContext().startService(i); } catch (Exception ignored) { }
        call.resolve();
    }
    @PluginMethod
    public void stopService(PluginCall call) {
        getContext().stopService(new Intent(getContext(), RigService.class));
        call.resolve();
    }
    /** From the service's notification buttons. */
    static void serviceAction(String what) {
        JSObject o = new JSObject();
        o.put("action", what);
        if (instance != null) instance.notifyListeners("action", o);
    }

    // ---------- share sheet ----------
    @PluginMethod
    public void share(PluginCall call) {
        try {
            JSArray files = call.getArray("files");
            ArrayList<Uri> uris = new ArrayList<>();
            File dir = new File(getContext().getCacheDir(), "share");
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            for (int k = 0; k < files.length(); k++) {
                JSONObject f = files.getJSONObject(k);
                String name = f.optString("name", "file.txt").replaceAll("[\\\\/:*?\"<>|]", "_");
                File out = new File(dir, name);
                try (FileOutputStream os = new FileOutputStream(out)) { os.write(f.optString("text", "").getBytes(StandardCharsets.UTF_8)); }
                uris.add(FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", out));
            }
            Intent send;
            if (uris.size() == 1) {
                send = new Intent(Intent.ACTION_SEND);
                send.putExtra(Intent.EXTRA_STREAM, uris.get(0));
            } else {
                send = new Intent(Intent.ACTION_SEND_MULTIPLE);
                send.putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris);
            }
            send.setType(call.getString("mime", "text/plain"));
            send.putExtra(Intent.EXTRA_SUBJECT, call.getString("title", ""));
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            Intent chooser = Intent.createChooser(send, call.getString("title", "Save or send"));
            chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(chooser);
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't share: " + e.getMessage());
        }
    }

    // ---------- vibration ----------
    @PluginMethod
    public void vibrate(PluginCall call) {
        try {
            Vibrator v = (Vibrator) getContext().getSystemService(Context.VIBRATOR_SERVICE);
            JSArray p = call.getArray("pattern");
            if (p != null && p.length() > 0) {
                long[] pat = new long[p.length() + 1];
                for (int k = 0; k < p.length(); k++) pat[k + 1] = p.getLong(k);
                v.vibrate(VibrationEffect.createWaveform(pat, -1));
            } else {
                v.vibrate(VibrationEffect.createOneShot(call.getInt("ms", 40), VibrationEffect.DEFAULT_AMPLITUDE));
            }
        } catch (Exception ignored) { }
        call.resolve();
    }

    // ---------- battery ----------
    @PluginMethod
    public void battery(PluginCall call) {
        Intent b = getContext().registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        JSObject r = new JSObject();
        if (b != null) {
            int level = b.getIntExtra(BatteryManager.EXTRA_LEVEL, -1), scale = b.getIntExtra(BatteryManager.EXTRA_SCALE, 100);
            int status = b.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
            r.put("level", level < 0 ? -1 : Math.round(level * 100f / scale));
            r.put("charging", status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL);
            r.put("tempC", b.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) / 10.0);
        }
        call.resolve(r);
    }

    // ---------- speech (callsign by voice) ----------
    @PluginMethod
    public void listen(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) { requestPermissionForAlias("microphone", call, "listenPermCb"); return; }
        startListening(call);
    }
    @PermissionCallback
    private void listenPermCb(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) startListening(call);
        else call.reject("The microphone is needed to hear the call sign");
    }
    private void startListening(final PluginCall call) {
        if (!SpeechRecognizer.isRecognitionAvailable(getContext())) { call.reject("Speech recognition isn't available on this phone"); return; }
        main.post(() -> {
            if (recognizer != null) recognizer.destroy();
            recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onResults(Bundle results) {
                    ArrayList<String> t = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    JSObject r = new JSObject();
                    JSONArray all = new JSONArray();
                    if (t != null) for (String s : t) all.put(s);
                    r.put("text", t != null && !t.isEmpty() ? t.get(0) : "");
                    r.put("alternatives", all);
                    call.resolve(r);
                }
                @Override public void onError(int error) { call.reject(error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ? "Didn't catch that" : "Speech recognition error " + error); }
                @Override public void onReadyForSpeech(Bundle params) { notifyListeners("listening", new JSObject()); }
                @Override public void onBeginningOfSpeech() { }
                @Override public void onRmsChanged(float rmsdB) { }
                @Override public void onBufferReceived(byte[] buffer) { }
                @Override public void onEndOfSpeech() { }
                @Override public void onPartialResults(Bundle partialResults) { }
                @Override public void onEvent(int eventType, Bundle params) { }
            });
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US");
            recognizer.startListening(i);
        });
    }

    // ---------- home-screen widget ----------
    @PluginMethod
    public void setWidget(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(RigWidget.PREFS, Context.MODE_PRIVATE);
        p.edit().putString("title", call.getString("title", "DitDahDeck")).putString("line", call.getString("line", "")).putString("line2", call.getString("line2", "")).apply();
        RigWidget.updateAll(getContext());
        call.resolve();
    }

    // ---------- permissions info ----------
    @PluginMethod
    public void micGranted(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED);
        call.resolve(r);
    }
}
