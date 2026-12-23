#!/usr/bin/env node
/* Tüm içeriği denetler: kelimeler, sorular, gramer ve content/daily.json.
 * Kullanım: node tools/validate.js   (hata varsa çıkış kodu 1) */
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const win = {};
vm.createContext(win); win.window = win;
["vocab", "questions", "grammar"].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, "js/data", f + ".js"), "utf8"), win, { filename: f }));
const packDir = path.join(root, "content/packs");
const packErrors = [];
(fs.existsSync(packDir) ? fs.readdirSync(packDir).filter((f) => /^[a-z0-9_-]+\.js$/i.test(f)).sort() : []).forEach((f) => {
  try { vm.runInContext(fs.readFileSync(path.join(packDir, f), "utf8"), win, { filename: f }); }
  catch (e) { packErrors.push(`${f}: sözdizimi/çalışma hatası: ${e.message}`); }
});
const PACKS = win.PACKS || [];
const V = require(path.join(root, "js/validate.js"));

const errors = packErrors.slice();
const warns = [];
const bad = (m) => errors.push(m);
const warn = (m) => warns.push(m);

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

const checkVocab = (a, where) => {
  if (!Array.isArray(a) || (a.length !== 7 && a.length !== 8)) return bad(`${where}: 7 veya 8 alan olmalı (${a && a[0]})`);
  if (a.slice(0, 7).some((x, k) => typeof x !== "string" || (k !== 3 && k !== 5 && !x.trim()))) bad(`${where}: alanlar metin olmalı, kelime/tür/anlam/örnek/kategori boş olamaz (${a[0]})`);
  if (!a[4] || !/[A-Za-z]/.test(a[4])) bad(`${where}: örnek cümle eksik (${a[0]})`);
  const id = String(a[0]).toLowerCase();
  if (seen.has(id)) bad(`${where}: yinelenen kelime ${a[0]}`);
  seen.add(id);
  if (!cats.has(a[6])) bad(`${where}: bilinmeyen kategori ${a[6]} (${a[0]})`);
};
let packWords = 0;
PACKS.forEach((p) => (p.vocab || []).forEach((a, i) => { packWords++; checkVocab(a, `${p.id}.vocab#${i + 1}`); }));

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
const stemRule = { vocab: /------/, grammar: /------/, sentence: /------/, paracomp: /------/, odd: /A\. [\s\S]*E\. / };
const dist = {};
PACKS.forEach((p) => {
  if (!/^[a-z0-9]+$/.test(p.id || "")) bad(`paket id geçersiz: ${p.id}`);
  const letters = {};
  Object.keys(p.q || {}).forEach((type) => {
    if (!win.QTYPES[type] || type === "cloze" || type === "reading") return bad(`${p.id}: q içinde geçersiz tür ${type}`);
    p.q[type].forEach((q, i) => {
      const tag = `${p.id}.${type}${i + 1}`; nq++;
      checkQ(q, tag);
      if (stemRule[type] && !stemRule[type].test(q[0])) bad(`${tag}: kök biçimi ${type} için uygun değil`);
      if (q[4] && !win.TOPICS[q[4]]) bad(`${tag}: bilinmeyen konu ${q[4]}`);
      if (type === "grammar" && !tags.has(q[5])) bad(`${tag}: gramer etiketi geçersiz (${q[5]})`);
      letters[q[2]] = (letters[q[2]] || 0) + 1;
    });
  });
  (p.sets || []).forEach((st) => {
    if (!/^[a-z0-9]+$/.test(st.id || "")) bad(`${p.id}: set id geçersiz ${st.id}`);
    if (!["cloze", "reading"].includes(st.type)) bad(`${st.id}: set türü cloze/reading olmalı`);
    if (!st.title || !st.text || st.text.length < 60) bad(`${st.id}: başlık/metin eksik`);
    if (st.type === "reading" && (!st.tr || st.tr.length < 40)) warn(`${st.id}: Türkçe çeviri (tr) yok`);
    if (st.level === "makale" && !(st.source && st.source.cite && /^https:\/\/doi\.org\//.test(st.source.url) && /Lisans: CC(0| BY)/.test(st.source.note) && !/-N[CD]/.test(st.source.note))) bad(`${st.id}: makale alıntısında kaynak/lisans eksik`);
    if (st.type === "reading" && (st.qs || []).length < 3) bad(`${st.id}: okuma parçasında en az 3 soru olmalı`);
    (st.qs || []).forEach((q, i) => {
      nq++; checkQ(q, `${st.id}.${i + 1}`);
      if (st.type === "cloze" && !st.text.includes(`(${i + 1}) ------`)) bad(`${st.id}: metinde "(${i + 1}) ------" boşluğu yok`);
      letters[q[2]] = (letters[q[2]] || 0) + 1;
    });
  });
  const total = Object.values(letters).reduce((a, b) => a + b, 0);
  Object.keys(letters).forEach((l) => { if (total >= 20 && letters[l] / total > 0.32) warn(`${p.id}: cevap dağılımı dengesiz (${l}: %${Math.round((100 * letters[l]) / total)})`); });
  dist[p.id] = letters;
});
const allSetIds = new Set(win.SETS_RAW.map((x) => x.id));
PACKS.forEach((p) => (p.sets || []).forEach((st) => { if (allSetIds.has(st.id)) bad(`yinelenen set id: ${st.id}`); allSetIds.add(st.id); }));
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

// okuma antolojisi
let nAnth = 0;
const adir = path.join(root, "content/anthology");
if (fs.existsSync(adir)) {
  const ids = new Set();
  fs.readdirSync(adir).filter((f) => /^e\d.*\.json$/.test(f)).forEach((f) => {
    let e; try { e = JSON.parse(fs.readFileSync(path.join(adir, f), "utf8")); } catch (x) { return bad(`anthology/${f}: JSON okunamadı`); }
    if (!/^e\d{8}-[0-9a-z]+$/.test(e.id || "") || ids.has(e.id)) bad(`anthology/${f}: sürüm id geçersiz/yinelenen (${e.id})`);
    ids.add(e.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) bad(`${e.id}: date geçersiz`);
    (e.passages || []).forEach((p) => {
      const t = `${e.id}#${p.n}`;
      if (!p.title || !Array.isArray(p.paras) || !p.paras.length) return bad(`${t}: başlık/paragraf eksik`);
      if (!["C1", "C2"].includes(p.level)) bad(`${t}: düzey C1/C2 olmalı`);
      const bold = [...p.paras.join(" ").matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1].toLowerCase()), gl = (p.glossary || []).map((g) => g.t.toLowerCase());
      bold.forEach((b) => { if (!gl.includes(b)) bad(`${t}: kalın kelime sözlükçede yok: ${b}`); });
      gl.forEach((g) => { if (!bold.includes(g)) warn(`${t}: sözlükçe terimi metinde kalın değil: ${g}`); });
      (p.glossary || []).forEach((g) => { if (!g.t || !g.def) bad(`${t}: sözlükçe girdisi eksik (${g.t})`); });
      nAnth++;
    });
  });
  const trgFile = path.join(adir, "trg.json");
  if (fs.existsSync(trgFile)) { try { JSON.parse(fs.readFileSync(trgFile, "utf8")); } catch (x) { bad("anthology/trg.json okunamadı"); } }
}

// konu desteleri
let nDeck = 0;
{
  vm.runInContext(fs.readFileSync(path.join(root, "js/data/decks.js"), "utf8"), win, { filename: "decks" });
  const D = win.DECKS, known = new Set(win.VOCAB.concat(PACKS.flatMap((p) => p.vocab || [])).map((a) => a[0].toLowerCase()));
  const uniq = (name, L, len) => { const s = new Set(); L.forEach((a, i) => { nDeck++; if (a.length !== len) bad(`decks.${name}#${i + 1}: ${len} alan olmalı (${a[0]})`); if (s.has(a[0])) bad(`decks.${name}: yinelenen ${a[0]}`); s.add(a[0]); }); };
  uniq("pv", D.pv, 5); uniq("prep", D.prep, 6); uniq("conn", D.conn, 7);
  D.pv.forEach((a) => { if (a.some((x) => !x.trim())) bad(`decks.pv ${a[0]}: boş alan`); });
  D.prep.forEach((a) => {
    const m = a[2].match(/\{[^}]+\}/g) || [], d = a[4].split(" ");
    if (m.length !== 1) return bad(`decks.prep ${a[0]}: örnekte tek {edat} olmalı`);
    if (d.length !== 4 || new Set(d.concat(m[0].slice(1, -1))).size !== 5) bad(`decks.prep ${a[0]}: 4 farklı çeldirici olmalı`);
  });
  D.conn.forEach((a) => { if (!/\{[^}]+\}/.test(a[4]) || !"PCAD".includes(a[1])) bad(`decks.conn ${a[0]}: tür veya {işaret} hatalı`); });
  D.conn.forEach((a) => { const d = String(a[6]).split(";"); if (d.length !== 4 || new Set(d.concat(a[0])).size !== 5) bad(`decks.conn ${a[0]}: 4 farklı çeldirici olmalı`); });
  Object.values(D.exam).flat().forEach((w) => { if (!known.has(w.toLowerCase())) bad(`decks.exam: destede olmayan kelime ${w}`); });
}

