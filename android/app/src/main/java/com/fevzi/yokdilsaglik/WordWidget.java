package com.fevzi.yokdilsaglik;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

import org.json.JSONArray;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Ana ekran widget'ı: günün kelimesi ve bugünkü kart sayısı. Veriyi uygulama açıkken günceller. */
public class WordWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context ctx, AppWidgetManager mgr, int[] ids) {
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }

    static RemoteViews build(Context ctx) {
        SharedPreferences p = ctx.getSharedPreferences("app", Context.MODE_PRIVATE);
        RemoteViews v = new RemoteViews(ctx.getPackageName(), R.layout.widget_word);
        String today = today();
        String word = p.getString("widgetWord", ""), meaning = p.getString("widgetMeaning", "");
        try {   // uygulama günlerdir açılmadıysa önceden verilen listeden bugünün kelimesini seç
            JSONArray week = new JSONArray(p.getString("widgetWeek", "[]"));
            for (int i = 0; i < week.length(); i++) {
                JSONArray d = week.getJSONArray(i);
                if (today.equals(d.getString(0))) { word = d.getString(1); meaning = d.getString(2); break; }
            }
        } catch (Exception ignored) { }
        if (word.isEmpty()) {
            v.setTextViewText(R.id.widget_word, "YÖKDİL Sağlık");
            v.setTextViewText(R.id.widget_meaning, "Kelimeyi görmek için uygulamayı bir kez aç.");
            v.setTextViewText(R.id.widget_info, "");
        } else {
            v.setTextViewText(R.id.widget_word, word);
            v.setTextViewText(R.id.widget_meaning, meaning);
            v.setTextViewText(R.id.widget_info, today.equals(p.getString("widgetDay", ""))
                    ? p.getInt("widgetDue", 0) + " tekrar · " + p.getInt("widgetNew", 0) + " yeni kart"
                    : "Bugünkü kartların için dokun");
        }
        Intent open = new Intent(ctx, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        v.setOnClickPendingIntent(R.id.widget_root,
                PendingIntent.getActivity(ctx, 20, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        return v;
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    /** Uygulama yeni veri yazdığında tüm widget örneklerini yeniler. */
    static void refresh(Context ctx) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, WordWidget.class));
        for (int id : ids) mgr.updateAppWidget(id, build(ctx));
    }
}
