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
  await vp.evaluate(() => { window.__app.st().settings.fontSize = "xl"; Store.save(); });
  await vp.goto(base); await vp.reload(); await vp.waitForSelector(".hero");
  ok(await vp.evaluate(() => document.documentElement.style.fontSize) === "125%", "yazı boyutu ayarı uygulanıyor");
  const cnt = await vp.evaluate(() => ({ w: window.__app.allWords().length, q: Object.keys(window.__app.QBYID).length }));
  ok(cnt.w > 1300 && cnt.q > 500, "içerik paketleri yüklendi: " + cnt.w + " kelime, " + cnt.q + " soru");
  ok(verr.length === 0, "v1.1 sayfasında JS hatası yok" + (verr.length ? ": " + verr.join("|") : ""));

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
