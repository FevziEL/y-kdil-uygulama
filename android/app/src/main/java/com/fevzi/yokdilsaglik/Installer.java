package com.fevzi.yokdilsaglik;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Uygulamanın kendi yeni APK'sını indirip kurması. Android imzayı ayrıca doğrular (farklı anahtarla imzalı APK kurulamaz).
 * Android 12+ cihazlarda, izin bir kez verildikten sonra güncelleme çoğunlukla onay penceresi olmadan kurulur.
 */
final class Installer {
    private Installer() { }

    interface Callback { void state(String state, String message); }

    private static final AtomicBoolean BUSY = new AtomicBoolean();
    private static final int MAX_APK = 40 * 1024 * 1024;

    static void install(final Activity activity, final String url, final Callback cb) {
        if (url == null || !url.startsWith(Config.APK_PREFIX)) { cb.state("error", "geçersiz adres"); return; }
        if (!activity.getPackageManager().canRequestPackageInstalls()) {
            cb.state("permission", "");
            activity.runOnUiThread(() -> {
                try {
                    activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + activity.getPackageName())));
                } catch (Exception ignored) { }
            });
            return;
        }
        if (!BUSY.compareAndSet(false, true)) return;
        final Context app = activity.getApplicationContext();
        new Thread(() -> {
            File apk = new File(app.getCacheDir(), "update.apk");
            try {
                cb.state("downloading", "");
                download(url, apk);
                PackageInfo fresh = app.getPackageManager().getPackageArchiveInfo(apk.getAbsolutePath(), 0);
                PackageInfo mine = app.getPackageManager().getPackageInfo(app.getPackageName(), 0);
                if (fresh == null || !app.getPackageName().equals(fresh.packageName)) throw new IOException("indirilen dosya bu uygulamaya ait değil");
                if (code(fresh) <= code(mine)) throw new IOException("yeni APK henüz yayınlanmamış; birkaç dakika sonra tekrar dene");
                commit(app, apk);
            } catch (Exception e) {
                cb.state("error", e.getMessage() == null ? "indirilemedi" : e.getMessage());
            } finally {
                //noinspection ResultOfMethodCallIgnored
                apk.delete();
                BUSY.set(false);
            }
        }, "installer").start();
    }

    @SuppressWarnings("deprecation")
    private static long code(PackageInfo p) {
        return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode;
    }

    private static void download(String url, File out) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(10000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream(); OutputStream os = new FileOutputStream(out)) {
                byte[] buf = new byte[16384];
                int n, total = 0;
                while ((n = in.read(buf)) > 0) {
                    total += n;
                    if (total > MAX_APK) throw new IOException("dosya çok büyük");
                    os.write(buf, 0, n);
                }
            }
        } finally {
            c.disconnect();
        }
    }

    private static void commit(Context app, File apk) throws IOException {
        PackageInstaller installer = app.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams params = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        params.setAppPackageName(app.getPackageName());
        if (Build.VERSION.SDK_INT >= 31) params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = installer.createSession(params);
        try (PackageInstaller.Session session = installer.openSession(id)) {
            try (InputStream in = new FileInputStream(apk); OutputStream os = session.openWrite("app", 0, apk.length())) {
                byte[] buf = new byte[65536];
                int n;
                while ((n = in.read(buf)) > 0) os.write(buf, 0, n);
                session.fsync(os);
            }
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            PendingIntent done = PendingIntent.getBroadcast(app, 3, new Intent(app, InstallReceiver.class), flags);
            session.commit(done.getIntentSender());
        } catch (IOException | RuntimeException e) {
            try { installer.abandonSession(id); } catch (Exception ignored) { }
            throw e;
        }
    }
}
