#!/usr/bin/env node
/* Kördön çözücünün cevaplarını anahtarla karşılaştırır. Kullanım: node tools/blind-compare.js <x.key.json> <x.answers.json> */
const fs = require("fs");
const key = JSON.parse(fs.readFileSync(process.argv[2], "utf8")), ans = JSON.parse(fs.readFileSync(process.argv[3], "utf8"));
const got = {}; ans.forEach((r) => { got[r.id] = r; });
let ok = 0, miss = [], diff = [], weak = [];
Object.keys(key).forEach((id) => {
  const r = got[id];
  if (!r) return miss.push(id);
  if (r.answer === key[id]) { ok++; if (r.confidence === "low" || r.ambiguous) weak.push(id + " (" + (r.note || "belirsiz") + ")"); }
  else diff.push({ id, anahtar: key[id], cozucu: r.answer, guven: r.confidence, not: r.note || "" });
});
console.log(`Eşleşen: ${ok}/${Object.keys(key).length} · uyuşmayan: ${diff.length} · cevapsız: ${miss.length} · zayıf (eşleşse de belirsiz): ${weak.length}`);
diff.forEach((d) => console.log("  ✖ " + d.id + "  anahtar=" + d.anahtar + " çözücü=" + d.cozucu + " (" + d.guven + ") " + d.not));
if (miss.length) console.log("  cevapsız: " + miss.join(", "));
weak.forEach((w) => console.log("  ? " + w));
