package com.fevzi.yokdilsaglik;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import java.util.Calendar;

/** Günlük hatırlatma alarmı. Kesin alarm izni gerektirmez; saat birkaç dakika kayabilir. */
final class Reminders {
    private Reminders() { }

    private static PendingIntent pending(Context c) {
        Intent i = new Intent(c, AlarmReceiver.class);
        return PendingIntent.getBroadcast(c, 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void schedule(Context c, boolean afterFire) { schedule(c, afterFire, false); }

    /**
     * afterFire: alarm az önce çaldıysa bir sonrakini mutlaka yarına kur.
     * rebooted: telefon yeniden başladı; bekleyen alarm silinmiştir.
     */
    static void schedule(Context c, boolean afterFire, boolean rebooted) {
        SharedPreferences p = c.getSharedPreferences("app", Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        if (!p.getBoolean("remind", false)) { am.cancel(pending(c)); p.edit().remove("nextAt").apply(); return; }
        int hour = p.getInt("hour", 20), minute = p.getInt("minute", 0);
        long now = System.currentTimeMillis();
        long next = p.getLong("nextAt", 0);
        if (!afterFire && next > 0 && next <= now && now - next < 3L * 3600 * 1000 && p.getLong("firedAt", 0) < next) {
            // Bugünün alarmı gecikmiş ama henüz çalmadı: yarınkiyle değiştirme.
            Calendar n = Calendar.getInstance();
            n.setTimeInMillis(next);
            if (n.get(Calendar.HOUR_OF_DAY) == hour && n.get(Calendar.MINUTE) == minute) {
                if (rebooted) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, now + 60000, pending(c));
                return;
            }
        }
        Calendar t = Calendar.getInstance();
        t.set(Calendar.HOUR_OF_DAY, hour);
        t.set(Calendar.MINUTE, minute);
        t.set(Calendar.SECOND, 0);
        t.set(Calendar.MILLISECOND, 0);
        long guard = now + (afterFire ? 6L * 3600 * 1000 : 0);
        if (t.getTimeInMillis() <= guard) t.add(Calendar.DAY_OF_YEAR, 1);
        p.edit().putLong("nextAt", t.getTimeInMillis()).apply();
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.getTimeInMillis(), pending(c));
    }
}
