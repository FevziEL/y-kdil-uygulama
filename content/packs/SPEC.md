# İçerik paketi biçimi (kelime + soru paketleri)

Her paket **tek bir dosyadır**: `content/packs/<paket-id>.js`. Biçim:

```js
(window.PACKS = window.PACKS || []).push({
  id: "p2",                         // dosya adıyla aynı, küçük harf/rakam
  vocab: [                          // isteğe bağlı
    [kelime, tür, "Türkçe anlam", "eş anlamlılar", "İngilizce örnek cümle", "örnek cümlenin Türkçesi", kategori, "zıt anlamlılar (isteğe bağlı)"],
  ],
  q: {                              // isteğe bağlı; tür → soru listesi
    vocab:    [[kök, [A,B,C,D,E], "B", "Türkçe açıklama", konu?], ...],
    grammar:  [[kök, [..5..], "C", "açıklama", konu, etiket], ...],   // etiket ZORUNLU
    sentence: [...], trans_en: [...], trans_tr: [...], paracomp: [...], odd: [...]
  },
  sets: [                           // isteğe bağlı; cloze ve okuma parçaları
    { id: "p2r1", type: "reading", topic: "h", title: "Türkçe başlık", text: "İngilizce paragraf…",
      tr: "Paragrafın doğal Türkçe çevirisi (yalnızca reading için)",
      qs: [[kök, [..5..], "B", "açıklama"], ... 4 soru] }
  ]
});
```

Önce `js/data/vocab.js`, `js/data/questions.js` ve `js/data/grammar.js` dosyalarını oku: biçim, üslup ve düzey orada. Aynı biçimi ve zorluğu koru.

## Ortak kurallar
- **Özgün yaz.** Gerçek YDS/YÖKDİL sorularını veya telifli metinleri kopyalama. Paragraflarda olgular doğru olmalı (sayı veriyorsan güvenilir bilgiye dayan: WHO/CDC düzeyi genel bilgi); emin olmadığın sayıyı yazma.
- Harf: doğru cevap `"A"`–`"E"`. **Doğru cevaplar A–E arasında dengeli dağılsın** (her harf ~%20; hiçbir harf pakette %30'u geçmesin).
- Her soruda **tek savunulabilir doğru cevap** olsun. Çeldiriciler makul ama kesin yanlış olsun. Kelime sorularında çeldirici doğru cevabın eş anlamlısı olmasın; dil bilgisi sorularında yalnızca bir şık dilbilgisel olarak doğru olsun.
- Açıklama Türkçe, kısa (1–2 cümle): neden doğru, ipucu nerede.
- Seçenekler 5 tane ve birbirinden farklı olmalı.
- Kök yazımı: boşluk `------` (6 tire). Vocab/grammar/sentence/paracomp köklerinde `------` bulunmalı. Cloze metninde boşluklar `(1) ------`, `(2) ------` … biçiminde olmalı ve sorulardaki sırayla eşleşmeli.
- `odd` (anlam bütünlüğü) kökü: `"Aşağıdaki cümlelerden hangisi parçanın anlam bütünlüğünü bozmaktadır?\n\nA. …\nB. …\nC. …\nD. …\nE. …"`, seçenekler `["A","B","C","D","E"]`.
- Konu (`konu`): `h` sağlık (varsayılan; ağırlık sağlık bilimleri), `a` akademik, `env`, `tech`, `eco`, `soc`, `psy`. Sağlık dışı konular toplamın yaklaşık %15–20'sini geçmesin.
- Tür: `n, v, adj, adv, prep, conj`; kategori: `h` sağlık, `a` akademik/genel, `env`, `tech`, `eco`, `soc`, `psy`.
- Kelime kimliği kelimenin kendisidir: **yinelenen kelime olmasın** (mevcut `vocab.js` ve diğer paketlerle). Denetim: `node tools/validate.js` (hataları düzelt, uyarıları gözden geçir).
- Dosya UTF-8; JS sözdizimi geçerli olmalı (`node tools/validate.js` bunu da denetler). Dize içinde çift tırnak kullanma; ‘…’ veya tek tırnak kullan.
- Tıbbi/bilimsel içerikte kesin olmayan bilgiyi iddia etme.
