package com.ditdahdeck.app;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.backup.BackupManager;
import android.os.PowerManager;
import android.provider.Settings;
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
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.auth.api.signin.GoogleSignInAccount;
import com.google.android.gms.common.api.Scope;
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
        // Google's sign-in screen for Drive sync comes back here (registered now: it must be before the activity starts).
        authLauncher = getActivity().registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), res -> {
            PluginCall c = authCall; authCall = null;
            if (c == null) return;
            try {
                resolveAuth(c, Identity.getAuthorizationClient(getContext()).getAuthorizationResultFromIntent(res.getData()));
            } catch (Exception e) {
                // Say what Google said: "10: Developer console is not set up correctly" (DEVELOPER_ERROR) means this copy's
                // signing key or package name isn't registered as an Android client; 16 / 12501 is a real cancel.
                String why = e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName();
                if (e instanceof com.google.android.gms.common.api.ApiException) {
                    int code = ((com.google.android.gms.common.api.ApiException) e).getStatusCode();
                    if (code == 10) why = "10: this copy of the app isn't registered with Google (signing key SHA-1 or package name). " + why;
                }
                JSObject o = new JSObject();
                o.put("error", res.getResultCode() == android.app.Activity.RESULT_CANCELED && res.getData() == null ? "Google sign-in was cancelled" : "Google sign-in failed: " + why);
                c.resolve(o);
            }
        });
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
                // A picture (SSTV) comes as base64; everything else is text.
                byte[] bytes = f.has("base64") ? android.util.Base64.decode(f.optString("base64", ""), android.util.Base64.DEFAULT) : f.optString("text", "").getBytes(StandardCharsets.UTF_8);
                try (FileOutputStream os = new FileOutputStream(out)) { os.write(bytes); }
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

    // ---------- Google sign-in for Drive sync ----------
    private ActivityResultLauncher<IntentSenderRequest> authLauncher;
    private PluginCall authCall;

    /** An access token for the app's hidden Drive folder; `interactive` shows Google's account picker if needed. */
    @PluginMethod
    public void googleAuthorize(PluginCall call) {
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        String scope = call.getString("scope", "https://www.googleapis.com/auth/drive.appdata");
        java.util.List<Scope> scopes = java.util.Arrays.asList(new Scope(scope), new Scope("email"));
        AuthorizationRequest req = AuthorizationRequest.builder().setRequestedScopes(scopes).build();
        Identity.getAuthorizationClient(getActivity()).authorize(req)
            .addOnSuccessListener(r -> {
                if (r.hasResolution()) {
                    if (!interactive || r.getPendingIntent() == null) { JSObject o = new JSObject(); o.put("error", "Not signed in to Google"); call.resolve(o); return; }
                    authCall = call;
                    authLauncher.launch(new IntentSenderRequest.Builder(r.getPendingIntent().getIntentSender()).build());
                } else resolveAuth(call, r);
            })
            .addOnFailureListener(e -> { JSObject o = new JSObject(); o.put("error", "Google sign-in failed: " + e.getMessage()); call.resolve(o); });
    }
    private void resolveAuth(PluginCall c, AuthorizationResult r) {
        JSObject o = new JSObject();
        if (r.getAccessToken() == null) { o.put("error", "Google gave no access"); c.resolve(o); return; }
        // Google lets people sign in with the Drive box left unticked: the token then works, but not for Drive.
        String scope = c.getString("scope", "https://www.googleapis.com/auth/drive.appdata");
        if (!r.getGrantedScopes().contains(scope)) {
            o.put("error", "Google Drive access wasn't allowed. Try again, and on Google's page tick the box for Google Drive.");
            c.resolve(o);
            return;
        }
        o.put("token", r.getAccessToken());
        try {
            @SuppressWarnings("deprecation") GoogleSignInAccount acc = r.toGoogleSignInAccount();
            if (acc != null && acc.getEmail() != null) o.put("email", acc.getEmail());
        } catch (Exception ignored) { }
        c.resolve(o);
    }
    /** Stop syncing here. Access stays listed in the Google account (myaccount.google.com → Security) until removed there. */
    @PluginMethod
    public void googleSignOut(PluginCall call) { call.resolve(); }

    // ---------- battery optimization ----------
    @PluginMethod
    public void batteryExempt(PluginCall call) {
        PowerManager pm = (PowerManager) getContext().getSystemService(Context.POWER_SERVICE);
        JSObject r = new JSObject();
        r.put("exempt", pm != null && pm.isIgnoringBatteryOptimizations(getContext().getPackageName()));
        call.resolve(r);
    }
    /** Opens Android's battery optimization list, where the user picks DitDahDeck and turns optimization off
     *  themselves (asking directly needs REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, which Google Play restricts).
     *  Phones without that list get the app's own settings page (Battery is in there). */
    @PluginMethod
    public void askBatteryExempt(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception e) {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try { getContext().startActivity(i); } catch (Exception ignored) { }
        }
        call.resolve();
    }

    // ---------- hardware buttons ----------
    /** Volume keys: "off" (normal volume), "tune" or "ptt"; headset button as PTT. */
    @PluginMethod
    public void setKeys(PluginCall call) {
        MainActivity.volumeMode = call.getString("volume", "off");
        MainActivity.headsetPtt = call.getBoolean("headset", false);
        main.post(() -> { if (getActivity() instanceof MainActivity) ((MainActivity) getActivity()).syncMediaSession(); });
        call.resolve();
    }
    static void key(String key, boolean down) {
        if (instance == null) return;
        JSObject o = new JSObject();
        o.put("key", key);
        o.put("down", down);
        instance.notifyListeners("key", o);
    }

    // ---------- backups (app storage, which Android's Google backup copies) ----------
    @PluginMethod
    public void backupWrite(PluginCall call) {
        try {
            JSArray files = call.getArray("files");
            int keep = call.getInt("keep", 30);
            File root = new File(getContext().getFilesDir(), "backups");
            String stamp = new java.text.SimpleDateFormat("yyyy-MM-dd_HHmm", java.util.Locale.US).format(new java.util.Date());
            File dir = new File(root, stamp);
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
            for (int k = 0; k < files.length(); k++) {
                JSONObject f = files.getJSONObject(k);
                String name = f.optString("name", "log.adi").replaceAll("[\\/:*?\"<>|]", "_");
                try (FileOutputStream os = new FileOutputStream(new File(dir, name))) { os.write(f.optString("text", "").getBytes(StandardCharsets.UTF_8)); }
            }
            File[] all = root.listFiles();
            if (all != null && all.length > keep) {
                java.util.Arrays.sort(all, (a, b) -> a.getName().compareTo(b.getName()));
                for (int k = 0; k < all.length - keep; k++) deleteTree(all[k]);
            }
            new BackupManager(getContext()).dataChanged();
            JSObject r = new JSObject();
            r.put("dir", "app storage/backups/" + stamp);
            r.put("count", all == null ? 1 : Math.min(all.length, keep));
            call.resolve(r);
        } catch (Exception e) { call.reject("Backup failed: " + e.getMessage()); }
    }
    /** The newest backup in app storage (after a restore from Google backup, on a new phone). */
    @PluginMethod
    public void backupLatest(PluginCall call) {
        JSObject r = new JSObject();
        File[] all = new File(getContext().getFilesDir(), "backups").listFiles();
        if (all == null || all.length == 0) { call.resolve(r); return; }
        java.util.Arrays.sort(all, (a, b) -> b.getName().compareTo(a.getName()));
        File dir = all[0];
        JSArray files = new JSArray();
        File[] kids = dir.listFiles();
        if (kids != null) for (File k : kids) {
            try {
                byte[] b = java.nio.file.Files.readAllBytes(k.toPath());
                JSObject f = new JSObject();
                f.put("name", k.getName());
                f.put("text", new String(b, StandardCharsets.UTF_8));
                files.put(f);
            } catch (Exception ignored) { }
        }
        r.put("stamp", dir.getName());
        r.put("files", files);
        call.resolve(r);
    }
    private static void deleteTree(File f) {
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    // ---------- links and system colors ----------
    @PluginMethod
    public void openUrl(PluginCall call) {
        try {
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(call.getString("url", "")));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) { call.reject("Couldn't open the link"); }
    }
    /** Which app installed DitDahDeck ("com.android.vending" for Google Play; "" or a file manager for an .apk). */
    @PluginMethod
    public void installSource(PluginCall call) {
        JSObject r = new JSObject();
        String src = null;
        try {
            PackageManager pm = getContext().getPackageManager();
            String pkg = getContext().getPackageName();
            if (Build.VERSION.SDK_INT >= 30) src = pm.getInstallSourceInfo(pkg).getInstallingPackageName();
            else src = pm.getInstallerPackageName(pkg);
        } catch (Exception e) { /* unknown: treated as not from Play */ }
        r.put("installer", src == null ? "" : src);
        call.resolve(r);
    }
    /** The status and navigation bar icons: dark on a light theme, light on a dark one (edge to edge, the app's colours show behind them). */
    @PluginMethod
    public void setBars(PluginCall call) {
        boolean light = Boolean.TRUE.equals(call.getBoolean("light", false));
        getActivity().runOnUiThread(() -> {
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getActivity().getWindow(), getActivity().getWindow().getDecorView());
            c.setAppearanceLightStatusBars(light);
            c.setAppearanceLightNavigationBars(light);
            call.resolve();
        });
    }
    /** Android 12+ wallpaper ("Material You") colors, as #rrggbb. */
    @PluginMethod
    public void systemColors(PluginCall call) {
        JSObject r = new JSObject();
        if (Build.VERSION.SDK_INT >= 31) {
            int[][] ids = {
                { android.R.color.system_accent1_200, android.R.color.system_accent1_300, android.R.color.system_accent2_200, android.R.color.system_accent3_200 },
                { android.R.color.system_neutral1_900, android.R.color.system_neutral1_800, android.R.color.system_neutral2_700, android.R.color.system_neutral1_100, android.R.color.system_neutral2_300 },
            };
            String[] a = { "accent", "accent2", "accentAlt", "tertiary" }, n = { "bg", "panel", "line", "text", "dim" };
            for (int k = 0; k < a.length; k++) r.put(a[k], String.format("#%06X", 0xFFFFFF & getContext().getColor(ids[0][k])));
            for (int k = 0; k < n.length; k++) r.put(n[k], String.format("#%06X", 0xFFFFFF & getContext().getColor(ids[1][k])));
        }
        call.resolve(r);
    }

    // ---------- permissions info ----------
    @PluginMethod
    public void micGranted(PluginCall call) {
        JSObject r = new JSObject();
        r.put("granted", ContextCompat.checkSelfPermission(getContext(), Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED);
        call.resolve(r);
    }
}
