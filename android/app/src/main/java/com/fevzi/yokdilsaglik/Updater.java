package com.fevzi.yokdilsaglik;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Web dosyalarını (APK'yı yeniden kurmadan) güncelleyen mantık.
 * Depodaki update.json her dosyanın SHA-256'sını listeler; hepsi doğrulanırsa "www_next" olarak hazırlanır,
 * bir sonraki açılışta (veya "Yenile" ile) kullanılır. Yarım/bozuk indirme asla uygulanmaz.
 */
final class Updater {
    private Updater() { }

    static final int MAX_FILE = 3 * 1024 * 1024;

    interface Fetcher { byte[] get(String url, int maxBytes) throws IOException; }

    static final class Manifest {
        int build, minApk;
        int apkCode;
        String version = "", apkUrl = "", notes = "";
        final Map<String, String> files = new LinkedHashMap<>();
    }

    static final class Result {
        final String state;   // "none" | "ready" | "apk"
        final Manifest manifest;
        Result(String state, Manifest manifest) { this.state = state; this.manifest = manifest; }
    }

    static boolean safePath(String p) {
        return p != null && p.length() <= 100 && p.matches("[A-Za-z0-9_][A-Za-z0-9_./-]*")
                && !p.contains("..") && !p.contains("//") && !p.endsWith("/");
    }

    static Manifest parse(String json) throws JSONException {
        JSONObject o = new JSONObject(json);
        Manifest m = new Manifest();
        m.build = o.getInt("build");
        m.version = o.optString("version", "");
        m.minApk = o.optInt("minApk", 0);
        m.apkCode = o.optInt("apkCode", 0);
        m.apkUrl = o.optString("apk", "");
        JSONArray n = o.optJSONArray("notes");
        if (n != null) {
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < n.length(); i++) sb.append(i > 0 ? "\n" : "").append("• ").append(n.getString(i));
            m.notes = sb.toString();
        }
        JSONObject f = o.getJSONObject("files");
        Iterator<String> it = f.keys();
        while (it.hasNext()) {
            String k = it.next();
            String h = f.getString(k).toLowerCase(Locale.ROOT);
            if (!safePath(k) || k.equals("update.json") || !h.matches("[0-9a-f]{64}")) throw new JSONException("geçersiz dosya girdisi: " + k);
            m.files.put(k, h);
        }
        if (m.files.isEmpty()) throw new JSONException("dosya listesi boş");
        return m;
    }

    static String sha256(byte[] data) throws IOException {
        try {
            byte[] d = MessageDigest.getInstance("SHA-256").digest(data);
            StringBuilder sb = new StringBuilder();
            for (byte b : d) sb.append(String.format(Locale.ROOT, "%02x", b));
            return sb.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            throw new IOException(e);
        }
    }

    static byte[] readAll(InputStream in, int max) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) {
            out.write(buf, 0, n);
            if (out.size() > max) throw new IOException("dosya çok büyük");
        }
        return out.toByteArray();
    }

    /** Bir klasördeki update.json'un derleme numarası; klasör yok/eksikse 0. */
    static int bundleBuild(File dir) {
        File f = new File(dir, "update.json");
        if (!f.isFile()) return 0;
        try (InputStream in = new FileInputStream(f)) {
            return parse(new String(readAll(in, 200 * 1024), StandardCharsets.UTF_8)).build;
        } catch (Exception e) {
            return 0;
        }
    }

    static Manifest readManifest(File dir) {
        try (InputStream in = new FileInputStream(new File(dir, "update.json"))) {
            return parse(new String(readAll(in, 200 * 1024), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;
        }
    }

    static void deleteTree(File f) {
        if (f == null || !f.exists()) return;
        File[] kids = f.listFiles();
        if (kids != null) for (File k : kids) deleteTree(k);
        //noinspection ResultOfMethodCallIgnored
        f.delete();
    }

    /** İnternetten (yalnızca https) en çok max bayt okur. */
    static byte[] httpGet(String url, int max) throws IOException {
        if (!url.startsWith("https://")) throw new IOException("yalnızca https");
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(8000);
        c.setReadTimeout(15000);
        c.setUseCaches(false);
        try {
            if (c.getResponseCode() != 200) throw new IOException("HTTP " + c.getResponseCode());
            try (InputStream in = c.getInputStream()) { return readAll(in, max); }
        } finally {
            c.disconnect();
        }
    }

    /**
     * Güncellemeyi denetler; yeni sürüm varsa dosyaları indirip doğrulayarak filesDir/www_next içine hazırlar.
     * @param currentBuild şu an çalışan içeriğin derleme numarası
     * @param apkCode      kurulu APK'nın versionCode'u
     */
    static Result run(String base, int currentBuild, int apkCode, File filesDir, Fetcher f) throws IOException {
        long t = System.currentTimeMillis();
        String raw = new String(f.get(base + "update.json?t=" + t, 200 * 1024), StandardCharsets.UTF_8);
        Manifest m;
        try { m = parse(raw); } catch (JSONException e) { throw new IOException("update.json geçersiz: " + e.getMessage()); }
        if (m.minApk > apkCode) return new Result("apk", m);
        if (m.build <= currentBuild) return new Result("none", m);
        File next = new File(filesDir, "www_next"), tmp = new File(filesDir, "www_tmp");
        if (bundleBuild(next) >= m.build) return new Result("ready", m);
        deleteTree(next);
        deleteTree(tmp);
        String root = tmp.getCanonicalPath() + File.separator;
        for (Map.Entry<String, String> e : m.files.entrySet()) {
            byte[] data = f.get(base + e.getKey() + "?t=" + t, MAX_FILE);
            if (!sha256(data).equals(e.getValue())) { deleteTree(tmp); throw new IOException("Doğrulama başarısız: " + e.getKey()); }
            File out = new File(tmp, e.getKey());
            if (!out.getCanonicalPath().startsWith(root)) { deleteTree(tmp); throw new IOException("geçersiz yol"); }
            File parent = out.getParentFile();
            if (parent != null && !parent.isDirectory() && !parent.mkdirs()) { deleteTree(tmp); throw new IOException("klasör oluşturulamadı"); }
            try (FileOutputStream os = new FileOutputStream(out)) { os.write(data); }
        }
        // update.json en son yazılır: varlığı, klasörün eksiksiz olduğunun işaretidir
        try (FileOutputStream os = new FileOutputStream(new File(tmp, "update.json"))) { os.write(raw.getBytes(StandardCharsets.UTF_8)); }
        if (!tmp.renameTo(next)) { deleteTree(tmp); throw new IOException("güncelleme hazırlanamadı"); }
        return new Result("ready", m);
    }
}
