#!/usr/bin/env node
/* content/packs/*.js dosyalarını tek bir js/data/packs.js dosyasında birleştirir (uygulama bunu yükler). */
const fs = require("fs"), path = require("path");
const dir = path.join(__dirname, "../content/packs");
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^[a-z0-9_-]+\.js$/i.test(f)).sort() : [];
let out = "/* OTOMATİK ÜRETİLİR: node tools/build-packs.js — content/packs/*.js dosyalarından. Elle düzenleme. */\n";
for (const f of files) out += "\n/* ---- " + f + " ---- */\n" + fs.readFileSync(path.join(dir, f), "utf8").trim() + "\n";
fs.writeFileSync(path.join(__dirname, "../js/data/packs.js"), out);
console.log("packs.js: " + files.length + " paket (" + files.join(", ") + ")");
