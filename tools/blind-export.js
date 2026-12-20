#!/usr/bin/env node
/* Kördön doğrulama: sorular cevap/açıklama OLMADAN dışa aktarılır; bağımsız çözücünün cevapları anahtarla karşılaştırılır.
 *   node tools/blind-export.js <paketId> <çıktı.json>        (paketler: content/packs/<id>.js)
 *   node tools/blind-export.js --daily <dosya.json> <çıktı.json>
 *   node tools/blind-compare.js <anahtar kaynağı ...>  → blind-compare.js */
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const [a, b, c] = process.argv.slice(2);
const out = [], key = {};
if (a === "--base") {   // temel sorular: yalnızca belirtilen türler (virgülle) ve okuma setleri
  const win = {}; vm.createContext(win); win.window = win;
  vm.runInContext(fs.readFileSync(path.join(root, "js/data/questions.js"), "utf8"), win);
  const types = (b || "").split(",");
  types.forEach((type) => (win.QS_RAW[type] || []).forEach((q, i) => { const id = type + (i + 1); out.push({ id, type, q: q[0], o: q[1] }); key[id] = q[2]; }));
  if (types.includes("reading")) win.SETS_RAW.filter((x) => x.type === "reading").forEach((x) => x.qs.forEach((q, i) => { const id = x.id + "." + (i + 1); out.push({ id, type: "reading", passage: x.text, q: q[0], o: q[1] }); key[id] = q[2]; }));
  fs.writeFileSync(c, JSON.stringify(out, null, 1)); fs.writeFileSync(c.replace(/\.json$/, ".key.json"), JSON.stringify(key));
} else if (a === "--daily") {
  JSON.parse(fs.readFileSync(b, "utf8")).forEach((it) => it.qs.forEach((q, i) => {
    const id = it.id + "." + (i + 1); out.push({ id, passage: it.text, q: q[0], o: q[1] }); key[id] = q[2];
  }));
  fs.writeFileSync(c, JSON.stringify(out, null, 1)); fs.writeFileSync(c.replace(/\.json$/, ".key.json"), JSON.stringify(key));
} else {
  const win = {}; vm.createContext(win); win.window = win;
  vm.runInContext(fs.readFileSync(path.join(root, "content/packs", a + ".js"), "utf8"), win);
  const p = win.PACKS.find((x) => x.id === a);
  Object.keys(p.q || {}).forEach((type) => p.q[type].forEach((q, i) => { const id = `${a}.${type}${i + 1}`; out.push({ id, type, q: q[0], o: q[1] }); key[id] = q[2]; }));
  (p.sets || []).forEach((s) => s.qs.forEach((q, i) => { const id = `${s.id}.${i + 1}`; out.push({ id, type: s.type, passage: s.text, q: q[0], o: q[1] }); key[id] = q[2]; }));
  fs.writeFileSync(b, JSON.stringify(out, null, 1)); fs.writeFileSync(b.replace(/\.json$/, ".key.json"), JSON.stringify(key));
}
console.log(out.length + " soru dışa aktarıldı → " + (c || b));
