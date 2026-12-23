package com.ditdahdeck.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** Home-screen widget: what you're activating and the QSO count, or the next contest. Tap to open. */
public class RigWidget extends AppWidgetProvider {
    static final String PREFS = "dd_widget";

    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, views(ctx));
    }

    static RemoteViews views(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_dd);
        v.setTextViewText(R.id.wTitle, p.getString("title", "DitDahDeck"));
        v.setTextViewText(R.id.wLine, p.getString("line", "Tap to open"));
        v.setTextViewText(R.id.wLine2, p.getString("line2", ""));
        v.setOnClickPendingIntent(R.id.wRoot, RigDevicePlugin.openApp(ctx, "activate", 10));
        return v;
    }

    static void updateAll(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, RigWidget.class));
        for (int id : ids) mgr.updateAppWidget(id, views(ctx));
    }
}
