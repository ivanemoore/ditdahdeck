package com.ditdahdeck.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;

import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(RigSerialPlugin.class);
        registerPlugin(RigUdpPlugin.class);
        registerPlugin(RigDevicePlugin.class);
        registerPlugin(RigBtPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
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
        if (Intent.ACTION_VIEW.equals(act) && data != null && "ditdahdeck".equals(data.getScheme())) {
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

    /** While the keep-running service is on, don't let the web page's timers stop in the background. */
    private void keepWebViewRunning() {
        if (!RigService.running || getBridge() == null || getBridge().getWebView() == null) return;
        WebView wv = getBridge().getWebView();
        wv.onResume();
        wv.resumeTimers();
    }
}
