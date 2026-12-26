package com.fevzi.yokdilsaglik;

/** Güncelleme bildirimi kuralı (Android'e bağımlı değil, JVM'de denenebilir). */
final class UpdateRule {
    private UpdateRule() { }

    static final int NONE = 0, WEB = 1, APK = 2;

    /** Her yeni derleme bir kez duyurulur; yüklü ya da daha önce duyurulmuş derleme duyurulmaz. */
    static int decide(int build, int curBuild, int lastNotified, int minApk, int apkCode, int installedApk) {
        if (build <= lastNotified) return NONE;
        if (minApk > installedApk || apkCode > installedApk) return APK;
        return build > curBuild ? WEB : NONE;
    }
}
