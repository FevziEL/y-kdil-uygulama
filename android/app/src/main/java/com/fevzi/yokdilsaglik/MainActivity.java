package com.fevzi.yokdilsaglik;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.graphics.Color;
import android.view.View;
import android.speech.tts.TextToSpeech;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.atomic.AtomicBoolean;

/** Web uygulamasını bir WebView içinde gösterir; otomatik güncelleme, hatırlatma ve sesli telaffuz köprüsünü sağlar. */
public class MainActivity extends Activity {
    /** İçerik bu sanal adresten sunulur (internete gitmez). Adres sabit: kayıtlı veriler (localStorage) sürümler arasında korunur. */
    static final String HOST = "appassets.androidplatform.net";
    static final String START = "https://" + HOST + "/index.html";
    static final long AUTO_CHECK_MS = 6L * 60 * 60 * 1000;

    private WebView web;
    private SharedPreferences prefs;
    private TextToSpeech tts;
    private volatile boolean ttsReady;
    private volatile File activeDir;                 // null → APK içindeki dosyalar
    private int bundledBuild, currentBuild, versionCode;
    private String versionName = "";
    private boolean askedPermission;
    private final AtomicBoolean checking = new AtomicBoolean();
    private static WeakReference<MainActivity> current = new WeakReference<>(null);
    private final Handler handler = new Handler(Looper.getMainLooper());

    /* Bozuk güncelleme koruması: internetten gelen içerik açılışta "hazırım" demezse APK içindeki sürüme dönülür. */
    private final Runnable rollback = () -> {
        if (activeDir == null || web == null) return;
        prefs.edit().putInt("badBuild", currentBuild).apply();   // aynı sürüm yeniden indirilmez
        Updater.deleteTree(new File(getFilesDir(), "www"));
        Updater.deleteTree(new File(getFilesDir(), "www_next"));
        activeDir = null;
        currentBuild = bundledBuild;
        prefs.edit().putInt("curBuild", currentBuild).apply();
        web.clearCache(true);
        web.loadUrl(START);
    };

    private void armRollback() {
        handler.removeCallbacks(rollback);
        if (activeDir != null) handler.postDelayed(rollback, 20000);
    }

    static void installState(String state, String msg) {
        MainActivity a = current.get();
        if (a == null) return;
        try {
            a.js("window.onApkInstall&&window.onApkInstall(" + new JSONObject().put("state", state).put("msg", msg) + ")");
        } catch (Exception ignored) { }
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        current = new WeakReference<>(this);
        prefs = getSharedPreferences("app", MODE_PRIVATE);
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            versionCode = Build.VERSION.SDK_INT >= 28 ? (int) pi.getLongVersionCode() : pi.versionCode;
            versionName = pi.versionName == null ? "" : pi.versionName;
        } catch (Exception ignored) { }
        bundledBuild = readBundledBuild();
        selectContent();

        tts = new TextToSpeech(this, status -> {
            if (status == TextToSpeech.SUCCESS) {
                int r = tts.setLanguage(Locale.US);
                ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED;
            }
        });