// benzer denemeler
const mockDir = path.join(root, "content/mocks");
for (const f of fs.existsSync(mockDir) ? fs.readdirSync(mockDir).filter((x) => x.endsWith(".json")) : []) {
  const m = JSON.parse(fs.readFileSync(path.join(mockDir, f), "utf8"));
  (m.questions || []).forEach((q, i) => {
    const p = q.passage ? (m.passages || {})[q.passage] : null;
    if (q.no !== i + 1 || !q.q || !q.e || !q.section || !Array.isArray(q.o) || q.o.length !== 5 || new Set(q.o.map((o) => o.trim().toLowerCase())).size !== 5 || !/^[A-E]$/.test(q.a) || (q.passage && !(p && q.no >= p.first && q.no <= p.last))) bad(`${f} soru ${q.no}: hatalı kayıt`);
  });
  if ((m.questions || []).length !== 80) bad(`${f}: 80 soru olmalı`);
}

// bozuk bir JavaScript güncellemesi telefona gitmesin: tüm web dosyaları derlenebilmeli
const jsFiles = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? jsFiles(dir + "/" + e.name) : e.name.endsWith(".js") ? [dir + "/" + e.name] : []));
jsFiles("js").concat("sw.js").forEach((f) => {
  try { new vm.Script(fs.readFileSync(path.join(root, f), "utf8"), { filename: f }); } catch (e) { bad(`${f}: sözdizimi hatası: ${e.message}`); }
});

if (warns.length) console.warn("UYARILAR:\n - " + warns.join("\n - "));
if (errors.length) { console.error("HATALAR (" + errors.length + "):\n - " + errors.slice(0, 60).join("\n - ") + (errors.length > 60 ? "\n ... +" + (errors.length - 60) + " hata daha" : "")); process.exit(1); }
console.log(`Tamam: ${win.VOCAB.length + packWords} kelime (${packWords} paketlerde), ${nq} soru, ${PACKS.length} paket, ${win.GRAMMAR.length} gramer konusu, ${nd} günlük paragraf, ${nAnth} antoloji metni, ${nDeck} konu destesi ögesi.`);
