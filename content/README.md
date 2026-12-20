# Günlük paragraflar (`content/daily.json`)

Uygulama bu dosyayı açılışta (en fazla 6 saatte bir) ve **Ayarlar → Şimdi güncelle** ile indirir.
Gelen her kayıt uygulamada doğrulanır; geçersiz kayıtlar sessizce atlanır. İndirilen paragraflar cihaza kaydedilir, internet olmasa da okunur.
Her gün bir paragraf öne çıkar: bugünün tarihli kaydı varsa o, yoksa yeni gelen, o da yoksa arşivden sıradaki.

## Yeni paragraf eklemek
1. `yeni.json` dosyasına kaydı yaz (aşağıdaki biçim; tek nesne veya dizi).
2. `node tools/add-passage.js yeni.json` — doğrular, `content/daily.json`'a ekler, tarihe göre sıralar.
3. Commit + push. (APK'yı yeniden derlemek gerekmez.)

## Kayıt biçimi
```json
{
  "id": "salt-hypertension",
  "date": "2026-12-19",
  "topic": "h",
  "title": "Tuz ve yüksek tansiyon",
  "text": "İngilizce paragraf (60-2500 karakter)…",
  "qs": [
    ["Soru kökü?", ["A şıkkı", "B şıkkı", "C şıkkı", "D şıkkı", "E şıkkı"], "B", "Türkçe kısa açıklama"]
  ]
}
```
- `id`: küçük harf/rakam/tire, benzersiz. Aynı `id` ile tekrar eklersen kayıt güncellenir.
- `topic`: `h` sağlık (varsayılan), `a` akademik, `env`, `tech`, `eco`, `soc`, `psy`.
- Her soruda tam 5 farklı seçenek, doğru cevap `A`–`E`, 1–6 soru.

## YDS/YÖKDİL tarzı yazım kuralları
- 100–180 kelime, akademik/nesnel üslup, sağlık bilimleri ağırlıklı (epidemiyoloji, klinik araştırma, beslenme, farmakoloji, halk sağlığı, hemşirelik, ruh sağlığı…).
- Gerçek bir metin kaynak alınacaksa **kendi cümlelerinle yeniden yaz** (özetle/yeniden ifade et); telifli metni kopyalama. Olguları doğrula; sayı verirken güvenilir kaynağa (WHO, CDC, hakemli dergi) dayan.
- Sınav kalıpları: bağlaçlar (however, whereas, albeit), edilgen yapılar, ilgi cümlecikleri, `it is estimated/believed that`, devrik yapılar, akademik kelimeler (alleviate, prevalence, susceptible…).
- 4 soru önerilir: (1) ana fikir, (2) ayrıntı, (3) “NOT mentioned/true” veya kelime anlamı, (4) çıkarım. Çeldiriciler makul olmalı; tek doğru cevap olmalı.
- Açıklama Türkçe ve kısa olmalı: doğru şıkkın neden doğru olduğu, metindeki dayanak cümle.

## Denetim
`node tools/validate.js` tüm içeriği (kelime, soru, gramer, günlük paragraflar) kontrol eder; `validate.yml` iş akışı her push'ta çalıştırır.