        web = new WebView(this);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return HOST.equals(r.getUrl().getHost()) ? serve(r.getUrl()) : null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");   // bazı telefonlar .json dosyasını farklı türle gösteriyor
                try {
                    startActivityForResult(i, FILE_REQUEST);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }
        });
        web.loadUrl(START + hashFor(getIntent()));
        armRollback();
        Reminders.schedule(getApplicationContext(), false);
        UpdateAlarm.schedule(getApplicationContext());
    }

    private static final int FILE_REQUEST = 41;
    private ValueCallback<Uri[]> fileCallback;

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != FILE_REQUEST || fileCallback == null) return;
        fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        fileCallback = null;
    }

    /** Bildirime dokunulunca açılacak sayfa (yalnızca a-z ve / kabul edilir). */
    private static String hashFor(Intent i) {
        String go = i == null ? null : i.getStringExtra("go");
        return go != null && go.matches("[a-z/]{1,30}") ? "#/" + go : "";
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        String h = hashFor(intent);
        if (web != null && !h.isEmpty()) web.evaluateJavascript("location.hash='" + h + "'", null);
    }

    /* ---------- İçerik seçimi ve sunumu ---------- */
    private int readBundledBuild() {
        try (InputStream in = getAssets().open("www/update.json")) {
            return Updater.parse(new String(Updater.readAll(in, 200 * 1024), StandardCharsets.UTF_8)).build;
        } catch (Exception e) {
            return 0;
        }
    }

    /** Hazırlanmış güncelleme (www_next) varsa etkinleştirir; APK daha yeniyse eski güncellemeyi siler. */
    private void selectContent() {
        File base = getFilesDir();
        File ota = new File(base, "www"), next = new File(base, "www_next");
        int ob = Updater.bundleBuild(ota), nb = Updater.bundleBuild(next);
        if (nb > Math.max(ob, bundledBuild)) {
            Updater.deleteTree(ota);
            if (next.renameTo(ota)) ob = Updater.bundleBuild(ota);
        } else if (nb > 0) {
            Updater.deleteTree(next);   // eskimiş hazırlık
        }
        if (ob > bundledBuild) { activeDir = ota; currentBuild = ob; }
        else { activeDir = null; currentBuild = bundledBuild; Updater.deleteTree(ota); }
        prefs.edit().putInt("curBuild", currentBuild).apply();
    }

    private static final Map<String, String> MIME = new HashMap<>();
    static {
        MIME.put("html", "text/html");
        MIME.put("js", "application/javascript");
        MIME.put("css", "text/css");
        MIME.put("json", "application/json");
        MIME.put("svg", "image/svg+xml");
        MIME.put("png", "image/png");
    }

    private WebResourceResponse serve(Uri u) {
        String p = u.getPath();
        p = (p == null || p.equals("/")) ? "index.html" : p.substring(1);
        try {
            if (!Updater.safePath(p)) throw new IOException("yol geçersiz");
            InputStream in = null;
            File dir = activeDir;
            if (dir != null) {
                File f = new File(dir, p);
                if (f.isFile()) in = new FileInputStream(f);
            }
            if (in == null) in = getAssets().open("www/" + p);
            String ext = p.substring(p.lastIndexOf('.') + 1);
            String mime = MIME.containsKey(ext) ? MIME.get(ext) : "application/octet-stream";
            WebResourceResponse r = new WebResourceResponse(mime, "UTF-8", in);
            Map<String, String> h = new HashMap<>();
            h.put("Cache-Control", "no-store");
            r.setResponseHeaders(h);
            return r;
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
        }
    }

    private void js(final String code) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript(code, null); });
    }

    private void postUpdate(String state, Updater.Manifest m, String err) {
        try {
            JSONObject o = new JSONObject().put("state", state);
            if (m != null) {
                o.put("version", m.version).put("build", m.build).put("notes", m.notes);
                if (!m.apkUrl.isEmpty()) o.put("url", m.apkUrl);
            }
            if (err != null) o.put("msg", err);
            js("window.onNativeUpdate&&window.onNativeUpdate(" + o + ")");
        } catch (Exception ignored) { }
    }

    /* ---------- JavaScript köprüsü ---------- */
    class Bridge {
        @JavascriptInterface
        public String getInfo() {
            try {
                return new JSONObject().put("versionName", versionName).put("versionCode", versionCode)
                        .put("build", currentBuild).put("bundled", bundledBuild)
                        .put("source", activeDir != null ? "ota" : "apk")
                        .put("notifications", Notifier.allowed(getApplicationContext())).toString();
            } catch (Exception e) {
                return "{}";
            }
        }

        @JavascriptInterface
        public void checkUpdate(final boolean manual) {
            File next = new File(getFilesDir(), "www_next");
            if (!manual && Updater.bundleBuild(next) > currentBuild) {      // indirilmiş ama uygulanmamış sürüm var
                postUpdate("ready", Updater.readManifest(next), null);
                return;
            }
            if (!manual && System.currentTimeMillis() - prefs.getLong("lastCheck", 0) < AUTO_CHECK_MS) return;
            if (!checking.compareAndSet(false, true)) return;
            if (manual) postUpdate("checking", null, null);
            new Thread(() -> {
                try {
                    int skip = Math.max(currentBuild, prefs.getInt("badBuild", 0));
                    Updater.Result r = Updater.run(Config.BASE, skip, versionCode, getFilesDir(), Updater::httpGet);
                    prefs.edit().putLong("lastCheck", System.currentTimeMillis()).apply();
                    if (manual || "ready".equals(r.state) || "apk".equals(r.state)) postUpdate(r.state, r.manifest, null);
                } catch (Exception e) {
                    if (manual) postUpdate("error", null, e.getMessage() == null ? "bağlantı hatası" : e.getMessage());
                } finally {
                    checking.set(false);
                }
            }, "updater").start();
        }

        /** Hazırlanan güncellemeyi hemen uygular (sayfayı yeniler). */
        @JavascriptInterface
        public void applyUpdate() {
            runOnUiThread(() -> { selectContent(); web.clearCache(true); web.loadUrl(START); armRollback(); });
        }

        @JavascriptInterface
        public void setReminder(boolean on, int hour, int minute, String body, String activeDay) {
            prefs.edit().putBoolean("remind", on)
                    .putInt("hour", Math.max(0, Math.min(23, hour)))
                    .putInt("minute", Math.max(0, Math.min(59, minute)))
                    .putString("body", body == null ? "" : body)
                    .putString("activeDay", activeDay == null ? "" : activeDay).apply();
            Reminders.schedule(getApplicationContext(), false);
            if (on) askNotificationPermission();
        }

        /** Her güncellemede bildirim açık/kapalı. */
        @JavascriptInterface
        public void setUpdateNotify(boolean on) {
            prefs.edit().putBoolean("updNotify", on).apply();
            UpdateAlarm.schedule(getApplicationContext());
            if (on) askNotificationPermission();
        }

        @JavascriptInterface
        public void testNotification() {
            runOnUiThread(() -> {
                if (!Notifier.post(getApplicationContext(), Notifier.UPDATE_CHANNEL, 3, "Deneme bildirimi", "Güncelleme bildirimleri böyle gelecek.", "settings")) {
                    askedPermission = false;
                    askNotificationPermission();
                }
            });
        }

        private void askNotificationPermission() {
            if (Build.VERSION.SDK_INT >= 33 && !askedPermission
                    && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                askedPermission = true;
                runOnUiThread(() -> requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 7));
            }
        }

        /** Uygulama günlük paragrafları aldığında: bildirimin aynı paragrafı yeniden duyurmaması için. */
        @JavascriptInterface
        public void markDaily(String date) {
            if (date != null && date.compareTo(prefs.getString("lastDaily", "")) > 0) prefs.edit().putString("lastDaily", date).apply();
        }

        /** Ana ekran widget'ının göstereceği veriyi kaydeder ve widget'ı yeniler. */
        @JavascriptInterface
        public void setWidget(String word, String meaning, int due, int fresh) {
            prefs.edit().putString("widgetWord", word == null ? "" : word).putString("widgetMeaning", meaning == null ? "" : meaning)
                    .putInt("widgetDue", due).putInt("widgetNew", fresh).putString("widgetDay", WordWidget.today()).apply();
            WordWidget.refresh(getApplicationContext());
        }

        /** Metni (yedek) Android paylaşım penceresiyle gönderir. */
        @JavascriptInterface
        public void share(final String text) {
            if (text == null || text.isEmpty()) return;
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                try { startActivity(Intent.createChooser(i, "Yedeği paylaş")); } catch (Exception ignored) { }
            });
        }

        /** Web tarafı açılışı tamamladı: içerik sağlam. */
        @JavascriptInterface
        public void ready() {
            handler.removeCallbacks(rollback);
        }

        /** Yeni APK'yı indirip kurar. */
        @JavascriptInterface
        public void installUpdate(String url) {
            Installer.install(MainActivity.this, url, MainActivity::installState);
        }

        /** Durum ve gezinme çubuklarını uygulama temasına uydurur. */
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void setBars(final String color, final boolean light) {
            runOnUiThread(() -> {
                try {
                    int c = Color.parseColor(color);
                    getWindow().setStatusBarColor(c);
                    getWindow().setNavigationBarColor(c);
                    View d = getWindow().getDecorView();
                    int flags = d.getSystemUiVisibility();
                    int bits = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                    d.setSystemUiVisibility(light ? flags | bits : flags & ~bits);
                    web.setBackgroundColor(c);
                } catch (Exception ignored) { }
            });
        }

        /** Widget'ın uygulama açılmadan da her gün yeni kelime göstermesi için önümüzdeki günlerin listesi. */
        @JavascriptInterface
        public void setWidgetWords(String json) {
            if (json != null && json.length() < 20000) prefs.edit().putString("widgetWeek", json).apply();
        }

        @JavascriptInterface
        public void speak(String text) {
            if (!ttsReady || text == null || text.isEmpty()) return;
            int max = TextToSpeech.getMaxSpeechInputLength();
            int from = 0, mode = TextToSpeech.QUEUE_FLUSH;
            while (from < text.length()) {   // uzun metinler sınırı aşmayacak parçalarla sıraya eklenir
                int to = Math.min(text.length(), from + max);
                if (to < text.length()) {
                    int dot = text.lastIndexOf(". ", to - 1);
                    if (dot > from) to = dot + 1;
                }
                tts.speak(text.substring(from, to), mode, null, "yokdil");
                mode = TextToSpeech.QUEUE_ADD;
                from = to;
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacks(rollback);
        if (tts != null) { tts.stop(); tts.shutdown(); }
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
