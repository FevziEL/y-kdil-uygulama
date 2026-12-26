package com.fevzi.yokdilsaglik;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Güncelleme denetimi alarmı: yaklaşık 3 saatte bir update.json'a bakar, yeni derleme varsa bildirir. */
public class UpdateAlarm extends BroadcastReceiver {
    private static final long INTERVAL = 3L * 3600 * 1000;

    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(c, 2, new Intent(c, UpdateAlarm.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        if (!c.getSharedPreferences("app", Context.MODE_PRIVATE).getBoolean("updNotify", true)) { am.cancel(pi); return; }
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, System.currentTimeMillis() + INTERVAL, pi);
    }

    @Override
    public void onReceive(Context ctx, Intent intent) {
        final Context app = ctx.getApplicationContext();
        final PendingResult pr = goAsync();
        schedule(app);  // önce sonrakini kur: iş yarıda kesilse de zincir sürer
        new Thread(() -> {
            try { Notifier.checkUpdate(app); } catch (Throwable ignored) { } finally { pr.finish(); }
        }, "update-alarm").start();
    }
}
