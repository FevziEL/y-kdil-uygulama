package com.fevzi.yokdilsaglik;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** Ana ekran widget'ı: günün kelimesi ve bugünkü kart sayısı. Veriyi uygulama açıkken günceller. */
public class WordWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static RemoteViews build(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences("app", Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_word);
        String word = p.getString("widgetWord", "");
        if (word.isEmpty()) {
            v.setTextViewText(R.id.widget_word, "YÖKDİL Sağlık");
            v.setTextViewText(R.id.widget_meaning, "Kelimeyi görmek için uygulamayı bir kez aç.");
            v.setTextViewText(R.id.widget_info, "");
        } else {
            v.setTextViewText(R.id.widget_word, word);
            v.setTextViewText(R.id.widget_meaning, p.getString("widgetMeaning", ""));
            v.setTextViewText(R.id.widget_info, p.getInt("widgetDue", 0) + " tekrar · " + p.getInt("widgetNew", 0) + " yeni kart");
        }
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.widget_root,
                PendingIntent.getActivity(ctx, 2, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    /** Uygulama yeni veri yazdığında tüm widget örneklerini yeniler. */
    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, WordWidget.class));
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }
}
