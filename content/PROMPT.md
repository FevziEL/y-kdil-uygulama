# Günlük paragraf üretimi (zamanlanmış görev talimatı)

Amaç: uygulamanın **her gün 3 yeni okuma paragrafı** göstermesi. Uygulama yalnızca tarihi gelmiş (`date <= bugün`) paragrafları gösterir; bu yüzden paragraflar önceden (en az 14 gün ileriye) yazılır ve `content/daily.json` dosyasına eklenir. Görevin: bu ön stoğu 14 gün ileride tut.

## Adımlar
1. Depoyu hazırla (`FevziEL/y-kdil-uygulama`, `main` dalı, push yetkisiyle) ve `git pull`.
2. `content/daily.json` içindeki en geç `date` değerini bul. Bugünden itibaren **14 gün ileriye** kadar eksik her gün için **3 paragraf** yaz (her gün için id: `dYYYYMMDD-1`, `-2`, `-3`). Eksik gün yoksa hiçbir şey yapma.
3. Her paragraf için `content/README.md` ve `content/daily.json`'daki örneklere uy:
   - 110–170 kelime özgün akademik İngilizce, YDS/YÖKDİL üslubu; Türkçe başlık; doğal Türkçe çeviri (`tr`); tam 4 soru (ana fikir, ayrıntı, NOT/kelime/zamir, çıkarım), 5 şık, tek doğru cevap.
   - Her günün 3 paragrafı farklı konuda; konular sağlık bilimleri ağırlıklı (günde en az 2 sağlık, 3. paragraf sağlık ya da `env/tech/eco/soc/psy`). **Son 60 günde işlenen başlıkları/konuları tekrarlama** (daily.json başlıklarına bak).
   - Olgular doğru ve genel doğrulanmış bilgi düzeyinde olmalı; emin olmadığın sayı/tarih yazma; telifli metin kopyalama.
   - **Şık uzunluğu dengesi:** doğru şık, çeldiricilerden sistematik olarak uzun olmasın (hedef: doğru şıkkın tek başına en uzun olduğu soru oranı ≤ %28). Çeldiriciler benzer uzunlukta ve makul olsun. Doğru cevap harfleri dengeli dağılsın (her harf ~%20).
4. Yeni kayıtları geçici bir JSON dosyasına yaz ve denetle:
   - `node tools/add-passage.js --dry-run yeni.json` (hatasız olmalı)
   - `node tools/length-bias.js yeni.json` (TOPLAM ≤ %28)
5. Kendi yazdığın soruları ikinci kez, **cevaplara bakmadan** çöz (başka bir yardımcı/ajan ya da cevapları gizleyerek) ve uyuşmayanları düzelt. Tek savunulabilir cevabı olmayan soruyu yeniden yaz.
6. `node tools/add-passage.js yeni.json` → `node tools/validate.js` → commit (`İçerik: günlük paragraflar YYYY-AA-GG…`) → `git push origin main`.

## Dikkat
- `daily.json`'a yalnızca ekleme yap; mevcut kayıtları değiştirme (yanlış bulursan düzelt ve commit mesajında belirt).
- Push başarısızsa 4 kez yeniden dene; hâlâ olmazsa sonucu raporla.
- Bu görev insan onayı olmadan yayına girer; kalite kontrolü (adım 5) atlanmamalı.
