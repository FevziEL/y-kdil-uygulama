#!/usr/bin/env node
/* Yeni günlük paragrafı content/daily.json'a ekler (doğrular, yineleneni günceller, tarihe göre sıralar).
 * Kullanım: node tools/add-passage.js yeni.json
 * yeni.json: tek bir kayıt (nesne) veya kayıt dizisi. Biçim için content/README.md'ye bak. */
const fs = require("fs"), path = require("path");
const V = require("../js/validate.js");
const argv = process.argv.slice(2), dry = argv.includes("--dry-run"), file = argv.find((a) => !a.startsWith("--"));
if (!file) { console.error("Kullanım: node tools/add-passage.js [--dry-run] yeni.json"); process.exit(2); }
const incoming = [].concat(JSON.parse(fs.readFileSync(file, "utf8")));
const dest = path.join(__dirname, "../content/daily.json");
const doc = fs.existsSync(dest) ? JSON.parse(fs.readFileSync(dest, "utf8")) : { v: 1, items: [] };
const byId = new Map(doc.items.map((i) => [i.id, i]));
let n = 0;
for (const raw of incoming) {
  const errs = [], v = V.item(raw, errs);
  if (!v) { console.error("Reddedildi:\n - " + errs.join("\n - ")); process.exit(1); }
  byId.set(v.id, v); n++;
}
if (dry) { console.log(n + " kayıt geçerli (deneme kipi, dosya değiştirilmedi)."); process.exit(0); }
doc.v = 1;
doc.items = [...byId.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 400);
doc.updated = doc.items[0] ? doc.items[0].date : "";
fs.writeFileSync(dest, JSON.stringify(doc, null, 1) + "\n");
console.log(`${n} kayıt eklendi/güncellendi. Toplam: ${doc.items.length}`);
