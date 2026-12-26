# YÖKDİL Sağlık

YÖKDİL / YDS **Sağlık bilimleri** için Türkçe arayüzlü, çevrimdışı çalışan İngilizce çalışma uygulaması (Android + tarayıcı/PWA). Arada sağlık dışı konular da (çevre, teknoloji, ekonomi, toplum, psikoloji) gelir; oranı Ayarlar'dan seçilir.

## 2.2 ile gelenler
- **Çıkmış sorular:** kendi sınav dosyanı (.json) yükle; her soruda sınav adı ve soru numarası yazar; sınav modu, bölüm ve metin bazında çalışma. ÖSYM soruları telifli olduğu için **bu depoda yer almaz**; içerik yalnızca cihazında açık hâle gelir. Güncellemeyle yalnızca şifreli kişisel paket (`js/data/vault.js`, AES-256-GCM) gelir; kodu olmayan okuyamaz
- **ÖSYM örnek soruları:** 2020–2025 sağlık sınavlarından ÖSYM’nin yayımladığı %10’luk örnekler de şifreli kişisel pakettedir; depoda düz metin yoktur
- **Benzer denemeler:** YÖKDİL Sağlık ve YDS soru türleri ve sırasıyla, baştan yazılmış 2 × 80 soru (`content/mocks/`); gerçek sınav sorusu değildir
- **Uzun makale okumaları:** açık lisanslı (CC BY) PubMed Central makalelerinden alıntılar; her birinde kaynak, DOI ve lisans
- Dosya seçme ve uzun metni sesli okuma için APK 2.2.0 gerekir (uygulama içinden güncellenir); eski APK'da sınav dosyasının metni yapıştırılabilir

## 2.1 ile gelenler (internetten güncellenir, yeni APK gerekmez)
- **Konu desteleri:** Phrasal Verb (115), Preposition (92), Bağlaç (88), Eş anlamlılar, Sınav kelimeleri; her birinde kart, test ve arama
- **Sınav kelimeleri:** 2026 Mart YÖKDİL Sağlık ve 2026 Kasım YDS sınavlarında geçen kelimeler (ÖSYM soruları kopyalanmadı)
- **Zor parçalar:** 10 okuma parçası (Türkçe çevirili), 4 cloze ve 69 yeni özgün soru
- Phrasal verb anlam ve karşılıkları ydstime.com / bolkelime.com “115 Phrasal Verb” listesindendir
- Desteler `js/data/decks.js` dosyasındadır; kelime ve sorular `content/packs/z1.js` içindedir

## 2.0 ile gelenler
- **Yeni arayüz:** ana sayfa, alt menü, ikonlar; yarım kalan sınav/testi sürdürme, son kart puanını geri alma
- **7 tema** (Otomatik, Açık, Sepya, Gece, AMOLED siyah, Lacivert, Orman) ve 5 vurgu rengi
- **Metin boyutu:** uygulama yazısı ve okuma metni ayrı ayrı; okuma ekranlarında **iki parmakla yakınlaştırma**, satır aralığı, serif yazı tipi, odak modu
- **Uygulama içinden APK güncelleme** (ilk seferde "bu kaynaktan yükleme" izni istenir; Android 12+ sonrakileri çoğunlukla sormadan kurabilir)
- **Bozuk güncelleme koruması:** internetten gelen sürüm açılışta "hazırım" demezse APK içindeki sürüme dönülür

### Yeni APK yayınlarken
`android/app/build.gradle` içinde `versionCode`/`versionName` artır, `node tools/release.js --note "…"` çalıştır ve push et. Uygulama `update.json` içindeki `apkCode` değerini görüp "Güncelle" önerir.

## Özellikler
- **Kelime kartları** (1.300+ kelime: anatomi/fizyoloji, hastalıklar, ilaç/halk sağlığı/araştırma, akademik çekirdek, fiil+edat kalıpları, tıbbi kök/ek, sağlık dışı konular): aralıklı tekrar (1-2-4-8-16-32 gün), eş/zıt anlamlar, örnek cümle + çeviri, sesli telaffuz
  - kart yönü: İng→Tr, Tr→İng, **cümlede boşluk** ya da karışık; isteğe bağlı **yazarak cevaplama**; sık unutulan kartlar **"zor kart"** olarak işaretlenir (ipucu + kısa aralık)
  - kendi kelimeni ekleme; okurken tanımadığın kelimeye dokunup karta ekleme (+ Tureng bağlantısı)
