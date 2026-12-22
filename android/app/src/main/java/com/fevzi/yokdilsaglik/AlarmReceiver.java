package com.fevzi.yokdilsaglik;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        final Context app = ctx.getApplicationContext();
        final PendingResult pr = goAsync();
        app.getSharedPreferences("app", Context.MODE_PRIVATE).edit().putLong("firedAt", System.currentTimeMillis()).apply();
        Reminders.schedule(app, true);  // önce yarını kur: iş yarıda kesilse de zincir sürer
        new Thread(() -> {
            try { Notifier.run(app); } catch (Throwable ignored) { } finally { pr.finish(); }
        }, "notifier").start();
    }
}
