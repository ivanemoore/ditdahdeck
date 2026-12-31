package com.ditdahdeck.app;

import android.content.Intent;
import android.hardware.usb.UsbManager;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.view.KeyEvent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import android.graphics.Color;
import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    /** Volume keys: "off", "tune" or "ptt" (set from the app's settings). */
    static volatile String volumeMode = "off";
    /** A headset / Bluetooth button toggles PTT. */
    static volatile boolean headsetPtt = false;
    private MediaSession media;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RigSerialPlugin.class);
        registerPlugin(RigUdpPlugin.class);
        registerPlugin(RigDevicePlugin.class);
        registerPlugin(RigBtPlugin.class);
        registerPlugin(RigAudioPlugin.class);
        registerPlugin(RigFccPlugin.class);
        super.onCreate(savedInstanceState);
        // The app starts dark (its default theme): light status and navigation bar icons until the page says otherwise
        // (RigDevicePlugin.setBars). With the system's own choice, a phone in light mode drew dark icons on the dark app.
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));
        // Back: the app closes its top window or goes back a screen first; only then does it leave (to the background).
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                WebView wv = getBridge() != null ? getBridge().getWebView() : null;
                if (wv == null) { moveTaskToBack(true); return; }
                wv.evaluateJavascript("(function(){try{return window.ddBack?window.ddBack():false}catch(e){return false}})()", (res) -> {
                    if (!"true".equals(res)) moveTaskToBack(true);
                });
            }
        });
        handleIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        handleIntent(intent);
    }

    /** Shortcuts and notification taps (ditdahdeck://activate …), and ADIF files opened or shared from other apps. */
    private void handleIntent(Intent intent) {
        if (intent == null) return;
        String act = intent.getAction();
        Uri data = intent.getData();
        if (UsbManager.ACTION_USB_DEVICE_ATTACHED.equals(act)) {
            RigDevicePlugin.action("usb");
        } else if (Intent.ACTION_VIEW.equals(act) && data != null && "ditdahdeck".equals(data.getScheme())) {
            RigDevicePlugin.action(data.getHost() == null ? "spots" : data.getHost());
        } else if (Intent.ACTION_VIEW.equals(act) && data != null) {
            RigDevicePlugin.openUri(this, data);
        } else if (Intent.ACTION_SEND.equals(act)) {
            Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
            if (u != null) RigDevicePlugin.openUri(this, u);
        }
    }

    @Override
    public void onPause() {
        super.onPause();
        RigDevicePlugin.lifecycle("pause");
        keepWebViewRunning();
    }

    @Override
    public void onStop() {
        super.onStop();
        RigDevicePlugin.lifecycle("stop");
        keepWebViewRunning();
    }

    @Override
    public void onResume() {
        super.onResume();
        RigDevicePlugin.lifecycle("resume");
    }

    /** Volume keys tune or key the radio (when chosen in Settings); otherwise they change the volume as usual. */
    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        int code = e.getKeyCode();
        boolean vol = code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN;
        if (vol && !"off".equals(volumeMode)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) RigDevicePlugin.key(code == KeyEvent.KEYCODE_VOLUME_UP ? "volup" : "voldown", true);
            else if (e.getAction() == KeyEvent.ACTION_DOWN && "tune".equals(volumeMode)) RigDevicePlugin.key(code == KeyEvent.KEYCODE_VOLUME_UP ? "volup" : "voldown", true);
            else if (e.getAction() == KeyEvent.ACTION_UP) RigDevicePlugin.key(code == KeyEvent.KEYCODE_VOLUME_UP ? "volup" : "voldown", false);
            return true;
        }
        if (headsetPtt && (code == KeyEvent.KEYCODE_HEADSETHOOK || code == KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE || code == KeyEvent.KEYCODE_MEDIA_PLAY || code == KeyEvent.KEYCODE_MEDIA_PAUSE)) {
            if (e.getAction() == KeyEvent.ACTION_DOWN && e.getRepeatCount() == 0) RigDevicePlugin.key("headset", true);
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    /** A media session so a Bluetooth headset's button reaches DitDahDeck (as PTT) while the screen is off. */
    void syncMediaSession() {
        if (headsetPtt && media == null) {
            media = new MediaSession(this, "DitDahDeck PTT");
            media.setCallback(new MediaSession.Callback() {
                @Override public boolean onMediaButtonEvent(Intent i) {
                    KeyEvent k = i.getParcelableExtra(Intent.EXTRA_KEY_EVENT);
                    if (k != null && k.getAction() == KeyEvent.ACTION_DOWN && k.getRepeatCount() == 0) RigDevicePlugin.key("headset", true);
                    return true;
                }
            });
            media.setPlaybackState(new PlaybackState.Builder().setActions(PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE)
                    .setState(PlaybackState.STATE_PLAYING, 0, 0f).build());
            media.setActive(true);
        } else if (!headsetPtt && media != null) {
            media.setActive(false);
            media.release();
            media = null;
        }
    }

    @Override
    public void onDestroy() {
        if (media != null) { media.release(); media = null; }
        super.onDestroy();
    }

    /** While the keep-running service is on, don't let the web page's timers stop in the background. */
    private void keepWebViewRunning() {
        if (!RigService.running || getBridge() == null || getBridge().getWebView() == null) return;
        WebView wv = getBridge().getWebView();
        wv.onResume();
        wv.resumeTimers();
    }
}
