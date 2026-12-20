# YÖKDİL Sağlık

YÖKDİL / YDS **Sağlık bilimleri** için Türkçe arayüzlü, çevrimdışı çalışan İngilizce çalışma uygulaması (Android + tarayıcı/PWA). Arada sağlık dışı konular da (çevre, teknoloji, ekonomi, toplum, psikoloji) gelir; oranı Ayarlar'dan seçilir.

## Özellikler
- **Kelime kartları** (308 kelime: sağlık, akademik, diğer konular): aralıklı tekrar (1-2-4-8-16-32 gün), eş anlamlılar, örnek cümle + çeviri, sesli telaffuz, kendi kelimeni ekleme, kelime listesi ve arama
- **Soru bankası** (121 özgün soru): kelime, dil bilgisi, cümle tamamlama, İng↔Türk çeviri, paragraf tamamlama, anlam bütünlüğü, cloze, okuma parçaları; her soruda Türkçe açıklama
- **Otomatik kelime testi** (kartlardan üretilir), **yanlışlarım** listesi, **süreli deneme sınavı** (20/40 soru)
- **Gramer özetleri**: 12 konu (zamanlar, edilgen, koşul, ilgi cümlecikleri, bağlaçlar, devrik yapı…) + konuya özel sorular
- **Okuma**: metindeki kelimelere dokununca anlam; metni sesli dinleme
- **Günlük paragraflar**: internetten gelen yeni/arşiv YDS-YÖKDİL tarzı sağlık paragrafları + soruları (aşağıda)
- Günlük hedef, seri, istatistikler, koyu tema, yedekleme/geri yükleme (tüm veri cihazda)

## Günlük paragraf güncellemesi
Uygulama `content/daily.json` dosyasını açılışta (6 saatte bir) ve **Ayarlar → Şimdi güncelle** ile indirir; doğrular ve cihaza kaydeder. Yeni paragraf eklemek için bkz. [`content/README.md`](content/README.md) — APK'yı yeniden derlemek gerekmez.
Adres `js/config.js` içindedir (depo herkese açık olmalı; özel depoda raw dosyalar 404 döner, uygulama bu durumda normal çalışmaya devam eder).

## Otomatik güncelleme ve bildirimler (Android)
- **Uygulama kendini günceller:** Açılışta (6 saatte bir) ve **Ayarlar → Güncellemeleri denetle** ile depodaki `update.json` okunur. Değişen web dosyaları indirilir, her biri SHA-256 ile doğrulanır, **Yenile**'ye dokununca (ya da bir sonraki açılışta) devreye girer. APK'yı yeniden kurmaya gerek yoktur. Yarım/bozuk indirme asla uygulanmaz.
- `main`'e web dosyası (`js/ css/ index.html icons/`) push edince `release-manifest.yml` `update.json`'u otomatik yeniler (el ile: `node tools/release.js --note "Ne değişti"`).
- Yalnızca **native kod** (Java, manifest) değişirse yeni APK gerekir: `android/app/build.gradle` içindeki `versionCode`'u artır ve `node tools/release.js --min-apk <yeni versionCode>` çalıştır. Eski APK'lı kullanıcılar uygulamada "Yeni APK'yı indir" çubuğu görür.
- **Bildirimler** (Ayarlar'dan açılıp kapatılır, saat seçilir): günlük çalışma hatırlatması (bugün zaten çalıştıysan gelmez), yeni günlük paragraf, uygulama güncellemesi. Android 13+'ta ilk açılışta izin sorulur. Telefon yeniden başlayınca alarm kendiliğinden yeniden kurulur.

## Android APK
GitHub Actions (`Build APK`) her `main` push'unda APK'yı derler ve **Releases → "Son sürüm (APK)"** altına `YokdilSaglik.apk` olarak koyar. Telefonda indirip kur ("bilinmeyen kaynaklardan yükleme" izni gerekir).
Yerelde derlemek için: JDK 17 + Android SDK (platform 34), sonra
```
cd android && ./gradlew assembleRelease     # çıktı: app/build/outputs/apk/release/app-release.apk
```
APK'lar `android/debug.keystore` ile imzalanır; böylece yeni sürümler eskisinin üzerine (verini kaybetmeden) kurulur. Bu kişisel kullanım içindir; Play Store için kendi anahtarını üret.

## Tarayıcıda çalıştırma
```
python3 -m http.server 8000      # sonra http://localhost:8000
```
`pages.yml` iş akışı uygulamayı GitHub Pages'e yayınlar (Settings → Pages → Source: GitHub Actions); telefonda "Ana ekrana ekle" ile de kurulur.

## Geliştirme
- `node tools/validate.js` — tüm içeriği denetler (CI'da da çalışır)
- `node tests/smoke.js [ekran-görüntüsü-klasörü]` — Playwright ile uçtan uca test
- Veri dosyaları: `js/data/vocab.js`, `questions.js`, `grammar.js`. **Kimlikler sıraya bağlıdır: yeni kelime/soruları listenin SONUNA ekle.**
- Sorular özgündür; gerçek sınav sorusu değildir.