- **Soru bankası** (500+ özgün soru, her birinde Türkçe açıklama): kelime, dil bilgisi (12 konu), cümle tamamlama, İng↔Türk çeviri, paragraf tamamlama, anlam bütünlüğü, cloze, okuma
- **Deneme sınavı:** 20 / 40 soru ve **tam deneme (80 soru, 180 dk)**; soru başına süre analizi; yanlışlarım listesi; otomatik kelime testi
- **Akıllı plan:** "Bugünün planı" zayıf konuna göre kendini kurar; **sınav tarihi** girince günlük kart/soru hedefi hesaplanır
- **İstatistik:** haftalık karşılaştırma, rozetler, **dil bilgisi konu haritası**, tür bazında başarı ve süre, okuma hızı; seri (haftada 1 joker gün)
- **Okuma antolojisi:** EPUB'lardan içe aktarılan uzun (~350 kelime) C1/C2 akademik metinler (6 sürüm, 60 metin); kalın anahtar terimlere dokununca İng-İng tanım + eş anlamlı + Türkçe karşılık; her metne sözlükçe, "terimleri sına" testi, terimleri kartlara ekleme, okundu/okuma hızı
- **Okuma:** Türkçe çeviriyi aç/kapat, metni dinleme, okuma hızı ölçümü, **günde 3 yeni paragraf** (aşağıda)
- **Hata bildir:** soruda hata görürsen tek dokunuşla işaretle, Ayarlar'dan GitHub'a gönder
- Yazı boyutu, koyu tema, yedek (kopyala/paylaş/geri yükle), ana ekran **widget'ı** (günün kelimesi)

## Günlük paragraf güncellemesi (günde 3 okuma)
Uygulama `content/daily.json` dosyasını açılışta (6 saatte bir) ve **Ayarlar → Şimdi güncelle** ile indirir; doğrular ve cihaza kaydeder. Yeni paragraf eklemek için bkz. [`content/README.md`](content/README.md) — APK'yı yeniden derlemek gerekmez.
Adres `js/config.js` içindedir (depo herkese açık olmalı; özel depoda raw dosyalar 404 döner, uygulama bu durumda normal çalışmaya devam eder).

## Otomatik güncelleme ve bildirimler (Android)
- **Uygulama kendini günceller:** Açılışta (6 saatte bir) ve **Ayarlar → Güncellemeleri denetle** ile depodaki `update.json` okunur. Değişen web dosyaları indirilir, her biri SHA-256 ile doğrulanır, **Yenile**'ye dokununca (ya da bir sonraki açılışta) devreye girer. APK'yı yeniden kurmaya gerek yoktur. Yarım/bozuk indirme asla uygulanmaz.
- `main`'e web dosyası (`js/ css/ index.html icons/`) push edince `release-manifest.yml` `update.json`'u otomatik yeniler (el ile: `node tools/release.js --note "Ne değişti"`).
- Yalnızca **native kod** (Java, manifest) değişirse yeni APK gerekir: `android/app/build.gradle` içindeki `versionCode`'u artır ve `node tools/release.js --min-apk <yeni versionCode>` çalıştır. Eski APK'lı kullanıcılar uygulamada "Yeni APK'yı indir" çubuğu görür.
- **Bildirimler** (Ayarlar'dan açılıp kapatılır): günlük çalışma hatırlatması (saat seçilir; bugün zaten çalıştıysan gelmez) ve yeni günlük paragraf. **Her güncellemede** ayrıca bildirim gelir (2.3.0+): uygulama yaklaşık 3 saatte bir `update.json`a bakar; Ayarlar'dan deneme bildirimi gönderilebilir. Android 13+'ta ilk açılışta izin sorulur. Telefon yeniden başlayınca alarm kendiliğinden yeniden kurulur.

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
- `node tools/validate.js` — tüm içeriği denetler (CI'da da çalışır); `node tools/build-packs.js` — `content/packs/*.js` → `js/data/packs.js`
- `node tools/length-bias.js` — "doğru şık hep en uzun" ipucunu ölçer; `node tools/blind-export.js` + `blind-compare.js` — soruları cevapsız dışa aktarıp bağımsız çözücünün cevaplarını anahtarla karşılaştırma
- `python3 tools/import-epub.py *.epub` — YDS/YÖKDİL okuma antolojisi EPUB'larını `content/anthology/e*.json`'a çevirir (sonra `node tools/build-packs.js`); `content/anthology/trg.json` terimlerin Türkçe karşılıklarıdır (kimlik: `sürüm#metin#sıra`)
- İçerik paketi biçimi: `content/packs/SPEC.md`; günlük paragraf üretim talimatı: `content/PROMPT.md`; Play Store: `docs/PLAY-STORE.md`
- `node tests/smoke.js [ekran-görüntüsü-klasörü]` — Playwright ile uçtan uca test
- Veri dosyaları: `js/data/vocab.js`, `questions.js`, `grammar.js`. **Kimlikler sıraya bağlıdır: yeni kelime/soruları listenin SONUNA ekle.**
- Sorular özgündür; gerçek sınav sorusu değildir.
