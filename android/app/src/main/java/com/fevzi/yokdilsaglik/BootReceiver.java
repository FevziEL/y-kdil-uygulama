package com.fevzi.yokdilsaglik;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Telefon yeniden başlayınca veya uygulama güncellenince alarmı yeniden kurar. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        Context app = ctx.getApplicationContext();
        Reminders.schedule(app, false, true);
        UpdateAlarm.schedule(app);
        WordWidget.refresh(app);
        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            Notifier.post(app, "Uygulama güncellendi", "Yeni sürümü açmak için dokun.", "");
        }
    }
}
