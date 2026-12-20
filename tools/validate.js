#!/usr/bin/env node
/* Tüm içeriği denetler: kelimeler, sorular, gramer ve content/daily.json.
 * Kullanım: node tools/validate.js   (hata varsa çıkış kodu 1) */
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const win = {};
vm.createContext(win); win.window = win;
["vocab", "questions", "grammar"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, "js/data", f + ".js"), "utf8"), win, { filename: f }));
const V = require(path.join(root, "js/validate.js"));

const errors = [];
const bad = (m) => errors.push(m);

// kelimeler
const cats = new Set(["h", "a", "env", "tech", "eco", "soc", "psy"]);
const seen = new Set();
win.VOCAB.forEach((a, i) => {
  if (a.length !== 7) return bad(`vocab #${i + 1}: 7 alan olmalı (${a[0]})`);
  const id = a[0].toLowerCase();
  if (seen.has(id)) bad(`vocab: yinelenen kelime ${a[0]}`);
  seen.add(id);
  if (!a[2].trim()) bad(`vocab ${a[0]}: Türkçe anlam boş`);
  if (!cats.has(a[6])) bad(`vocab ${a[0]}: bilinmeyen kategori ${a[6]}`);
});

// sorular
const tags = new Set(win.GRAMMAR.map((g) => g.id));
const checkQ = (q, tag) => {
  if (typeof q[0] !== "string" || q[0].length < 3) bad(`${tag}: kök eksik`);
  if (!Array.isArray(q[1]) || q[1].length !== 5) return bad(`${tag}: 5 seçenek olmalı`);
  if (new Set(q[1].map((o) => String(o).trim().toLowerCase())).size !== 5) bad(`${tag}: yinelenen seçenek`);
  if (!/^[A-E]$/.test(q[2])) bad(`${tag}: cevap harfi geçersiz (${q[2]})`);
  if (!q[3] || q[3].length < 3) bad(`${tag}: açıklama eksik`);
};
let nq = 0;
Object.keys(win.QS_RAW).forEach((type) => {
  if (!win.QTYPES[type]) bad(`bilinmeyen soru türü ${type}`);
  win.QS_RAW[type].forEach((q, i) => {
    nq++; checkQ(q, `${type}${i + 1}`);
    if (q[4] && !win.TOPICS[q[4]]) bad(`${type}${i + 1}: bilinmeyen konu ${q[4]}`);
    if (type === "grammar" && !tags.has(q[5])) bad(`${type}${i + 1}: gramer etiketi geçersiz (${q[5]})`);
  });
});
win.SETS_RAW.forEach((s) => {
  s.qs.forEach((q, i) => {
    nq++; checkQ(q, `${s.id}.${i + 1}`);
    if (s.type === "cloze" && !s.text.includes(`(${i + 1}) ------`)) bad(`${s.id}: metinde "(${i + 1}) ------" boşluğu yok`);
  });
});

// günlük içerik
let nd = 0;
const dailyPath = path.join(root, "content/daily.json");
if (fs.existsSync(dailyPath)) {
  let j;
  try { j = JSON.parse(fs.readFileSync(dailyPath, "utf8")); } catch (e) { bad("content/daily.json okunamadı: " + e.message); }
  if (j) {
    if (!Array.isArray(j.items)) bad("content/daily.json: items dizisi yok");
    else {
      const ids = new Set();
      j.items.forEach((it) => {
        const errs = [];
        if (!V.item(it, errs)) errs.forEach(bad);
        if (ids.has(it.id)) bad(`daily: yinelenen id ${it.id}`);
        ids.add(it.id); nd++;
      });
    }
  }
}

if (errors.length) { console.error("HATALAR:\n - " + errors.join("\n - ")); process.exit(1); }
console.log(`Tamam: ${win.VOCAB.length} kelime, ${nq} soru, ${win.GRAMMAR.length} gramer konusu, ${nd} günlük paragraf.`);
