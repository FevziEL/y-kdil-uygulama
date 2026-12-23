#!/usr/bin/env node
/* content/packs/*.js dosyalarını tek bir js/data/packs.js dosyasında birleştirir (uygulama bunu yükler). */
const fs = require("fs"), path = require("path");
const dir = path.join(__dirname, "../content/packs");
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^[a-z0-9_-]+\.js$/i.test(f)).sort() : [];
let out = "/* OTOMATİK ÜRETİLİR: node tools/build-packs.js — content/packs/*.js dosyalarından. Elle düzenleme. */\n";
for (const f of files) out += "\n/* ---- " + f + " ---- */\n" + fs.readFileSync(path.join(dir, f), "utf8").trim() + "\n";
fs.writeFileSync(path.join(__dirname, "../js/data/packs.js"), out);
// Okuma antolojisi: content/anthology/e*.json (+ trg.json: Türkçe karşılıklar) → js/data/anthology.js
const adir = path.join(__dirname, "../content/anthology");
const eds = fs.existsSync(adir) ? fs.readdirSync(adir).filter((f) => /^e\d.*\.json$/.test(f)).map((f) => JSON.parse(fs.readFileSync(path.join(adir, f), "utf8"))) : [];
const trgFile = path.join(adir, "trg.json");
const trg = fs.existsSync(trgFile) ? JSON.parse(fs.readFileSync(trgFile, "utf8")) : {};
eds.sort((a, b) => (b.date + b.slot + b.id).localeCompare(a.date + a.slot + a.id));
eds.forEach((e) => e.passages.forEach((p) => p.glossary.forEach((g, i) => { const k = e.id + "#" + p.n + "#" + i; if (trg[k]) g.tr = trg[k]; })));
fs.writeFileSync(path.join(__dirname, "../js/data/anthology.js"), "/* OTOMATİK ÜRETİLİR: node tools/build-packs.js — content/anthology/*.json dosyalarından. Elle düzenleme. */\nwindow.ANTHOLOGY = " + JSON.stringify(eds) + ";\n");
// Benzer denemeler: content/mocks/*.json → js/data/mocks.js
const mdir = path.join(__dirname, "../content/mocks");
const mocks = fs.existsSync(mdir) ? fs.readdirSync(mdir).filter((f) => f.endsWith(".json")).sort().reverse().map((f) => JSON.parse(fs.readFileSync(path.join(mdir, f), "utf8"))) : [];
fs.writeFileSync(path.join(__dirname, "../js/data/mocks.js"), "/* OTOMATİK ÜRETİLİR: node tools/build-packs.js — content/mocks/*.json dosyalarından. Elle düzenleme. */\nwindow.MOCKS = " + JSON.stringify(mocks) + ";\n");
console.log("mocks.js: " + mocks.length + " deneme");
console.log("anthology.js: " + eds.length + " sürüm, " + eds.reduce((a, e) => a + e.passages.length, 0) + " metin");
console.log("packs.js: " + files.length + " paket (" + files.join(", ") + ")");
