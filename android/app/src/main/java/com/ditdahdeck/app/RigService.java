package com.ditdahdeck.app;

import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.ServiceCompat;

/**
 * Keeps DitDahDeck running with the screen off or another app in front: the radio connection, spots, FT8 decoding
 * and logging carry on. Shows an ongoing notification with what's happening and Log / Spot me buttons.
 */
public class RigService extends Service {
    static final String START = "com.ditdahdeck.app.START";
    static final String UPDATE = "com.ditdahdeck.app.UPDATE";
    static final String ACTION = "com.ditdahdeck.app.ACTION";
    static final int NOTE_ID = 6601;
    static volatile boolean running = false;

    private PowerManager.WakeLock wake;
    private WifiManager.WifiLock wifi;

    @Override public IBinder onBind(Intent intent) { return null; }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String act = intent != null ? intent.getAction() : null;
        if (ACTION.equals(act)) {
            String what = intent.getStringExtra("what");
            if ("stop".equals(what)) { RigDevicePlugin.serviceAction("stop"); stopSelf(); return START_NOT_STICKY; }
            RigDevicePlugin.serviceAction(what);
            return START_NOT_STICKY;
        }
        String title = intent != null ? intent.getStringExtra("title") : "DitDahDeck";
        String text = intent != null ? intent.getStringExtra("text") : "";
        Notification n = build(title, text);
        if (UPDATE.equals(act) && running) {
            try { NotificationManagerCompat.from(this).notify(NOTE_ID, n); } catch (SecurityException ignored) { }
            return START_NOT_STICKY;
        }
        RigDevicePlugin.channels(this);
        int types = 0;
        if (Build.VERSION.SDK_INT >= 29) {
            types = ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE;
            if (Build.VERSION.SDK_INT >= 30 && intent != null && intent.getBooleanExtra("mic", false)) types |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
        }
        try {
            ServiceCompat.startForeground(this, NOTE_ID, n, types);
        } catch (Exception e) {
            // Microphone type refused (no permission yet): run without it rather than not at all.
            try { ServiceCompat.startForeground(this, NOTE_ID, n, Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_CONNECTED_DEVICE : 0); }
            catch (Exception e2) { stopSelf(); return START_NOT_STICKY; }
        }
        running = true;
        if (wake == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "DitDahDeck:radio");
            wake.setReferenceCounted(false);
            wake.acquire(12 * 60 * 60 * 1000L);   // at most 12 hours; renewed by each start
        }
        if (wifi == null) {
            try {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
                wifi = wm.createWifiLock(Build.VERSION.SDK_INT >= 29 ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY : WifiManager.WIFI_MODE_FULL_HIGH_PERF, "DitDahDeck:net");
                wifi.setReferenceCounted(false);
                wifi.acquire();
            } catch (Exception ignored) { }
        }
        return START_NOT_STICKY;
    }

    private PendingIntent actionIntent(String what, int req) {
        Intent i = new Intent(this, RigService.class);
        i.setAction(ACTION);
        i.putExtra("what", what);
        return PendingIntent.getService(this, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification build(String title, String text) {
        return new NotificationCompat.Builder(this, RigDevicePlugin.CH_RUNNING)
                .setSmallIcon(R.drawable.ic_stat_dd)
                .setContentTitle(title == null ? "DitDahDeck" : title)
                .setContentText(text == null ? "" : text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setCategory(NotificationCompat.CATEGORY_SERVICE)
                .setContentIntent(RigDevicePlugin.openApp(this, "activate", 1))
                .addAction(0, "Log", RigDevicePlugin.openApp(this, "log", 2))
                .addAction(0, "Spot me", actionIntent("spotme", 3))
                .addAction(0, "Stop", actionIntent("stop", 4))
                .build();
    }

    @Override
    public void onDestroy() {
        running = false;
        try { if (wake != null && wake.isHeld()) wake.release(); } catch (Exception ignored) { }
        try { if (wifi != null && wifi.isHeld()) wifi.release(); } catch (Exception ignored) { }
        wake = null; wifi = null;
        super.onDestroy();
    }

    /** Swiping the app away from recents ends it. */
    @Override
    public void onTaskRemoved(Intent rootIntent) {
        stopSelf();
        super.onTaskRemoved(rootIntent);
    }
}
