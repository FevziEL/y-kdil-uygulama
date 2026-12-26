#!/usr/bin/env node
/* update.json'u (uygulamanın otomatik güncelleme manifesti) üretir.
 *   node tools/release.js                      web dosyaları değiştiyse derleme numarasını artırıp update.json'u yazar
 *   node tools/release.js --note "Yeni özellik"  sürüm notu ekler (birden çok kez verilebilir)
 *   node tools/release.js --min-apk 2           native kod değiştiyse: bu sürümden eski APK'lar yeni APK ister
 *   node tools/release.js --check               update.json güncel mi? (değilse çıkış kodu 1)
 * Uygulama bu dosyadaki SHA-256 değerleriyle indirdiği dosyaları doğrular. */
const fs = require("fs"), path = require("path"), crypto = require("crypto");
const root = path.join(__dirname, "..");
const REPO = "FevziEL/y-kdil-uygulama";
const out = path.join(root, "update.json");

function walk(dir, acc) {
  for (const e of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
    const rel = dir + "/" + e.name;
    if (e.isDirectory()) walk(rel, acc); else acc.push(rel);
  }
  return acc;
}
const args = process.argv.slice(2);
const notes = [], minIdx = args.indexOf("--min-apk");
args.forEach((a, i) => { if (a === "--note" && args[i + 1]) notes.push(args[i + 1]); });
// sürüm notu uygulamadaki "Yenilikler" listesine de eklenir (dosya özetlerinden önce yazılmalı)
if (notes.length && !args.includes("--check")) {
  const log = path.join(root, "js/data/changelog.js"), src = fs.readFileSync(log, "utf8"), mark = "window.CHANGELOG = ";
  const at = src.indexOf(mark) + mark.length, rows = JSON.parse(src.slice(at).trim().replace(/;$/, ""));
  const build = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")).build + 1 : 1;
  rows.unshift({ build, date: new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Istanbul" }), notes });
  fs.writeFileSync(log, src.slice(0, at) + JSON.stringify(rows, null, 1) + ";\n");
}
const list = ["index.html", "manifest.json"].concat(walk("css", []), walk("js", []), walk("icons", [])).sort();
const files = {};
for (const f of list) files[f] = crypto.createHash("sha256").update(fs.readFileSync(path.join(root, f))).digest("hex");

const prev = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, "utf8")) : null;
// en güncel APK sürümü (uygulama kurulu olandan yeniyse "Güncelle" önerir)
const gradle = fs.readFileSync(path.join(root, "android/app/build.gradle"), "utf8");
const apkCode = +/versionCode\s+(\d+)/.exec(gradle)[1], apkName = /versionName\s+"([^"]+)"/.exec(gradle)[1];
const same = prev && prev.apkCode === apkCode && prev.apkName === apkName && JSON.stringify(prev.files) === JSON.stringify(files);

if (args.includes("--check")) {
  if (same) { console.log("update.json güncel (derleme " + prev.build + ")."); process.exit(0); }
  console.error("update.json güncel değil: node tools/release.js çalıştır."); process.exit(1);
}
const minApk = minIdx >= 0 ? parseInt(args[minIdx + 1], 10) : prev ? prev.minApk || 0 : 0;
if (same && minApk === (prev.minApk || 0) && !notes.length) { console.log("Değişiklik yok (derleme " + prev.build + ")."); process.exit(0); }

const build = prev ? prev.build + 1 : 1;
const doc = {
  build, version: "1.0." + build, minApk, apkCode, apkName,
  apk: `https://github.com/${REPO}/releases/download/latest/YokdilSaglik.apk`,
  notes: notes.length ? notes : (prev && prev.notes) || [],
  files
};
fs.writeFileSync(out, JSON.stringify(doc, null, 1) + "\n");
console.log(`update.json yazıldı: derleme ${build}, sürüm ${doc.version}, ${list.length} dosya, minApk ${minApk}.`);
