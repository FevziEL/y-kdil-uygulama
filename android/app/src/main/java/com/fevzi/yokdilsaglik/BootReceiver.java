package com.fevzi.yokdilsaglik;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Telefon yeniden başlayınca veya uygulama güncellenince alarmı yeniden kurar. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        Reminders.schedule(ctx.getApplicationContext(), false);
    }
}
