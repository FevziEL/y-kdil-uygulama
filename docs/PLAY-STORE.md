# Play Store'a hazırlık (isteğe bağlı)

Kişisel kullanım için gerekmez; APK'yı doğrudan kurabilirsin. Mağazaya koymak istersen:

1. **Google Play Console hesabı** aç (tek seferlik kayıt ücreti vardır).
2. **Kendi imza anahtarını üret** (depodaki `android/debug.keystore` yalnızca kişisel kullanım içindir, herkese açıktır):
   `keytool -genkeypair -v -keystore yokdil-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000`
   Anahtarı ve parolayı **depoya koyma**; GitHub Secrets'a base64 olarak ekle (`KEYSTORE_B64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`).
3. `android/app/build.gradle` içindeki `signingConfigs.shared` değerlerini ortam değişkenlerinden okuyacak şekilde değiştir ve `./gradlew bundleRelease` ile **AAB** üret (Play, APK yerine AAB ister).
4. `applicationId` (`com.fevzi.yokdilsaglik`) mağazada benzersiz olmalı; sonradan değiştirilemez.
5. **Gizlilik politikası** yaz ve bir adreste yayınla. Uygulama kişisel veri toplamaz: ilerleme yalnızca cihazdadır; internet yalnızca güncelleme/günlük paragraf için GitHub'dan dosya indirmek içindir. "Veri güvenliği" formunu buna göre doldur.
6. Mağaza görselleri: 512×512 ikon (`icons/icon-512.png`), en az 2 ekran görüntüsü, 1024×500 öne çıkan görsel.
7. `targetSdk` Play'in güncel şartını karşılamalı (şu an 34; mağaza yıllık olarak yükseltmeni isteyebilir).
8. **Güncelleme çakışması:** Mağaza sürümüyle OTA (internetten web dosyası) güncellemesi birlikte çalışır; ancak Play politikası yürütülebilir kodu indirmeyi kısıtlar. Bu uygulama yalnızca HTML/JS/veri dosyalarını WebView içinde günceller (native kod değil); yine de politikayı gönderim öncesi kontrol et.
