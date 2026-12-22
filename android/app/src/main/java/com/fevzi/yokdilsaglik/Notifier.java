package com.fevzi.yokdilsaglik;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.FutureTask;
import java.util.concurrent.TimeUnit;

/** Günlük alarmda ne bildirileceğine karar verir: yeni paragraf > uygulama güncellemesi > çalışma hatırlatması. */
final class Notifier {
    private Notifier() { }

    static final String CHANNEL = "study";

    static void run(Context c) {
        SharedPreferences p = c.getSharedPreferences("app", Context.MODE_PRIVATE);
        if (!p.getBoolean("remind", false)) return;
        // İnternet denetimi en çok 7 saniye beklenir; yetişmezse çevrimdışı hatırlatma gösterilir.
        FutureTask<String[]> online = new FutureTask<>(() -> checkOnline(c, p));
        new Thread(online, "notifier-net").start();
        String[] found = null;
        try { found = online.get(7, TimeUnit.SECONDS); } catch (Exception ignored) { online.cancel(true); }
        if (found != null) { post(c, found[0], found[1], found[2]); return; }
        String title = null, text = null, go = "";
        // 3) Normal çalışma hatırlatması (bugün zaten çalışıldıysa gönderme)
        if (title == null) {
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            if (today.equals(p.getString("activeDay", ""))) return;
            title = "Çalışma zamanı";
            text = p.getString("body", "");
            if (text.isEmpty()) text = "Bugünkü kelime kartların ve sorular seni bekliyor.";
        }
        post(c, title, text, go);
    }

    /** Yeni paragraf veya uygulama güncellemesi varsa {başlık, metin, sayfa}; yoksa null. */
    private static String[] checkOnline(Context c, SharedPreferences p) {
        String title = null, text = null, go = "";

        // 1) Yeni günlük paragraf
        try {
            String raw = new String(Updater.httpGet(Config.BASE + "content/daily.json?t=" + System.currentTimeMillis(), 2 * 1024 * 1024), StandardCharsets.UTF_8);
            JSONArray items = new JSONObject(raw).getJSONArray("items");
            String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            String bestDate = "", bestTitle = "";
            for (int i = 0; i < items.length(); i++) {
                JSONObject it = items.getJSONObject(i);
                String d = it.optString("date", "");
                if (d.compareTo(today) > 0) continue;   // tarihi henüz gelmemiş (ön stok) paragraflar bildirilmez
                if (d.compareTo(bestDate) > 0) { bestDate = d; bestTitle = it.optString("title", ""); }
            }
            String last = p.getString("lastDaily", "");
            if (!bestDate.isEmpty()) {
                if (last.isEmpty()) p.edit().putString("lastDaily", bestDate).apply();   // ilk kez: sadece başlangıç noktası
                else if (bestDate.compareTo(last) > 0) {
                    title = "Yeni günlük paragraf";
                    text = bestTitle + " — yeni YDS/YÖKDİL tarzı paragraf ve sorular hazır.";
                    go = "read";
                    p.edit().putString("lastDaily", bestDate).apply();
                }
            }
        } catch (Exception ignored) { /* çevrimdışı: sıradaki adıma geç */ }

        // 2) Uygulama güncellemesi
        if (title == null) {
            try {
                Updater.Manifest m = Updater.parse(new String(Updater.httpGet(Config.BASE + "update.json?t=" + System.currentTimeMillis(), 200 * 1024), StandardCharsets.UTF_8));
                int vc = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode;
                if (m.build != p.getInt("lastBuildNotified", 0)) {
                    if (m.minApk > vc) {
                        title = "Uygulamanın yeni sürümü var";
                        text = "Yeni APK'yı indirip kurman gerekiyor. Dokun, Ayarlar'dan indir.";
                        go = "settings";
                        p.edit().putInt("lastBuildNotified", m.build).apply();
                    } else if (m.build > p.getInt("curBuild", 0)) {
                        title = "Uygulama güncellemesi hazır";
                        text = "Uygulamayı aç; yeni sürüm otomatik yüklenecek." + (m.notes.isEmpty() ? "" : "\n" + m.notes);
                        p.edit().putInt("lastBuildNotified", m.build).apply();
                    }
                }
            } catch (Exception ignored) { /* çevrimdışı */ }
        }

        return title == null ? null : new String[]{title, text, go};
    }

    static void post(Context c, String title, String text, String go) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Çalışma ve güncelleme bildirimleri", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(c, MainActivity.class).putExtra("go", go).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();
        nm.notify(1, n);
    }
}
