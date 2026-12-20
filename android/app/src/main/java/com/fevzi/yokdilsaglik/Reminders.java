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

    /** afterFire: alarm az önce çaldıysa bir sonraki alarmı mutlaka yarına kur. */
    static void schedule(Context c, boolean afterFire) {
        SharedPreferences p = c.getSharedPreferences("app", Context.MODE_PRIVATE);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        if (!p.getBoolean("remind", false)) { am.cancel(pending(c)); return; }
        Calendar t = Calendar.getInstance();
        t.set(Calendar.HOUR_OF_DAY, p.getInt("hour", 20));
        t.set(Calendar.MINUTE, p.getInt("minute", 0));
        t.set(Calendar.SECOND, 0);
        t.set(Calendar.MILLISECOND, 0);
        long guard = System.currentTimeMillis() + (afterFire ? 6L * 3600 * 1000 : 0);
        if (t.getTimeInMillis() <= guard) t.add(Calendar.DAY_OF_YEAR, 1);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t.getTimeInMillis(), pending(c));
    }
}
