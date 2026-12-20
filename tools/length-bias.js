#!/usr/bin/env node
/* Doğru şıkkın en uzun şık olma oranını ölçer (çok yüksekse "uzun şık = doğru" ipucu oluşur).
 *   node tools/length-bias.js            paketler (content/packs) ve temel sorular
 *   node tools/length-bias.js dosya.json  günlük paragraf taslağı */
const fs = require("fs"), path = require("path"), vm = require("vm");
const root = path.join(__dirname, "..");
const rows = {};
const add = (grp, q) => {
  const lens = q[1].map((o) => String(o).length), ans = "ABCDE".indexOf(q[2]);
  if (grp.includes("odd") || q[1].every((o) => /^[A-E]$/.test(o))) return;
  const r = rows[grp] || (rows[grp] = { n: 0, longest: 0 });
  r.n++; if (lens[ans] === Math.max(...lens) && lens.filter((l) => l === lens[ans]).length === 1) r.longest++;
};
const arg = process.argv[2];
if (arg) JSON.parse(fs.readFileSync(arg, "utf8")).forEach((it) => it.qs.forEach((q) => add(it.date || "x", q)));
else {
  const win = {}; vm.createContext(win); win.window = win;
  vm.runInContext(fs.readFileSync(path.join(root, "js/data/questions.js"), "utf8"), win);
  Object.keys(win.QS_RAW).forEach((t) => win.QS_RAW[t].forEach((q) => add("base." + t, q)));
  win.SETS_RAW.forEach((s) => s.qs.forEach((q) => add("base." + s.type, q)));
  fs.readdirSync(path.join(root, "content/packs")).filter((f) => /^[qv]\d+\.js$/.test(f)).forEach((f) => {
    const w = {}; vm.createContext(w); w.window = w; vm.runInContext(fs.readFileSync(path.join(root, "content/packs", f), "utf8"), w);
    (w.PACKS || []).forEach((p) => {
      Object.keys(p.q || {}).forEach((t) => p.q[t].forEach((q) => add(p.id + "." + t, q)));
      (p.sets || []).forEach((s) => s.qs.forEach((q) => add(p.id + "." + s.type, q)));
    });
  });
}
let tn = 0, tl = 0;
Object.keys(rows).sort().forEach((g) => { const r = rows[g]; tn += r.n; tl += r.longest; console.log(g.padEnd(18), String(r.n).padStart(4), "soru · doğru şık en uzun: %" + Math.round((100 * r.longest) / r.n)); });
console.log("TOPLAM".padEnd(18), String(tn).padStart(4), "soru · doğru şık en uzun: %" + Math.round((100 * tl) / tn) + "  (rastgele beklenti ≈ %20)");
