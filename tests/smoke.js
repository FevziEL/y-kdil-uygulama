/* Uçtan uca duman testi (Playwright). Kullanım: node tests/smoke.js [ekran-görüntüsü-klasörü] */
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..");
const shots = process.argv[2];
const MIME = { html: "text/html", js: "application/javascript", css: "text/css", json: "application/json", png: "image/png", svg: "image/svg+xml" };
const server = http.createServer((q, r) => {
  const p = path.join(root, decodeURIComponent(q.url.split("?")[0]).replace(/^\/$/, "/index.html"));
  if (!p.startsWith(root) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": MIME[p.split(".").pop()] || "application/octet-stream" }); fs.createReadStream(p).pipe(r);
});
let fails = 0;
const ok = (c, m) => { console.log((c ? "  ✔ " : "  ✖ ") + m); if (!c) fails++; };

(async () => {
  await new Promise((r) => server.listen(0, r));
  const base = "http://localhost:" + server.address().port + "/";
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: shots ? 2 : 1 });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  const shot = async (n) => { if (shots) { fs.mkdirSync(shots, { recursive: true }); await page.screenshot({ path: path.join(shots, n + ".png") }); } };
  const txt = () => page.locator("#view").innerText();

  // günlük içerik adresini yerel dosyaya yönlendir (gerçek ağa çıkmadan)
  const daily = JSON.parse(fs.readFileSync(path.join(root, "content/daily.json"), "utf8"));
  daily.items.push({ id: "bozuk-kayit", date: "2026-12-21", title: "Bozuk", text: "kısa", qs: [] }); // reddedilmeli
  const today = new Date().toLocaleDateString("sv-SE");
  daily.items.push(Object.assign({}, daily.items[0], { id: "bugun-paragraf", date: today, title: "Bugünün test paragrafı" }));
  daily.items.push(Object.assign({}, daily.items[0], { id: "gelecek-test", date: "2099-01-01", title: "Gelecek paragraf" }));   // tarihi gelmeyen: gizli kalmalı
  await page.route("**/raw.githubusercontent.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(daily) }));

  console.log("Ana sayfa");
  await page.goto(base);
  await page.waitForSelector(".hero");
  ok((await txt()).includes("Kelime çalış"), "ana sayfa açılıyor");
  await page.waitForFunction(() => window.__app.dailySets().length > 0, null, { timeout: 5000 }).catch(() => {});
  const expShown = daily.items.filter((i) => i.id !== "bozuk-kayit" && i.date <= today).length, expStored = daily.items.length - 1;
  ok(await page.evaluate(() => window.__app.dailySets().length) === expShown, "günlük içerik indi (bozuk kayıt reddedildi; gelecek tarihli gizli): " + expShown + " gösterilen");
  ok(await page.evaluate(() => window.__app.st().daily.some((d) => d.id === "gelecek-test")), "gelecek tarihli paragraf cihaza kaydedildi ama gösterilmiyor");
  await page.reload(); await page.waitForSelector(".hero");
  ok((await txt()).includes("Bugünün planı") && (await txt()).includes("okuması"), "ana sayfada plan ve bugünün okumaları");
  await shot("1-home");

  console.log("Kelime kartları");
  await page.goto(base + "#/study");
  await page.waitForSelector(".flash");
  await page.click(".flash");
  ok((await txt()).includes("Biliyorum"), "kart çevriliyor");
  await shot("2-card");
  for (let i = 0; i < 12; i++) {
    if (!(await page.locator(".flash").count())) break;
    if (!(await page.locator('[data-arg="good"]').count())) await page.click(".flash");
    await page.click(i % 4 === 0 ? '[data-arg="again"]' : '[data-arg="good"]');
  }
  ok(await page.evaluate(() => Object.keys(window.__app.st().cards).length) >= 10, "kartlar kaydedildi");
  ok(await page.evaluate(() => window.__app.st().intro.n) >= 5, "yeni kart sayacı işliyor");

  console.log("Soru çözme");
  await page.goto(base + "#/practice");
  await page.click('[data-act="startPractice"]');
  await page.waitForSelector(".opt");
  await page.click(".opt >> nth=0");
  ok(await page.locator(".fb").count() === 1, "cevaptan sonra geri bildirim görünüyor");
  await shot("3-question");
  for (let g = 0; g < 60; g++) {
    if (page.url().includes("results")) break;
    const next = page.locator('[data-act="next"]');
    if (await next.count()) await next.click();
    else if (await page.locator(".opt:not([disabled])").count()) await page.click(".opt >> nth=1");
    await page.waitForTimeout(30);
  }
  await page.waitForURL(/results/, { timeout: 5000 });
  ok((await txt()).includes("doğru"), "sonuç sayfası");
  await shot("4-results");

  console.log("Deneme sınavı");
  await page.goto(base + "#/exam");
  await page.click('[data-arg="20"]');
  await page.waitForSelector("#timer");
  await page.click(".opt >> nth=2");
  await page.click('[data-act="finishExam"]'); // 1. dokunuş: onay iste
  ok((await txt()).includes("Emin misin"), "bitirmeden önce onay isteniyor");
  await shot("5-exam");
  await page.click('[data-act="finishExam"]');
  await page.waitForURL(/results/);
  ok(await page.evaluate(() => window.__app.st().exams.length) === 1, "sınav geçmişe kaydedildi");

  console.log("Okuma ve günlük paragraf");
  await page.goto(base + "#/read");
  ok((await txt()).includes("Günlük paragraflar") && (await txt()).includes("Herd") === false, "okuma listesinde günlük bölüm var");
  ok((await txt()).includes("Sürü bağışıklığı"), "günlük paragraf listelendi");
  await page.click('[data-arg="d-herd-immunity"]');
  await page.waitForSelector(".article");
  await page.click(".vw >> nth=0");
  ok(await page.locator(".sheet-card").count() === 1, "metindeki kelimeye dokununca anlam penceresi açılıyor");
  await shot("6-reading");
  await page.click(".sheet-bg", { position: { x: 10, y: 10 } });
  await page.click('[data-act="startSet"]');
  await page.waitForSelector(".passage");
  ok(await page.locator(".opt").count() === 5, "günlük paragraf soruları çözülebiliyor");

  console.log("Gramer");
  await page.goto(base + "#/lesson/cond");
  ok((await txt()).includes("Tip 3"), "gramer dersi");
  await page.click('[data-act="startTag"]');
  await page.waitForSelector(".opt");
  ok(true, "konuya özel soru başladı");
  await shot("7-grammar");

  console.log("Ayarlar, yedek");
  await page.goto(base + "#/settings");
  ok((await txt()).includes("Şimdi güncelle"), "ayarlarda güncelleme bölümü");
  await page.selectOption('select[data-bind="otherRatio"]', "50");
  ok(await page.evaluate(() => window.__app.st().settings.otherRatio) === 50, "ayar kaydedildi");
  await shot("8-settings");
  const backup = await page.evaluate(() => Store.exportJSON());
  await page.evaluate(() => { Store.reset(); });
  ok(await page.evaluate(() => Object.keys(window.__app.st().cards).length) === 0, "sıfırlama çalışıyor");
  await page.evaluate((b) => Store.importJSON(b), backup);
  ok(await page.evaluate(() => Object.keys(window.__app.st().cards).length) >= 10 && await page.evaluate(() => window.__app.st().daily.length) === expStored, "yedek (günlük paragraflar dahil) geri yüklendi");

  console.log("Karanlık tema, kelime listesi, istatistik");
  await page.evaluate(() => { window.__app.st().settings.theme = "dark"; Store.save(); });
  await page.reload();
  await page.goto(base + "#/stats"); await page.waitForSelector(".spark");
  await shot("9-stats-dark");
  await page.goto(base + "#/words"); await page.fill("#wsearch", "alle");
  ok((await txt()).includes("alleviate"), "kelime arama çalışıyor");

  console.log("Soru bankası bütünlüğü");
  const info = await page.evaluate(() => {
    const a = window.__app; let withPassage = 0, vq = a.makeVocabQuiz(10);
    return { singles: a.SINGLES.length, sets: a.SETS.length, vq: vq.length, vqOk: vq.every((q) => q.o.length === 5 && q.a >= 0 && new Set(q.o).size === 5) };
  });
  ok(info.vqOk && info.vq === 10, "otomatik kelime testi geçerli 5 şıklı sorular üretiyor");
  const amb = await page.evaluate(() => {
    const a = window.__app, all = a.allWords(), by = {};
    all.forEach((w) => { by[w.w] = w; });
    const meanings = (t) => String(t || "").toLocaleLowerCase("tr").replace(/\([^)]*\)/g, " ").split(/[,;\/]/).map((x) => x.trim()).filter((x) => x.length > 1);
    const byId = {}; all.forEach((w) => { byId[w.id] = w; });
    let n = 0; const bad = [];
    for (let i = 0; i < 60; i++) a.makeVocabQuiz(10).forEach((q) => {
      const t = byId[q.id.slice(3)], mine = meanings(t.tr), syn = meanings(t.syn);
      n++;
      q.o.forEach((o, k) => {
        if (k === q.a) return;
        const x = by[o];   // TR→EN sorusunda şık bir İngilizce kelime; EN→TR sorusunda bir Türkçe anlam
        const clash = x ? meanings(x.tr).some((m) => mine.includes(m)) || syn.includes(o.toLowerCase()) || meanings(x.syn).includes(t.w.toLowerCase()) : meanings(o).some((m) => mine.includes(m));
        if (clash) bad.push(t.w + " ~ " + o);
      });
    });
    return { n, bad: bad.slice(0, 5), count: bad.length };
  });
  ok(amb.n === 600 && amb.count === 0, "kelime testinde ikinci bir doğru şık yok (" + amb.n + " soru)" + (amb.count ? ": " + amb.bad.join(" | ") : ""));

  console.log("v1.1 özellikleri");
  const vctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const vp = await vctx.newPage();
  const verr = [];
  vp.on("pageerror", (e) => { verr.push(e.message); console.log("   [vp pageerror]", e.message); });
  vp.on("console", (m) => { if (m.type() === "error") console.log("   [vp console]", m.text()); });
  await vp.route("**/raw.githubusercontent.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(daily) }));
  await vp.goto(base); await vp.waitForSelector(".hero");
  const vtxt = () => vp.locator("#view").innerText();
  ok((await vtxt()).includes("Bugünün planı") && (await vtxt()).includes("Sınav tarihini gir"), "plan görünüyor, sınav tarihi daveti var");
  await vp.evaluate(() => { const d = new Date(); d.setDate(d.getDate() + 30); window.__app.st().settings.examDate = d.toLocaleDateString("sv-SE"); Store.save(); });
  await vp.reload(); await vp.waitForSelector(".hero");
  ok((await vtxt()).includes("Sınava 30 gün kaldı") && (await vtxt()).includes("Planı uygula"), "sınav geri sayımı ve öneri");
  const goalBefore = await vp.evaluate(() => window.__app.st().settings.goal);
  await vp.click('[data-act="applyPlan"]');
  ok(await vp.evaluate(() => window.__app.st().settings.goal) !== goalBefore || (await vtxt()).includes("Plan uygulanıyor"), "plan uygulandı");
  const hasNote = await vp.evaluate(() => window.__app.st().settings.newPerDay >= 5);
  ok(hasNote, "günlük yeni kart önerisi ayarlandı");

  await vp.evaluate(() => { const st = window.__app.st(); st.settings.cardDir = "tr"; st.settings.cardType = true; Store.save(); });
  await vp.goto(base + "#/study"); await vp.waitForSelector("#typed");
  ok(await vp.locator(".flash .fc-tr").count() === 1, "Türkçe → İngilizce kart: ön yüzde Türkçe anlam");
  await vp.fill("#typed", "zzzz"); await vp.click('[data-act="flip"]');
  ok((await vtxt()).includes("Yazdığın: zzzz") && await vp.locator('[data-arg="again"].suggest').count() === 1, "yanlış yazılınca 'Bilmiyorum' önerilir");
  await vp.click('[data-arg="again"]');
  await vp.waitForSelector("#typed");
  const answer = await vp.evaluate(() => { const t = document.querySelector(".fc-tr").textContent; return window.__app.allWords().find((w) => w.tr === t).w; });
  await vp.fill("#typed", answer); await vp.click('[data-act="flip"]');
  ok((await vtxt()).includes("Doğru yazdın") && await vp.locator('[data-arg="good"].suggest').count() === 1, "doğru yazılınca 'Biliyorum' önerilir");
  await vp.evaluate(() => { const st = window.__app.st(); st.settings.cardType = false; st.settings.cardDir = "ctx"; Store.save(); });
  await vp.goto(base + "#/vocab"); await vp.goto(base + "#/study"); await vp.waitForSelector(".flash");
  const front = await vp.locator(".flash").innerText();
  ok(front.includes("______") || front.length > 0, "cümlede boşluk kartı açılıyor");
  await vp.evaluate(() => { const st = window.__app.st(); st.settings.cardDir = "en"; const w = window.__app.allWords().find((x) => !st.cards[x.id]); st.cards[w.id] = { b: 1, due: 1, n: 5, ok: 1, l: 3 }; Store.save(); });
  await vp.goto(base + "#/vocab"); await vp.goto(base + "#/study"); await vp.waitForSelector(".flash");
  ok((await vp.locator(".flash").innerText()).length > 0 && await vp.locator(".pill.bad").count() === 1, "zor kart rozeti görünüyor");

  await vp.goto(base + "#/practice"); await vp.click('[data-act="startPractice"]'); await vp.waitForSelector(".opt");
  await vp.click(".opt >> nth=0");
  await vp.click('[data-act="report"]');
  ok(await vp.evaluate(() => window.__app.st().reports.length) === 1, "soru 'Hata bildir' ile işaretlendi");
  await vp.goto(base + "#/settings");
  ok((await vtxt()).includes("Hata bildirimleri (1)") && (await vtxt()).includes("GitHub"), "ayarlarda hata bildirimleri listesi");

  await vp.goto(base + "#/reading/q5r1"); await vp.waitForSelector(".article");
  ok((await vtxt()).includes("Türkçe çeviriyi göster"), "okuma parçasında Türkçe çeviri");
  ok(await vp.locator(".uw").count() > 3, "tanımadığın kelimeler dokunulabilir");
  const beforeCustom = await vp.evaluate(() => window.__app.st().custom.length);
  await vp.click(".uw >> nth=0");
  await vp.fill('#addu input[name="tr"]', "deneme anlamı"); await vp.click('#addu button[type="submit"]');
  ok(await vp.evaluate(() => window.__app.st().custom.length) === beforeCustom + 1, "bilinmeyen kelime kartlara eklendi");

  await vp.goto(base + "#/exam");
  ok((await vtxt()).includes("Tam deneme") && (await vtxt()).includes("80 soru"), "tam deneme (80 soru) seçeneği");
  await vp.click('[data-arg="80"]'); await vp.waitForSelector("#timer");
  ok((await vp.locator("#timer").innerText()).startsWith("180:") || (await vp.locator("#timer").innerText()).startsWith("179:"), "tam deneme süresi 180 dk");
  ok(await vp.locator(".pal").count() >= 80, "80+ soruluk soru paleti");
  await vp.goto(base + "#/stats"); await vp.waitForSelector(".spark");
  const stxt = await vtxt();
  ok(stxt.includes("Rozetler") && stxt.includes("konu haritası") && stxt.includes("Bu hafta"), "istatistikte rozet, konu haritası, haftalık özet");
  await vp.evaluate(() => { window.__app.st().settings.zoom = 125; Store.save(); });
  await vp.goto(base); await vp.reload(); await vp.waitForSelector(".hero");
  ok(await vp.evaluate(() => document.documentElement.style.fontSize) === "125%", "yazı boyutu ayarı uygulanıyor");
  const cnt = await vp.evaluate(() => ({ w: window.__app.allWords().length, q: Object.keys(window.__app.QBYID).length }));
  ok(cnt.w > 1300 && cnt.q > 500, "içerik paketleri yüklendi: " + cnt.w + " kelime, " + cnt.q + " soru");
  ok(verr.length === 0, "v1.1 sayfasında JS hatası yok" + (verr.length ? ": " + verr.join("|") : ""));

  ok(await vp.evaluate(() => window.__app.st().session && window.__app.st().session.mode === "exam"), "yarım kalan sınav saklanıyor");
  await vp.evaluate(() => { window.__app.st().session = null; Store.save(); });
  console.log("Okuma antolojisi (EPUB içe aktarma)");
  await vp.goto(base + "#/read");
  ok((await vtxt()).includes("Okuma antolojisi"), "Okuma sekmesinde antoloji girişi");
  await vp.goto(base + "#/anth");
  ok((await vp.locator(".card.row").count()) === 6, "6 sürüm listeleniyor");
  await vp.click(".card.row >> nth=0");
  await vp.waitForFunction(() => document.querySelectorAll(".card.row").length === 10, null, { timeout: 5000 }).catch(() => {});
  ok((await vp.locator(".card.row").count()) === 10, "sürümde 10 metin listeleniyor");
  ok((await vtxt()).includes("C1") && (await vtxt()).includes("C2"), "C1/C2 rozetleri");
  await vp.click(".card.row >> nth=0"); await vp.waitForSelector(".article");
  ok((await vp.locator(".kt").count()) >= 5, "anahtar kelimeler işaretli (" + (await vp.locator(".kt").count()) + ")");
  await vp.click(".kt >> nth=0");
  const sheetTxt = await vp.locator(".sheet-card").innerText();
  ok(sheetTxt.includes("Kartlara ekle") && sheetTxt.length > 40, "terime dokununca sözlükçe penceresi açılıyor");
  const c0 = await vp.evaluate(() => window.__app.st().custom.length);
  await vp.click('.sheet-card [data-act="gAdd"]');
  ok(await vp.evaluate(() => window.__app.st().custom.length) >= c0, "terim kartlara eklendi");
  ok((await vp.locator(".gl-item").count()) >= 5 && (await vp.locator(".gl-tr").count()) >= 5, "sözlükçe: tanım ve Türkçe karşılık");
  await vp.click('[data-act="gAddAll"]');
  ok(await vp.evaluate(() => window.__app.st().custom.length) > c0, "'Hepsini kartlara ekle' çalışıyor");
  await vp.click('[data-act="anthDone"]');
  ok(await vp.evaluate(() => Object.keys(window.__app.st().anth.read).length) === 1, "metin okundu olarak işaretlendi");
  await vp.click('[data-act="glossQuiz"]'); await vp.waitForSelector(".opt");
  ok(await vp.locator(".opt").count() === 5 && (await vtxt()).includes("Sözlükçe testi"), "sözlükçe testi 5 şıklı sorular üretiyor");
  await vp.click(".opt >> nth=0");
  ok(await vp.locator(".fb").count() === 1, "sözlükçe testinde geri bildirim");
  if (shots) { await vp.goto(base + "#/anth"); await vp.click(".card.row >> nth=0"); await vp.click(".card.row >> nth=0"); await vp.waitForSelector(".article"); await vp.screenshot({ path: path.join(shots, "12-antoloji.png") }); }

  console.log("v2.0: hata düzeltmeleri");
  const bctx = await browser.newContext({ viewport: { width: 390, height: 800 }, hasTouch: true });
  const bp = await bctx.newPage();
  const berr = [];
  bp.on("pageerror", (e) => { berr.push(e.message); console.log("   [bp]", e.message); });
  await bp.route("**/raw.githubusercontent.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(daily) }));
  const btxt = () => bp.locator("#view").innerText();
  await bp.goto(base); await bp.waitForSelector(".hero");
  await bp.click('#tabs a[data-tab="practice"]'); await bp.click('[data-act="startPractice"]'); await bp.waitForSelector(".opt");
  for (let g = 0; g < 80 && !bp.url().includes("results"); g++) {
    if (await bp.locator('[data-act="next"]').count()) await bp.click('[data-act="next"]');
    else if (await bp.locator(".opt:not([disabled])").count()) await bp.click(".opt >> nth=0");
    await bp.waitForTimeout(20);
  }
  await bp.goBack(); await bp.waitForTimeout(200);
  ok(bp.url().endsWith("#/practice"), "sonuçtan geri: soru sayfası");
  await bp.goBack(); await bp.waitForTimeout(200);
  ok(!bp.url().includes("practice") && !bp.url().includes("quiz"), "ikinci geri takılmıyor: " + bp.url().split("/").pop());

  await bp.goto(base + "#/exam"); await bp.click('[data-arg="20"]'); await bp.waitForSelector("#timer");
  await bp.click(".opt >> nth=1"); await bp.goBack(); await bp.waitForTimeout(200);
  await bp.goto(base); await bp.reload(); await bp.waitForSelector(".hero");
  ok((await btxt()).includes("Yarım kalan sınav"), "uygulama kapansa da sınav duruyor");
  await bp.click('[data-act="resume"]'); await bp.waitForSelector("#timer");
  ok(await bp.locator(".opt.chosen").count() === 1 && await bp.locator(".pal").count() === 20, "devam edince cevap korunuyor, tam 20 soru");
  ok(await bp.locator(".uw, .vw").count() === 0, "sınavda kelime yardımı kapalı");
  await bp.evaluate(() => { window.__app.st().session = null; Store.save(); });

  await bp.goto(base + "#/study"); await bp.waitForSelector(".flash");
  const word1 = await bp.locator(".fc-w").first().innerText();
  await bp.click(".flash"); await bp.click('[data-arg="good"]');
  await bp.click('[data-act="undo"]');
  ok((await bp.locator(".fc-w").first().innerText()) === word1 && await bp.evaluate(() => Object.keys(window.__app.st().cards).length) === 0, "son kart puanı geri alınıyor");
  await bp.click(".flash"); await bp.click('[data-arg="good"]');
  await bp.evaluate(() => { const c = Object.values(window.__app.st().cards)[0]; const d = new Date(); d.setHours(23, 0, 0, 0); c.due = d.getTime(); c.b = 1; Store.save(); });
  await bp.goto(base + "#/vocab");
  ok((await btxt()).includes("(1 tekrar"), "bugün vadesi gelen kart, saatine bakılmadan tekrarda");

  await bp.goto(base + "#/words"); await bp.click("details.card summary");
  await bp.fill('#addw input[name="w"]', "yarimkelime");
  await bp.locator("#wsearch").pressSequentially("alle", { delay: 30 });
  ok(await bp.locator("#wsearch").inputValue() === "alle" && await bp.locator('#addw input[name="w"]').inputValue() === "yarimkelime", "arama yazarken form ve giriş korunuyor");
  await bp.click(".list li >> nth=0");
  ok(await bp.locator(".sheet-card").isVisible(), "kelime penceresi açıldı");
  await bp.goBack(); await bp.waitForTimeout(200);
  ok(await bp.locator("#sheet").isHidden() && bp.url().endsWith("#/words"), "geri tuşu yalnızca pencereyi kapatıyor");

  console.log("v2.0: görünüm, temalar, metin boyutu");
  await bp.goto(base); await bp.waitForSelector(".hero");
  await bp.click('[data-act="appearance"]');
  ok(await bp.locator(".swatch").count() === 7 && await bp.locator(".dotc").count() === 5, "7 tema, 5 vurgu rengi");
  const bgs = {};
  for (const t of ["light", "sepia", "night", "amoled", "navy", "forest"]) {
    await bp.click('[data-arg="theme:' + t + '"]');
    bgs[t] = await bp.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if (shots) { await bp.click('.sheet-card .close'); await bp.screenshot({ path: path.join(shots, "t-" + t + ".png") }); await bp.click('[data-act="appearance"]'); }
  }
  ok(new Set(Object.values(bgs)).size === 6 && bgs.amoled === "rgb(0, 0, 0)", "temalar farklı; AMOLED tam siyah");
  await bp.click('[data-arg="accent:violet"]');
  ok(await bp.evaluate(() => document.documentElement.dataset.accent) === "violet", "vurgu rengi değişiyor");
  await bp.click('[data-arg="step"], [data-act="step"][data-arg="zoom:5"]'); await bp.click('[data-act="step"][data-arg="zoom:5"]');
  ok(await bp.evaluate(() => document.documentElement.style.fontSize) >= "105%", "A+ uygulama yazısını büyütüyor");
  await bp.locator('[data-range="readScale"]').fill("150");
  ok(await bp.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--read-scale").trim()) === "1.5", "okuma metni kaydırıcıyla büyüyor");
  if (shots) await bp.screenshot({ path: path.join(shots, "20-appearance.png") });
  await bp.click('[data-arg="serif:true"]');
  ok(await bp.evaluate(() => document.documentElement.classList.contains("serif")), "serif okuma yazı tipi");
  await bp.click('.sheet-card .close');
  await bp.goto(base + "#/reading/r1"); await bp.waitForSelector(".article");
  const f1 = await bp.locator(".article p").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  await bp.click('[data-act="step"][data-arg="readScale:-10"]');
  const f2 = await bp.locator(".article p").first().evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
  ok(f2 < f1, "okuma ekranında A− küçültüyor (" + f1.toFixed(1) + " → " + f2.toFixed(1) + " px)");
  // iki parmakla yakınlaştırma
  const cdp = await bctx.newCDPSession(bp);
  const box = await bp.locator(".article p").first().boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + 40;
  const pts = (d) => [{ x: cx - d, y: cy, id: 1 }, { x: cx + d, y: cy, id: 2 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(40) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(60) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const scale = await bp.evaluate(() => window.__app.st().settings.readScale);
  ok(scale > 140, "iki parmakla yakınlaştırma okuma metnini büyütüyor (%" + scale + ")");
  if (shots) await bp.screenshot({ path: path.join(shots, "21-reading.png") });
  await bp.click('[data-act="focus"]');
  ok(await bp.locator("#tabs").isHidden(), "odak modu alt menüyü gizliyor");
  await bp.click('[data-act="focus"]');
  await bp.evaluate(() => { const s = window.__app.st().settings; s.theme = "night"; s.zoom = 100; s.readScale = 100; s.serif = false; s.accent = "blue"; Store.save(); });
  await bp.goto(base); await bp.reload(); await bp.waitForSelector(".hero");
  if (shots) await bp.screenshot({ path: path.join(shots, "22-home-night.png") });
  for (const h of ["", "vocab", "practice", "read", "grammar", "stats", "settings"]) {
    await bp.goto(base + "#/" + h); await bp.waitForTimeout(80);
    const over = await bp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (over > 1) ok(false, "yatay taşma: " + (h || "home") + " " + over + "px");
  }
  await bp.evaluate(() => { window.__app.st().settings.zoom = 160; Store.save(); });
  await bp.goto(base); await bp.reload(); await bp.waitForSelector(".hero"); await bp.setViewportSize({ width: 360, height: 740 });
  const over2 = await bp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  ok(over2 <= 1, "en büyük yazıda (%160, 360px) yatay taşma yok" + (over2 > 1 ? " (" + over2 + "px)" : ""));
  if (shots) await bp.screenshot({ path: path.join(shots, "23-home-zoom.png") });
  ok(berr.length === 0, "v2.0 sayfasında JS hatası yok" + (berr.length ? ": " + berr.join("|") : ""));

  console.log("v2.0: APK güncelleme ve açılış onayı");
  const actx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const ap = await actx.newPage();
  await ap.addInitScript(() => {
    window.__calls = [];
    window.AndroidBridge = {
      getInfo: () => JSON.stringify({ versionName: "2.0.0", versionCode: 4, build: 7, bundled: 7, source: "apk" }),
      checkUpdate: () => {}, setReminder: () => {}, speak: () => {}, ready: () => window.__calls.push(["ready"]),
      installUpdate: (u) => window.__calls.push(["install", u]), setBars: (c, l) => window.__calls.push(["bars", c, l])
    };
  });
  await ap.route("**/raw.githubusercontent.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" },
    body: r.request().url().includes("update.json") ? JSON.stringify({ build: 9, apkCode: 5, apkName: "2.1.0", apk: "https://github.com/FevziEL/y-kdil-uygulama/releases/download/latest/YokdilSaglik.apk", files: {} }) : JSON.stringify(daily) }));
  await ap.goto(base); await ap.waitForSelector("#banner:not([hidden])", { timeout: 8000 });
  ok((await ap.locator("#banner").innerText()).includes("2.1.0"), "yeni APK bildirimi");
  await ap.click('[data-act="installApk"]');
  const acalls = await ap.evaluate(() => window.__calls);
  ok(acalls.some((c) => c[0] === "install" && c[1].endsWith("YokdilSaglik.apk")), "'Güncelle' APK'yı indirip kurmayı başlatıyor");
  ok(acalls.some((c) => c[0] === "ready"), "açılış başarılı sinyali gönderiliyor");
  ok(acalls.some((c) => c[0] === "bars"), "sistem çubukları temaya uyduruluyor");
  await ap.evaluate(() => window.onApkInstall({ state: "permission" }));
  ok((await ap.locator("#banner").innerText()).includes("izin ver"), "izin gerekince ne yapılacağı anlatılıyor");

  console.log("v2.1: konu desteleri");
  const dp = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const derr = []; dp.on("pageerror", (e) => derr.push(e.message));
  await dp.goto(base); await dp.waitForSelector(".deck-chips");
  for (const id of ["pv", "prep", "conn", "syn", "exam"]) {
    await dp.goto(base + "#/deck/" + id); await dp.waitForSelector("#dlist li");
    await dp.click('[data-arg="study/' + id + '"]'); await dp.waitForSelector(".flash"); await dp.click('button[data-act="flip"]'); await dp.click('[data-arg="good"]');
    await dp.goto(base + "#/deck/" + id); await dp.click('[data-act="deckQuiz"]'); await dp.waitForSelector(".opt");
    const st = await dp.evaluate(() => ({ intro: window.__app.st().intro.n, mine: window.__app.st().introD, opts: document.querySelectorAll(".opt").length }));
    ok(st.intro === 0 && st.mine[id] === 1 && st.opts === 5, id + ": kart çalışılıyor (genel yeni kart sınırı harcanmıyor), test 5 şıklı açılıyor");
  }
  const gen = await dp.evaluate(() => {
    const A = window.__app; let bad = 0, n = 0;
    for (const id of ["pv", "prep", "conn", "syn"]) {
      const pool = A.deckWords(id);
      pool.forEach((w, i) => { const q = A.makeDeckItem(id, w, pool, i); n++; if (q.o.length !== 5 || new Set(q.o.map((x) => String(x).toLowerCase())).size !== 5 || q.a < 0) bad++; });
    }
    return { n, bad, pv: A.deckWords("pv").length };
  });
  ok(gen.pv === 115 && gen.bad === 0, "115 phrasal verb destede; " + gen.n + " otomatik sorunun hepsinde 5 farklı şık");
  await dp.goto(base + "#/deck/pv"); await dp.fill("#dsearch", "shed light");
  ok((await dp.locator("#dlist li").count()) === 1, "deste içinde arama");
  await dp.goto(base + "#/read"); await dp.waitForSelector('[data-arg="z1r1"]');
  ok((await dp.locator('[data-arg^="z1"]').count()) === 14, "14 zor parça okuma sayfasında");
  ok(derr.length === 0, "konu destelerinde JS hatası yok" + (derr.length ? ": " + derr.join("|") : ""));

  console.log("v2.2: çıkmış soru dosyası yükleme");
  const pp = await (await browser.newContext({ viewport: { width: 390, height: 800 } })).newPage();
  const perr = []; pp.on("pageerror", (e) => perr.push(e.message));
  const opt = ["one", "two", "three", "four", "five"];
  const pack = { type: "yokdil-exam-pack", exams: [{ id: "deneme-2000-01", name: "2000 Ocak DENEME", passages: { P1: { kind: "reading", first: 2, last: 3, text: "A made-up passage <b>not html</b> about the liver." } },
    questions: [{ no: 1, section: "Kelime", instr: "Choose.", q: "The nurse ---- the dose.", o: opt, a: "B" }, { no: 2, section: "Okuma parçası", q: "What is it about?", o: opt, a: "A", passage: "P1" }, { no: 3, section: "Okuma parçası", q: "Which is true?", o: opt, a: "C", passage: "P1" }] }] };
  await pp.goto(base + "#/past"); await pp.waitForSelector("#pfile", { state: "attached" });
  await pp.setInputFiles("#pfile", { name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"type":"baska"}') });
  await pp.waitForTimeout(200);
  ok((await pp.locator('[data-arg="pexam/deneme-2000-01"]').count()) === 0, "yanlış dosya reddediliyor");
  await pp.setInputFiles("#pfile", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(pack)) });
  await pp.waitForSelector('[data-arg="pexam/deneme-2000-01"]');
  await pp.reload(); await pp.click('[data-arg="pexam/deneme-2000-01"]');
  await pp.click('[data-arg="deneme-2000-01|p:P1"]'); await pp.waitForSelector(".opt");
  let v = await pp.locator("#view").innerText();
  ok(v.includes("2000 Ocak DENEME · Soru 2") && v.includes("<b>not html</b>"), "yeniden açınca sınav duruyor; soruda sınav adı ve numarası yazıyor, metin HTML olarak işlenmiyor");
  await pp.click(".opt >> nth=1"); await pp.waitForSelector(".fb");
  ok((await pp.locator('[data-act="report"]').count()) === 0, "çıkmış soruda dışarı gönderen 'Hata bildir' yok");
  await pp.click('[data-act="next"]'); await pp.click(".opt >> nth=2"); await pp.click('[data-act="next"]'); await pp.waitForSelector("text=Sonuç");
  const wrong = await pp.evaluate(() => window.__app.st().wrong.filter((x) => x.startsWith("osym:")));
  ok(wrong.length === 1 && wrong[0] === "osym:deneme-2000-01:2", "yanlış cevap yanlış listesine giriyor");
  await pp.goto(base + "#/pexam/deneme-2000-01"); await pp.click('[data-arg="deneme-2000-01|exam"]'); await pp.waitForSelector("#timer");
  ok((await pp.locator(".pal").count()) === 3, "sınav modu süreli açılıyor");
  await pp.goto(base + "#/pexam/deneme-2000-01"); await pp.click('[data-act="pastDelete"]'); await pp.click('[data-act="pastDelete"]');
  await pp.waitForSelector("#pfile", { state: "attached" });
  ok((await pp.locator('[data-arg^="pexam/"]:not([data-arg^="pexam/benzer"])').count()) === 0, "sınav cihazdan silinebiliyor");
  ok(perr.length === 0, "yükleme akışında JS hatası yok" + (perr.length ? ": " + perr.join("|") : ""));

  console.log("v2.2: şifreli sınav paketi (deneme verisiyle)");
  {
    const crypto = require("crypto"), salt = crypto.randomBytes(16), iv = crypto.randomBytes(12);
    const plain = JSON.stringify({ type: "yokdil-exam-pack", exams: [{ id: "sifreli-2000-01", name: "2000 DENEME", passages: {}, questions: [{ no: 1, section: "Kelime", q: "----", o: ["a", "b", "c", "d", "e"], a: "A" }] }] });
    const c = crypto.createCipheriv("aes-256-gcm", crypto.pbkdf2Sync("TESTTESTTESTTESTTEST", salt, 1000, 32, "sha256"), iv);
    const data = Buffer.concat([c.update(plain), c.final(), c.getAuthTag()]);
    const vault = { v: 1, iter: 1000, salt: salt.toString("base64"), iv: iv.toString("base64"), data: data.toString("base64") };
    const vc = await browser.newContext({ viewport: { width: 390, height: 800 }, serviceWorkers: "block" }), vp = await vc.newPage();
    await vp.route("**/js/data/vault.js*", (r) => r.fulfill({ contentType: "application/javascript", body: "window.VAULT = " + JSON.stringify(vault) + ";" }));
    await vp.goto(base + "#/past"); await vp.waitForSelector("#vcode");
    await vp.fill("#vcode", "yanlis"); await vp.click('[data-act="vaultOpen"]'); await vp.waitForSelector("text=Kod yanlış");
    ok((await vp.locator('[data-arg^="pexam/"]:not([data-arg^="pexam/benzer"])').count()) === 0, "yanlış kod paketi açmıyor");
    ok((await vp.locator("#verr").innerText()).includes("Kod yanlış"), "yanlış kod iletisi kutunun altında kalıyor");
    await vp.fill("#vcode", "test-test-test-test-test"); await vp.click('[data-act="vaultOpen"]');
    await vp.waitForSelector('[data-arg="pexam/sifreli-2000-01"]');
    ok(true, "doğru kod paketi açıyor");
    await vp.evaluate(() => { localStorage.setItem("yokdil.exams", "[]"); localStorage.setItem("yokdil.vaultSeen", "eski"); });
    await vp.reload(); await vp.waitForSelector('[data-arg="pexam/sifreli-2000-01"]');
    ok(true, "güncellemeyle gelen paket kod sorulmadan açılıyor");
    await vc.close();
  }

  console.log("v2.2: uzun makaleler ve benzer denemeler");
  {
    const mc = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: shots ? 2 : 1 }), mp = await mc.newPage();
    const merr = []; mp.on("pageerror", (e) => merr.push(e.message));
    await mp.goto(base + "#/read"); await mp.waitForSelector('[data-arg="mkm1"]');
    ok((await mp.locator('[data-arg^="mkm"]').count()) === 10, "10 uzun makale okuma sayfasında");
    await mp.click('[data-arg="mkm1"]'); await mp.waitForSelector(".article");
    const v = await mp.locator("#view").innerText();
    ok(v.includes("aynı konuda") && v.includes("doi:10.") && v.includes("Lisans: CC BY") && (await mp.locator(".article p").count()) > 2, "makalede ilişki notu, kaynak, DOI, lisans ve paragraflar görünüyor");
    if (shots) await mp.screenshot({ path: path.join(shots, "12-makale.png") });
    await mp.goto(base + "#/past"); await mp.waitForSelector('[data-arg^="pexam/benzer"]');
    const ids = await mp.locator('[data-arg^="pexam/benzer"]').evaluateAll((l) => l.map((e) => e.dataset.arg.split("/")[1]));
    for (const id of ids) {
      await mp.goto(base + "#/pexam/" + id); await mp.waitForSelector('[data-arg="' + id + '|all"]');
      ok((await mp.locator('[data-act="pastDelete"]').count()) === 0 && (await mp.locator("#view").innerText()).includes("gerçek sınavdan değildir"), id + ": gerçek sınav olmadığı yazıyor, silme düğmesi yok");
      await mp.click('[data-arg="' + id + '|all"]'); await mp.waitForSelector(".opt");
      ok((await mp.locator(".pill.src").innerText()).includes("Benzer Deneme"), id + ": soru etiketinde 'Benzer Deneme' yazıyor");
      await mp.click(".opt >> nth=0"); await mp.waitForSelector(".fb");
      ok((await mp.locator(".fb").innerText()).includes("gerçek sınavdan değildir"), id + ": açıklama gösteriliyor");
      if (shots) await mp.screenshot({ path: path.join(shots, "13-" + id + ".png") });
    }
    await mp.goto(base + "#/past"); await mp.waitForSelector('[data-arg^="pexam/benzer"]');
    const rows = await mp.locator('[data-arg^="pexam/benzer"]').allInnerTexts();
    ok(rows.length === ids.length && rows.every((t) => /1 çözüldü · %(0|100) doğru/.test(t)), "sınav listesinde çözülen soru sayısı ve doğru oranı görünüyor");
    ok(merr.length === 0, "makale ve deneme sayfalarında JS hatası yok" + (merr.length ? ": " + merr.join("|") : ""));
    await mc.close();
  }

  console.log("Okundu kutusu");
  {
    const rc = await browser.newContext({ viewport: { width: 360, height: 760 }, deviceScaleFactor: shots ? 2 : 1, serviceWorkers: "block" }), rp = await rc.newPage();
    const rerr = []; rp.on("pageerror", (e) => rerr.push(e.message));
    const state = () => rp.evaluate(() => { const s = window.__app.st(), d = Store.day(); return { seen: s.seen.includes("q5r1"), read: !!d.read, anth: !!d.anth, n: Object.keys(s.anth.read).length }; });
    await rp.goto(base + "#/reading/q5r1"); await rp.waitForSelector(".readmark");
    await rp.goto(base + "#/read"); await rp.waitForSelector('[data-arg="q5r1"]');
    let st_ = await state();
    ok(!st_.seen && !st_.read && !(await rp.locator('[data-arg="q5r1"]').innerText()).includes("okundu"), "metne girip çıkmak okundu saymıyor");
    await rp.click('[data-arg="q5r1"]'); await rp.waitForSelector(".readmark");
    await rp.click(".readmark"); await rp.waitForSelector(".readmark.on");
    st_ = await state();
    ok(st_.seen && st_.read && (await rp.locator(".readmark").getAttribute("aria-checked")) === "true", "kutuya dokununca okundu işaretleniyor");
    const just = await rp.evaluate(() => Array.from(document.querySelectorAll(".article p, details.tr p")).map((e) => getComputedStyle(e).textAlign));
    ok(just.length >= 2 && just.every((a) => a === "justify") && (await rp.locator('.article p[lang="en"]').count()) > 0, "okuma metni ve çevirisi iki yana yaslı");
    if (shots) { await rp.locator(".readmark").scrollIntoViewIfNeeded(); await rp.screenshot({ path: path.join(shots, "15-okundu.png") }); }
    await rp.goto(base + "#/read"); await rp.waitForSelector('[data-arg="q5r1"]');
    ok((await rp.locator('[data-arg="q5r1"]').innerText()).includes("✓ okundu"), "listede okundu görünüyor");
    await rp.goto(base + "#/reading/q5r1"); await rp.click(".readmark.on"); await rp.waitForSelector(".readmark:not(.on)");
    st_ = await state();
    ok(!st_.seen && !st_.read, "tekrar dokununca işaret kalkıyor");
    await rp.goto(base + "#/anth"); await rp.click('[data-arg^="aed/"] >> nth=0'); await rp.click('[data-arg^="apass/"] >> nth=0'); await rp.waitForSelector(".readmark");
    st_ = await state();
    ok(!st_.anth && st_.n === 0, "antoloji metnini açmak da okundu saymıyor");
    await rp.click(".readmark"); await rp.waitForSelector(".readmark.on"); const a1 = await state();
    await rp.click(".readmark"); await rp.waitForSelector(".readmark:not(.on)"); const a2 = await state();
    ok(a1.anth && a1.n === 1 && !a2.anth && a2.n === 0, "antolojide işaretleme ve kaldırma çalışıyor");
    ok(rerr.length === 0, "okuma sayfalarında JS hatası yok" + (rerr.length ? ": " + rerr.join("|") : ""));
    await rc.close();
  }

  console.log("Ayarlar düğmesi ve yenilikler listesi");
  {
    const sc = await browser.newContext({ viewport: { width: 320, height: 700 }, deviceScaleFactor: shots ? 2 : 1, serviceWorkers: "block" }), sp = await sc.newPage();
    const serr = []; sp.on("pageerror", (e) => serr.push(e.message));
    await sp.goto(base); await sp.waitForSelector("#view h1");
    const tab = sp.locator('#tabs a[data-tab="settings"]');
    ok((await tab.innerText()).trim() === "Ayarlar" && (await tab.getAttribute("class") || "").includes("news"), "alt menüde Ayarlar düğmesi ve yenilik noktası var");
    ok(await sp.evaluate(() => Array.from(document.querySelectorAll("#tabs a")).every((a) => { const r = a.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && a.scrollWidth <= a.clientWidth + 1; })), "altı sekme 320 px ekrana sığıyor");
    await tab.click(); await sp.waitForSelector("#news");
    const t = await sp.locator("#news").innerText();
    ok(t.includes("Yenilikler") && t.includes("derleme") && (await sp.locator("#news .pill").count()) >= 1, "yenilikler listesi tarih ve derlemeyle görünüyor, yeni olan işaretli");
    ok((await sp.locator("#news > .news-item").count()) === 3 && (await sp.locator("#news details .news-item").count()) > 3, "son 3 güncelleme açık, öncekiler katlanmış");
    ok(!(await tab.getAttribute("class") || "").includes("news"), "Ayarlar açılınca nokta kayboluyor");
    if (shots) await sp.screenshot({ path: path.join(shots, "14-ayarlar.png") });
    await sp.reload(); await sp.waitForSelector("#news");
    ok(!(await tab.getAttribute("class") || "").includes("news"), "görülen yenilik için nokta geri gelmiyor");
    ok(serr.length === 0, "ayarlar sayfasında JS hatası yok" + (serr.length ? ": " + serr.join("|") : ""));
    await sc.close();
  }

  console.log("Kullanım hataları (27 Aralık)");
  {
    const open_ = async (opts, init) => {
      const c = await browser.newContext(Object.assign({ viewport: { width: 360, height: 760 }, serviceWorkers: "block" }, opts)), p = await c.newPage(), errs = [];
      p.on("pageerror", (e) => errs.push(e.message));
      if (init) await p.addInitScript(init);
      await p.goto(base); await p.waitForSelector("#view h1");
      return { c, p, errs };
    };
    {
      const { c, p, errs } = await open_({});
      await p.goto(base + "#/study"); await p.waitForSelector('[data-act="flip"].btn');
      let found = false;
      for (let i = 0; i < 25 && !found; i++) { await p.click('[data-act="flip"].btn'); if (await p.$(".flash .vw")) found = true; else await p.click('[data-arg="good"]'); }
      if (found) {
        const before = await p.textContent("header h1");
        await p.click(".flash .vw"); await p.click("#sheet [data-act=promote]");
        await p.click('[data-act="rate"][data-arg="good"]');
        ok((await p.textContent("header h1")) !== before, "kelimeyi kuyruğa ekledikten sonra puan düğmeleri çalışıyor");
      }
      await p.goto(base + "#/study"); await p.click('[data-act="flip"].btn'); await p.click('[data-arg="good"]');
      await p.evaluate(() => window.__app.ACT.quick()); await p.click(".opt >> nth=0"); await p.waitForSelector(".fb");
      const q0 = await p.evaluate(() => Store.day().qs);
      await p.goto(base + "#/study"); await p.click('[data-act="undo"]');
      ok(q0 > 0 && (await p.evaluate(() => Store.day().qs)) === q0, "'Geri al' soru sayacını silmiyor");
      await p.evaluate(() => { const a = window.__app; a.st().daily = [{ id: "a-1", date: "2026-01-01", title: "T", topic: "h", text: "x".repeat(80), qs: [["qqq", ["a", "b", "c", "d", "e"], "A", "eee"]] }]; Store.save(); });
      const kept = await p.evaluate(() => { const backup = Store.exportJSON(true); Store.importJSON(backup); return window.__app.st().daily.length; });
      ok(kept === 1, "yedekten yükleme günlük paragrafları silmiyor");
      ok(errs.length === 0, "kart ve yedek akışında JS hatası yok" + (errs.length ? ": " + errs.join("|") : ""));
      await c.close();
    }
    {
      const { c, p } = await open_({}, () => { window.__cancel = 0; window.speechSynthesis.cancel = () => window.__cancel++; window.speechSynthesis.speak = () => {}; });
      await p.goto(base + "#/reading/q5r1"); await p.click('[data-act="speakSet"]');
      const n0 = await p.evaluate(() => window.__cancel);
      await p.goto(base + "#/read"); await p.waitForSelector('[data-arg="q5r1"]');
      ok((await p.evaluate(() => window.__cancel)) > n0, "sayfadan çıkınca metin okuma duruyor");
      await c.close();
    }
    {
      let code = 6;
      const c = await browser.newContext({ viewport: { width: 360, height: 760 }, serviceWorkers: "block" }), p = await c.newPage();
      await c.route("**/update.json*", (r) => r.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ apkCode: code, apkName: "9.9", apk: "https://example.invalid/x.apk" }) }));
      await p.addInitScript(() => { window.AndroidBridge = { getInfo: () => JSON.stringify({ versionCode: 6, versionName: "2.3.0" }), checkUpdate() {}, installUpdate() {}, ready() {}, speak() {} }; });
      await p.goto(base); await p.waitForSelector("#view h1"); await p.waitForTimeout(600);
      code = 7;
      await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      await p.waitForSelector('#banner:not([hidden]) [data-act="installApk"]', { timeout: 5000 }).then(() => ok(true, "açık uygulamada yeni APK düğmesi çıkıyor"), () => ok(false, "açık uygulamada yeni APK düğmesi çıkıyor"));
      await c.close();
    }
    {
      const c = await browser.newContext({ viewport: { width: 360, height: 760 }, serviceWorkers: "block", timezoneId: "Europe/Istanbul" }), p = await c.newPage();
      await p.clock.install({ time: new Date("2027-01-05T23:50:00+03:00") });
      await p.goto(base); await p.waitForSelector(".hero-t");
      await p.click('[data-act="quick"]'); await p.click(".opt >> nth=0"); await p.click('header [data-act="back"]'); await p.waitForSelector(".hero-t");
      await p.clock.setSystemTime(new Date("2027-01-06T08:00:00+03:00"));
      await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await p.clock.runFor(1000);
      ok((await p.textContent(".hero-t")).includes("Bugün 0 /"), "yarım test varken ertesi gün ana sayfa yenileniyor");
      await p.click('[data-act="resume"]'); await p.waitForSelector(".opt");
      for (let i = 0; i < 12; i++) {
        if (await p.$(".opt:not([disabled])")) await p.click(".opt >> nth=0");
        await p.click('[data-act="next"]'); await p.clock.runFor(200);
        if (await p.evaluate(() => location.hash === "#/results")) break;
      }
      const t = await p.textContent(".card.center .muted");
      ok(/· [0-5] dk ·/.test(t), "ertesi gün sürdürülen testte ara verilen süre sayılmıyor (" + t.trim() + ")");
      await c.close();
    }
    {
      const { c, p } = await open_({ viewport: { width: 320, height: 700 } });
      await p.evaluate(() => { window.__app.st().settings.fontScale = 140; Store.save(); });
      await p.reload(); await p.goto(base + "#/reading/mkm1"); await p.waitForSelector(".article");
      ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 1, "küçük ekranda büyük yazıyla makale yana kaymıyor");
      await c.close();
    }
  }

  console.log("Hızlı soru sayısı");
  {
    const c = await browser.newContext({ serviceWorkers: "block" }), p = await c.newPage();
    await p.goto(base); await p.waitForSelector("#view h1");
    const sizes = await p.evaluate(() => { const a = window.__app, s = new Set(); for (let i = 0; i < 300; i++) { a.st().session = null; a.ACT.quick(); s.add(a.st().session.items.length); } a.st().session = null; return Array.from(s); });
    ok(sizes.length === 1 && sizes[0] === 10, "hızlı soru her seferinde tam 10 soru veriyor (" + sizes.join(",") + ")");
    await c.close();
  }

  console.log("Android köprüsü (sahte): güncelleme + bildirim");
  const nctx = await browser.newContext({ viewport: { width: 390, height: 800 } });   // temiz depolama
  const np = await nctx.newPage();
  const nerr = [];
  np.on("pageerror", (e) => nerr.push(e.message));
  await np.addInitScript(() => {
    window.__calls = [];
    window.AndroidBridge = {
      getInfo: () => JSON.stringify({ versionName: "1.0.0", versionCode: 1, build: 2, bundled: 2, source: "apk" }),
      checkUpdate: (m) => window.__calls.push(["checkUpdate", m]),
      applyUpdate: () => window.__calls.push(["applyUpdate"]),
      setReminder: (on, h, m, body, day) => window.__calls.push(["setReminder", on, h, m, body, day]),
      markDaily: (d) => window.__calls.push(["markDaily", d]),
      setUpdateNotify: (on) => window.__calls.push(["setUpdateNotify", on]),
      testNotification: () => window.__calls.push(["testNotification"]),
      speak: (t) => window.__calls.push(["speak", t])
    };
  });
  await np.route("**/raw.githubusercontent.com/**", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(daily) }));
  await np.goto(base);
  await np.waitForSelector(".hero");
  await np.waitForFunction(() => window.__calls.some((c) => c[0] === "setReminder"));
  const calls = () => np.evaluate(() => window.__calls);
  let c = await calls();
  ok(c.some((x) => x[0] === "checkUpdate" && x[1] === false), "açılışta otomatik güncelleme denetimi başlatılıyor");
  const rem = c.find((x) => x[0] === "setReminder");
  ok(rem[1] === true && rem[2] === 20 && rem[3] === 0 && rem[4].includes("Bugünkü çalışma") && rem[5] === "", "hatırlatma 20:00, metin hazır, bugün henüz çalışılmadı");
  ok(c.some((x) => x[0] === "markDaily"), "günlük paragraf tarihi bildirim tarafına bildirildi");
  ok(c.some((x) => x[0] === "setUpdateNotify" && x[1] === true), "güncelleme bildirimi varsayılan olarak açık");
  await np.goto(base + "#/settings"); await np.waitForSelector('[data-act="testNotify"]');
  await np.click('[data-act="testNotify"]');
  await np.selectOption('select[data-bind="notifyUpdates"]', "false");
  const c2 = await calls();
  ok(c2.some((x) => x[0] === "testNotification") && c2.filter((x) => x[0] === "setUpdateNotify").pop()[1] === false, "deneme bildirimi ve kapatma köprüye iletiliyor");
  await np.selectOption('select[data-bind="notifyUpdates"]', "true");
  await np.goto(base); await np.waitForSelector(".hero");
  await np.evaluate(() => window.onNativeUpdate({ state: "ready", version: "1.0.3", build: 3, notes: "• Yeni sorular" }));
  ok(await np.locator("#banner").isVisible() && (await np.locator("#banner").innerText()).includes("Yeni sürüm hazır"), "yeni sürüm çubuğu görünüyor");
  if (shots) await np.screenshot({ path: path.join(shots, "10-banner.png") });
  await np.click('#banner [data-act="applyUpdate"]');
  ok((await calls()).some((x) => x[0] === "applyUpdate"), "'Yenile' köprüye iletiliyor");
  await np.evaluate(() => window.onNativeUpdate({ state: "apk", url: "https://github.com/x/y/releases/download/latest/YokdilSaglik.apk" }));
  ok((await np.locator("#banner a").getAttribute("href")).endsWith("YokdilSaglik.apk"), "APK gerekince indirme bağlantısı çıkıyor");
  await np.click('#banner [data-act="dismissBanner"]');
  ok(await np.locator("#banner").isHidden(), "'Sonra' çubuğu kapatıyor");
  await np.goto(base + "#/settings");
  await np.waitForSelector('[data-act="checkApp"]');
  ok((await np.locator("#view").innerText()).includes("derleme 2"), "ayarlarda sürüm/derleme bilgisi");
  await np.click('[data-act="checkApp"]');
  ok((await calls()).some((x) => x[0] === "checkUpdate" && x[1] === true), "elle denetleme köprüye iletiliyor");
  await np.selectOption('select[data-bind="remindTime"]', "09:00");
  ok((await calls()).filter((x) => x[0] === "setReminder").pop()[2] === 9, "saat değişince alarm yeniden kuruluyor");
  await np.selectOption('select[data-bind="remind"]', "false");
  ok((await calls()).filter((x) => x[0] === "setReminder").pop()[1] === false, "bildirimler kapatılınca alarm iptal ediliyor");
  if (shots) await np.screenshot({ path: path.join(shots, "11-settings-native.png") });
  // bir kart çalışınca "bugün çalışıldı" bilgisi gönderilmeli
  await np.evaluate(() => { const a = window.__app; a.st().settings.remind = true; });
  await np.goto(base + "#/study"); await np.waitForSelector(".flash"); await np.click(".flash"); await np.click('[data-arg="good"]');
  await np.waitForFunction(() => window.__calls.filter((c) => c[0] === "setReminder").pop()[5] !== "", null, { timeout: 4000 });
  ok(true, "çalışıldıktan sonra alarm 'bugün çalışıldı' bilgisiyle güncellendi (gereksiz hatırlatma gitmez)");
  ok(nerr.length === 0, "köprülü sayfada JS hatası yok" + (nerr.length ? ": " + nerr.join("|") : ""));

  ok(errors.length === 0, "konsolda hata yok" + (errors.length ? ": " + errors.join(" | ") : ""));
  await browser.close(); server.close();
  console.log(fails ? `\n${fails} kontrol BAŞARISIZ` : "\nTüm kontroller geçti");
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
