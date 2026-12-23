package com.ditdahdeck.app;

import android.annotation.SuppressLint;
import android.app.PendingIntent;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.service.quicksettings.TileService;

/** Quick Settings tiles (swipe down from the top of the screen): Spot me and Activate. */
public class RigTiles {
    @SuppressLint("StartActivityAndCollapseDeprecated")
    static void open(TileService t, String action, int req) {
        Intent i = new Intent(t, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        i.setData(Uri.parse("ditdahdeck://" + action));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        if (Build.VERSION.SDK_INT >= 34) {
            t.startActivityAndCollapse(PendingIntent.getActivity(t, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        } else {
            //noinspection deprecation
            t.startActivityAndCollapse(i);
        }
    }

    public static class SpotMe extends TileService {
        @Override public void onClick() { open(this, "spotme", 21); }
    }

    public static class Activate extends TileService {
        @Override public void onClick() { open(this, "activate", 22); }
    }
}
