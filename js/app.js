/* YÖKDİL Sağlık — ana uygulama. Sunucu yok; veri cihazda (localStorage). */
(function () {
  "use strict";
  const S = Store;
  const st = () => S.state;
  const DAY = 86400000;
  const INTERVALS = [0, 1, 2, 4, 8, 16, 32]; // kutuya göre gün
  const APP_VERSION = "2.3.0";
  const ic = window.UI.icon;

  /* ================= Yardımcılar ================= */
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const LET = ["A", "B", "C", "D", "E"];
  const isCore = (cat) => cat === "h" || cat === "a" || cat === "u";
  const isDeck = (cat) => cat === "pv" || cat === "prep" || cat === "conn";   // phrasal verb, edat, bağlaç: kendi destelerinde çalışılır
  const catName = (c) => (c === "u" ? "Kendi kelimem" : c === "pv" ? "Phrasal verb" : c === "prep" ? "Preposition" : c === "conn" ? "Bağlaç" : c === "past" ? "Çıkmış soru" : window.TOPICS[c] || (c === "env" ? "Çevre" : c));

  function speak(text) {
    if (!st().settings.tts) return;
    try {
      if (window.AndroidBridge && window.AndroidBridge.speak) { window.AndroidBridge.speak(String(text)); return; }
      if ("speechSynthesis" in window) {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(String(text));
        u.lang = "en-US"; u.rate = 0.9;
        speechSynthesis.speak(u);
      }
    } catch (e) { /* ses yoksa sessizce geç */ }
  }

  let longSpeech = false;   // "Metni dinle" sürüyor olabilir
  function stopSpeech() {
    if (!longSpeech) return;
    longSpeech = false;
    try {
      if (window.AndroidBridge && window.AndroidBridge.speak) window.AndroidBridge.speak(" ");   // kuyruğu boşaltır
      else if ("speechSynthesis" in window) speechSynthesis.cancel();
    } catch (e) { /* ses yoksa sessizce geç */ }
  }
  const speakLong = (text) => { speak(text); longSpeech = !!st().settings.tts; };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") stopSpeech(); });

  let toastTimer;
  function toast(msg) {
    let t = $("#toast");
    if (!t) { t = document.createElement("div"); t.id = "toast"; document.body.appendChild(t); }
    t.textContent = msg; t.className = "show";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.className = ""; }, 2200);
  }

  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(() => true, () => fallbackCopy(text));
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
    ta.remove();
    return ok;
  }

  /* ================= Veri hazırlığı ================= */
  const PACKS = window.PACKS || [];
  const TR_EXTRA = window.TR_EXTRA || {};
  const toWord = (a, cat) => ({ id: a[0], w: a[0], pos: a[1], tr: a[2], syn: a[3] || "", ex: a[4] || "", exTr: a[5] || "", cat: cat || a[6], ant: a[7] || "" });
  const BASE_DECK = [];
  const BASE_IDS = new Set();
  [window.VOCAB].concat(PACKS.map((p) => p.vocab || [])).forEach((list) => list.forEach((a) => {
    const k = String(a[0]).toLowerCase();
    if (!BASE_IDS.has(k)) { BASE_IDS.add(k); BASE_DECK.push(toWord(a)); }
  }));
  /* ---- Konu desteleri (js/data/decks.js) ---- */
  const DK = window.DECKS || { pv: [], prep: [], conn: [], exam: { yokdil: [], yds: [] } };
  const DECK_WORDS = [];
  const item = (o) => DECK_WORDS.push(Object.assign({ syn: "", ant: "" }, o));
  const unbrace = (t) => t.replace(/[{}]/g, ""), gap = (t) => t.replace(/\{[^}]+\}/g, "______");
  DK.pv.forEach((a) => item({ id: "pv:" + a[0], w: a[0], pos: "phrasal verb", tr: a[1], syn: a[2], ex: a[3], exTr: a[4], cat: "pv" }));
  DK.prep.forEach((a) => item({ id: "pr:" + a[0], w: a[0], pos: "preposition", tr: a[1], ex: unbrace(a[2]), blank: gap(a[2]), ans: /\{([^}]+)\}/.exec(a[2])[1], alt: a[4].split(" "), exTr: a[3], cat: "prep" }));
  DK.conn.forEach((a) => item({ id: "cn:" + a[0], w: a[0], pos: "bağlaç", type: a[1], group: a[2], tr: a[3], ex: unbrace(a[4]), blank: gap(a[4]), exTr: a[5], alt: a[6].split(";"), cat: "conn",
    syn: a[2] === "pair" ? "" : DK.conn.filter((b) => b[2] === a[2] && b[0] !== a[0]).slice(0, 4).map((b) => b[0]).join(", ") }));
  function generalWords() {
    return BASE_DECK.concat(st().custom.filter((a) => !BASE_IDS.has(String(a[0]).toLowerCase())).map((a) => toWord(a, "u")));
  }
  function allWords() { return generalWords().concat(DECK_WORDS); }
  const unseenCount = () => generalWords().filter((w) => !st().cards[w.id]).length;
  const wordMap = () => { const m = {}; allWords().forEach((w) => { m[w.id.toLowerCase()] = w; }); return m; };

  const QBYID = {};
  const SINGLES = [];
  const SETS = [];
  const addSingle = (type, r, i, prefix) => {
    const q = { id: prefix + type + (i + 1), type, q: r[0], o: r[1], a: LET.indexOf(r[2]), e: r[3], topic: r[4] || "h", tag: r[5] || "" };
    QBYID[q.id] = q; SINGLES.push(q);
  };
  Object.keys(window.QS_RAW).forEach((type) => window.QS_RAW[type].forEach((r, i) => addSingle(type, r, i, "")));
  PACKS.forEach((p) => Object.keys(p.q || {}).forEach((type) => p.q[type].forEach((r, i) => addSingle(type, r, i, p.id + "."))));
  const addSet = (s0) => {
    if (SETS.some((x) => x.id === s0.id)) return;
    const set = { id: s0.id, type: s0.type, source: s0.source || null, related: s0.related || "", level: s0.level || "", topic: s0.topic || "h", title: s0.title, text: s0.text, tr: s0.tr || TR_EXTRA[s0.id] || "", qs: [] };
    s0.qs.forEach((r, i) => {
      const q = { id: s0.id + "." + (i + 1), type: s0.type, q: r[0], o: r[1], a: LET.indexOf(r[2]), e: r[3], topic: set.topic, setId: s0.id, passage: s0.text, title: s0.title, n: i + 1 };
      QBYID[q.id] = q; set.qs.push(q);
    });
    SETS.push(set);
  };
  window.SETS_RAW.forEach(addSet);
  PACKS.forEach((p) => (p.sets || []).forEach(addSet));
  const totalQ = () => Object.keys(QBYID).length;

  /* ---- Okuma antolojisi (EPUB'lardan içe aktarılan metinler + sözlükçe) ---- */
  const ANTH = window.ANTHOLOGY || [];
  const anthKey = (ed, n) => ed.id + "." + n;
  const findPassage = (key) => {
    const m = /^(.+)\.(\d+)$/.exec(key || ""); if (!m) return null;
    const ed = ANTH.find((e) => e.id === m[1]); if (!ed) return null;
    const p = ed.passages.find((x) => x.n === +m[2]); return p ? { ed, p } : null;
  };
  const plain = (t) => t.replace(/\*\*/g, "");
  const anthRead = (ed, n) => (st().anth.read || {})[anthKey(ed, n)];
  function nextUnreadPassage() {
    for (const ed of ANTH) for (const p of ed.passages) if (!anthRead(ed, p.n)) return { ed, p };
    return null;
  }

  /* ================= Android köprüsü: uygulama güncellemesi ve hatırlatma ================= */
  const NB = () => window.AndroidBridge || null;
  let UPD = { state: "idle" };
  function nativeInfo() { try { return JSON.parse(NB().getInfo()); } catch (e) { return null; } }
  const pad2 = (n) => String(n).padStart(2, "0");
  const localDayNum = (d) => { const x = d || new Date(); return Math.floor(Date.UTC(x.getFullYear(), x.getMonth(), x.getDate()) / DAY); };
  const dailyCoreWords = () => BASE_DECK.filter((w) => w.cat === "h" || w.cat === "a");
  function reminderBody() {
    const due = dueWords().length;
    const fresh = Math.min(newSlotsToday(), unseenCount());
    const parts = [];
    if (due) parts.push(due + " kelime tekrarı");
    if (fresh) parts.push(fresh + " yeni kart");
    parts.push("10 soru");
    const tp = todaysPassage();
    const wd = wordOfDay();
    return "Bugünkü çalışma: " + parts.join(", ") + "." + (tp ? " Günün paragrafı: " + tp.set.title + "." : "") + " Günün kelimesi: " + wd.w + " — " + wd.tr.split(/[,;]/)[0] + ".";
  }
  function syncReminder() {
    const nb = NB(); if (!nb || !nb.setReminder) return;
    try {
      const s = st().settings, hm = String(s.remindTime || "20:00").split(":").map(Number);
      nb.setReminder(!!s.remind, hm[0] || 0, hm[1] || 0, reminderBody(), activityOf(S.today()) > 0 ? S.today() : "");
      if (nb.setUpdateNotify) nb.setUpdateNotify(!!s.notifyUpdates);
      if (nb.setWidgetWords) {
        const core = dailyCoreWords(), list = [];
        for (let i = 0; i < 30; i++) { const d = new Date(); d.setDate(d.getDate() + i); const w = core[localDayNum(d) % core.length]; list.push([S.dayKey(d), w.w, w.tr.split(/[,;]/)[0]]); }
        nb.setWidgetWords(JSON.stringify(list));
      }
      if (nb.setWidget) { const wd = wordOfDay(); nb.setWidget(wd.w, wd.tr.split(/[,;]/)[0], dueWords().length, Math.min(newSlotsToday(), unseenCount())); }
    } catch (e) { /* köprü yoksa sessiz geç */ }
  }
  let syncTimer;
  function syncSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(syncReminder, 1500); }
  let APK = null;   // {code, version, url, state, msg}
  function renderBanner() {
    const el = $("#banner"); if (!el) return;
    const u = UPD;
    let html = "";
    const later = (k) => '<button class="btn small ghost" data-act="dismissBanner" data-arg="' + k + '">Sonra</button>';
    if (u.state === "ready" && !u.dismissed) {
      html = "<div><b>Yeni sürüm hazır</b>" + (u.version ? " (v" + esc(u.version) + ")" : "") + (u.notes ? '<div class="muted">' + esc(u.notes).replace(/\n/g, "<br>") + "</div>" : "") + '</div><div class="bn-btns"><button class="btn small" data-act="applyUpdate">Yenile</button>' + later("web") + "</div>";
    } else if (APK && !APK.dismissed) {
      const can = NB() && NB().installUpdate;
      html = "<div><b>Uygulama güncellemesi" + (APK.version ? " " + esc(APK.version) : "") + '</b><div class="muted">' + esc(APK.msg || (can ? "Tek dokunuşla indirip kurabilirsin." : "Yeni APK'yı indirip bir kez elle kur; sonrakiler uygulama içinden kurulur.")) + '</div></div><div class="bn-btns">' +
        (can ? '<button class="btn small" data-act="installApk"' + (APK.state === "downloading" ? " disabled" : "") + ">Güncelle</button>" : '<a class="btn small" href="' + esc(APK.url) + '">İndir</a>') + later("apk") + "</div>";
    }
    el.hidden = !html;
    el.innerHTML = html;
  }
  /* Yeni APK var mı? (web tarafından denetlenir; eski APK'larda da çalışır) */
  async function checkApk() {
    const nb = NB(), url = (window.CONFIG || {}).contentUrl;
    if (!nb || !nb.getInfo || !url) return;
    try {
      const info = nativeInfo(); if (!info || !info.versionCode) return;
      const r = await fetch(url.replace("content/daily.json", "update.json") + "?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return;
      const m = await r.json();
      if (!(m.apkCode > info.versionCode) || !m.apk) return;
      if (APK && APK.code === m.apkCode) return;   // indirme durumu / "Sonra" korunur, yeniden kurulum başlatılmaz
      APK = { code: m.apkCode, version: m.apkName || "", url: m.apk };
      renderBanner();
      if (location.hash === "#/settings") rerender();
      if (st().settings.apkAuto && nb.installUpdate) nb.installUpdate(APK.url);
    } catch (e) { /* çevrimdışı */ }
  }
  window.onApkInstall = (o) => {
    if (!APK) return;
    APK.state = o.state; APK.dismissed = false;
    APK.msg = { downloading: "İndiriliyor…", permission: "İzin ekranında 'Bu kaynaktan izin ver'i aç, sonra tekrar Güncelle'ye dokun.", confirm: "Kurulum penceresinde onayla.", error: "Kurulamadı: " + (o.msg || "hata") }[o.state] || "";
    renderBanner();
    if (location.hash === "#/settings") rerender();
  };
  window.onNativeUpdate = (o) => {
    UPD = o || { state: "idle" };
    if (UPD.state === "apk" && UPD.url) APK = { url: UPD.url, version: UPD.version || "" };   // native taraf "yeni APK şart" dedi
    renderBanner();
    if (location.hash === "#/settings") rerender();
    if (UPD.state === "none") toast("Uygulama güncel");
    if (UPD.state === "error") toast("Güncelleme denetlenemedi: " + (UPD.msg || "hata"));
  };

  /* ================= Günlük paragraflar (internetten güncelleme) ================= */
  function loadDaily() {
    for (let i = SETS.length - 1; i >= 0; i--) if (SETS[i].daily) SETS.splice(i, 1);
    Object.keys(QBYID).forEach((k) => { if (k.indexOf("d-") === 0) delete QBYID[k]; });
    st().daily.filter((d) => d.date <= S.today()).forEach((d) => {   // gelecek tarihli paragraflar tarihi gelince görünür
      const id = "d-" + d.id;
      const set = { id, type: "reading", topic: d.topic, title: d.title, text: d.text, tr: d.tr || TR_EXTRA[id] || "", date: d.date, daily: true, qs: [] };
      d.qs.forEach((r, i) => {
        const q = { id: id + "." + (i + 1), type: "reading", q: r[0], o: r[1], a: LET.indexOf(r[2]), e: r[3], topic: d.topic, setId: id, passage: d.text, title: d.title, n: i + 1 };
        QBYID[q.id] = q; set.qs.push(q);
      });
      SETS.push(set);
    });
  }
  const dailySets = () => SETS.filter((s) => s.daily).sort((a, b) => b.date.localeCompare(a.date));
  function todaysPassage() {
    const list = dailySets();
    if (!list.length) return null;
    const exact = list.find((s) => s.date === S.today());
    if (exact) return { set: exact, label: "Bugünün paragrafları" };
    const newest = list[0];
    if (newest.date < S.today() && !st().seen.includes(newest.id)) return { set: newest, label: "Yeni paragraf" };
    return { set: list[localDayNum() % list.length], label: "Arşivden bir paragraf" };
  }
  let fetching = false;
  async function fetchDaily(manual) {
    const url = (window.CONFIG || {}).contentUrl;
    if (!url) { if (manual) toast("Güncelleme adresi tanımlı değil"); return null; }
    if (fetching) return null;
    fetching = true;
    try {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 12000);
      const r = await fetch(url + (url.indexOf("?") < 0 ? "?" : "&") + "t=" + Date.now(), { cache: "no-store", signal: ctrl.signal });
      clearTimeout(t);
      if (!r.ok) throw new Error(r.status === 404 ? "içerik dosyası bulunamadı (depo herkese açık mı?)" : "sunucu hatası " + r.status);
      const j = await r.json();
      if (!j || !Array.isArray(j.items)) throw new Error("dosya biçimi hatalı");
      const byId = {}; st().daily.forEach((d) => { byId[d.id] = d; });
      let added = 0, bad = 0;
      j.items.forEach((raw) => {
        const v = window.ContentValidate.item(raw);
        if (!v) { bad++; return; }
        if (!byId[v.id] && v.date <= S.today()) added++;
        byId[v.id] = v;
      });
      st().daily = Object.values(byId).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 300);
      st().lastFetch = Date.now(); S.save(); loadDaily();
      const newest = dailySets()[0];
      if (newest && NB() && NB().markDaily) NB().markDaily(newest.date);
      if (manual || added) toast(added ? added + " yeni paragraf yüklendi" : "Güncel: yeni paragraf yok");
      return { added, bad, total: st().daily.length };
    } catch (e) {
      if (manual) toast("Güncellenemedi: " + (e.name === "AbortError" ? "zaman aşımı" : e.message));
      return null;
    } finally { fetching = false; }
  }
  loadDaily();

  /* ================= İstatistik kaydı ================= */
  function recordAnswer(item, ok, ms) {
    const s = st(), day = S.day();
    day.qs++; if (ok) day.ok++;
    const t = s.tstat[item.type] || (s.tstat[item.type] = { n: 0, ok: 0 });
    t.n++; if (ok) t.ok++;
    if (ms > 0 && ms < 600000) { t.ms = (t.ms || 0) + ms; t.c = (t.c || 0) + 1; }
    day.t = day.t || {}; day.t[item.type] = (day.t[item.type] || 0) + 1;
    if (item.tag) { day.g = day.g || {}; day.g[item.tag] = (day.g[item.tag] || 0) + 1; }
    if (!item.ephemeral) {
      const q = s.qstat[item.id] || (s.qstat[item.id] = { n: 0, ok: 0, last: 0 });
      q.n++; if (ok) q.ok++; q.last = Date.now();
      const idx = s.wrong.indexOf(item.id);
      if (ok && idx >= 0) s.wrong.splice(idx, 1);
      if (!ok && idx < 0) s.wrong.push(item.id);
    } else if (!ok && item.wordId && s.cards[item.wordId]) {
      s.cards[item.wordId].due = Date.now(); s.cards[item.wordId].b = 0;
    }
    S.save(); syncSoon();
  }

  const activityOf = (key) => { const d = st().days[key]; return d ? d.cards + d.qs : 0; };
  /* Seri: her 7 günde bir boş gün "joker" sayılır (seriyi bozmaz). */
  function streak() {
    const d = new Date(); let n = 0, lastGap = -99, i = 0;
    if (!activityOf(S.dayKey(d))) { d.setDate(d.getDate() - 1); i = 1; }
    for (let guard = 0; guard < 400; guard++, i++) {
      if (activityOf(S.dayKey(d)) > 0) n++;
      else {
        const prev = new Date(d); prev.setDate(prev.getDate() - 1);
        if (i - lastGap >= 7 && activityOf(S.dayKey(prev)) > 0) lastGap = i; else break;
      }
      d.setDate(d.getDate() - 1);
    }
    return n;
  }
  function longestStreak() {
    const keys = Object.keys(st().days).filter((k) => activityOf(k) > 0).sort();
    let best = 0, cur = 0, prev = null;
    keys.forEach((k) => { const dt = new Date(k + "T00:00:00"); cur = prev && Math.round((dt - prev) / DAY) === 1 ? cur + 1 : 1; prev = dt; best = Math.max(best, cur); });
    return best;
  }
  function weekStats(off) {
    let cards = 0, qs = 0, ok = 0, active = 0; const d = new Date(); d.setDate(d.getDate() - off);
    for (let i = 0; i < 7; i++) { const x = st().days[S.dayKey(d)]; if (x && x.cards + x.qs > 0) { active++; cards += x.cards; qs += x.qs; ok += x.ok; } d.setDate(d.getDate() - 1); }
    return { cards, qs, ok, active };
  }

  /* ================= Kelime kartları (aralıklı tekrar) ================= */
  const cardState = (w) => { const c = st().cards[w.id]; return !c ? "new" : c.b >= 4 ? "master" : "learn"; };
  function dueWords(list) {
    const now = Date.now(), cs = st().cards;
    const t = new Date(); t.setHours(24, 0, 0, 0);   // yarının başı: günü gelen kart, saatine bakılmadan tekrara düşer
    return (list || generalWords()).filter((w) => cs[w.id] && (cs[w.id].b > 0 ? cs[w.id].due < t.getTime() : cs[w.id].due <= now)).sort((a, b) => cs[a.id].due - cs[b.id].due);
  }
  function newSlotsToday() {
    const s = st();
    const used = s.intro.date === S.today() ? s.intro.n : 0;
    return Math.max(0, s.settings.newPerDay - used);
  }
  function pickNewWords(slots) {
    const unseen = generalWords().filter((w) => !st().cards[w.id]);
    const core = unseen.filter((w) => isCore(w.cat)).sort((a, b) => (b.cat === "u") - (a.cat === "u")), other = unseen.filter((w) => !isCore(w.cat));   // kendi eklediklerin önce
    const ratio = st().settings.otherRatio / 100;
    let nOther = Math.min(other.length, Math.round(slots * ratio));
    let nCore = Math.min(core.length, slots - nOther);
    nOther = Math.min(other.length, slots - nCore);
    return core.slice(0, nCore).concat(shuffle(other).slice(0, nOther));
  }
  function rateCard(word, r, deck) {
    const s = st(), now = Date.now();
    let c = s.cards[word.id];
    const day = S.day();
    if (!c) {
      c = s.cards[word.id] = { b: 0, due: 0, n: 0, ok: 0 };
      if (deck) {   // konu destesi çalışması: genel günlük yeni kart sınırını harcamaz
        if (s.introD.date !== S.today()) s.introD = { date: S.today() };
        s.introD[deck] = (s.introD[deck] || 0) + 1;
      } else {
        if (s.intro.date !== S.today()) s.intro = { date: S.today(), n: 0 };
        s.intro.n++;
      }
      day.newc++;
    }
    c.n++; day.cards++;
    const leech = (c.l || 0) >= 3 && c.b < 4;   // sık unutulan kart: aralıklar kısa tutulur
    if (r === "again") { c.b = 0; c.due = now + 10 * 60000; if (c.n > 1) c.l = (c.l || 0) + 1; }
    else if (r === "hard") { c.b = Math.max(1, c.b); c.due = now + Math.max(1, Math.ceil(INTERVALS[c.b] / 2)) * DAY; }
    else { c.ok++; c.b = Math.min(6, c.b + 1); c.due = now + (leech ? Math.min(INTERVALS[c.b], 2) : INTERVALS[c.b]) * DAY; if (c.b >= 4) c.l = 0; }
    st().bestStreak = Math.max(st().bestStreak || 0, streak());
    S.save(); syncSoon();
  }

  /* ================= Metinde kelime vurgulama ================= */
  function lookup(tok, map) {
    const t = tok.toLowerCase();
    const cands = [t];
    if (t.endsWith("ies")) cands.push(t.slice(0, -3) + "y");
    if (t.endsWith("ied")) cands.push(t.slice(0, -3) + "y");
    ["es", "s", "ed", "d", "ing", "ly"].forEach((suf) => { if (t.length > suf.length + 2 && t.endsWith(suf)) { const b = t.slice(0, -suf.length); cands.push(b); if (suf === "ing") cands.push(b + "e"); } });
    for (const c of cands) if (map[c]) return map[c];
    return null;
  }
  const STOP = new Set("that this with from have been were they their there would could about other these those into than then also such more most some when what will only over many much very both each even just like must said same make made does after before between through during while where whose being since until among within without should might still often because however which whom whether".split(" "));
  function hl(text, unk) {
    const map = wordMap(); let out = "", last = 0, m;
    const re = /[A-Za-z][A-Za-z'-]*/g;
    while ((m = re.exec(text))) {
      out += esc(text.slice(last, m.index));
      const w = lookup(m[0], map);
      if (w) out += '<span class="vw" data-act="word" data-arg="' + esc(w.id) + '">' + esc(m[0]) + "</span>";
      else if (unk && m[0].length >= 4 && !m[0].includes("'") && !STOP.has(m[0].toLowerCase())) out += '<span class="uw" data-act="unk" data-arg="' + esc(m[0]) + '">' + esc(m[0]) + "</span>";
      else out += esc(m[0]);
      last = m.index + m[0].length;
    }
    return out + esc(text.slice(last));
  }

  /* ================= Soru seçimi ================= */
  function unitsOf(types, tag) {
    const units = [];
    SINGLES.forEach((q) => { if (types.includes(q.type) && (!tag || q.tag === tag)) units.push({ items: [q], topic: q.topic }); });
    if (!tag) SETS.forEach((s) => { if (types.includes(s.type)) units.push({ items: s.qs, topic: s.topic }); });
    return units;
  }
  function priority(u) {
    let sum = 0;
    u.items.forEach((q) => {
      const s = st().qstat[q.id];
      if (st().wrong.includes(q.id)) sum += 3;
      else if (!s) sum += 2;
      else sum += (1 - s.ok / s.n) * 2 + (Date.now() - s.last > 3 * DAY ? 0.3 : 0);
    });
    return sum / u.items.length + Math.random() * 0.8;
  }
  function pickQuestions(types, count, tag, exact) {
    const all = unitsOf(types, tag).sort((a, b) => priority(b) - priority(a));
    const core = all.filter((u) => isCore(u.topic)), other = all.filter((u) => !isCore(u.topic));
    const targetOther = tag ? 0 : Math.round((count * st().settings.otherRatio) / 100);
    const fits = (u) => !exact || n + u.items.length <= count;
    const chosen = []; let n = 0;
    for (const u of other) { if (n >= targetOther) break; if (fits(u)) { chosen.push(u); n += u.items.length; } }
    for (const u of core) { if (n >= count) break; if (fits(u)) { chosen.push(u); n += u.items.length; } }
    if (n < count) for (const u of other) { if (n >= count) break; if (!chosen.includes(u) && fits(u)) { chosen.push(u); n += u.items.length; } }
    // setler kendi içinde sıralı kalır, birimlerin sırası karışır
    return shuffle(chosen).flatMap((u) => u.items);
  }

  const hasTr = (w) => w.tr && w.tr.indexOf("(anlam") !== 0;
  const weakest = (list, n) => shuffle(list).map((w) => { const c = st().cards[w.id]; return [w, (c ? c.b : -1) + Math.random() * 3]; }).sort((a, b) => a[1] - b[1]).slice(0, n).map((x) => x[0]);
  function makeVocabQuiz(n, only) {
    const words = generalWords().filter(hasTr);
    const pool = weakest((only || words).filter(hasTr), n);
    const first = (t) => t.split(/[,;]/)[0].trim();
    return pool.map((w, i) => {
      const toTR = i % 2 === 0;
      // çeldiriciler hedefle anlam ortaklığı taşımaz (tek doğru şık kalır)
      let bad = unrelated(w, words.filter((x) => x.pos === w.pos), 4);
      if (bad.length < 4) bad = unrelated(w, words, 4);
      const opts = shuffle([w].concat(bad));
      const info = w.w + " (" + w.pos + "): " + w.tr + (w.syn ? " — eş anlamlı: " + w.syn : "");
      return {
        id: "vq:" + w.id, ephemeral: true, wordId: w.id, type: "vq", topic: w.cat,
        q: toTR ? "“" + w.w + "”" + (w.pos ? " (" + w.pos + ")" : "") + " kelimesinin Türkçe karşılığı hangisidir?" : "“" + first(w.tr) + "” anlamına gelen İngilizce kelime hangisidir?",
        o: opts.map((x) => (toTR ? first(x.tr) : x.w)), a: opts.indexOf(w), e: info
      };
    });
  }

  /* ================= Konu desteleri: seçim ve testler ================= */
  const DECKS = {
    pv: { name: "Phrasal Verbs", ico: "bolt", hue: 1, quiz: "pvq", desc: DK.pv.length + " phrasal verb: Türkçe anlam, İngilizce karşılık ve sağlık örnekleri", src: "Anlamlar ve karşılıklar ydstime.com / bolkelime.com “115 Phrasal Verb” listesinden." },
    prep: { name: "Prepositions", ico: "target", hue: 2, quiz: "prq", desc: "susceptible to, rid of, in response to… gibi " + DK.prep.length + " edat kalıbı" },
    conn: { name: "Bağlaçlar", ico: "redo", hue: 3, quiz: "cnq", desc: "owing to, nevertheless, given that… " + DK.conn.length + " bağlaç ve edat öbeği" },
    syn: { name: "Eş anlamlılar", ico: "cards", hue: 4, quiz: "snq", desc: "Cümledeki sözcüğe anlamca en yakın olanı bul" },
    exam: { name: "Sınav kelimeleri", ico: "calendar", hue: 1, quiz: "vq", desc: "2026 Mart YÖKDİL Sağlık ve 2026 Kasım YDS sınavlarında geçen kelimeler" }
  };
  const examFilter = { src: "all" };
  function deckWords(id) {
    if (id === "syn") return generalWords().filter((w) => w.syn && hasTr(w) && !/^-|-$/.test(w.w))   /* ek ve öneklerin "eş anlamı" yoktur */
      .sort((a, b) => isCore(b.cat) - isCore(a.cat));
    if (id === "exam") {
      const map = wordMap(), src = examFilter.src;
      const names = src === "all" ? DK.exam.yokdil.concat(DK.exam.yds) : DK.exam[src];
      return Array.from(new Set(names.map((n) => map[n.toLowerCase()]).filter(Boolean)));
    }
    return DECK_WORDS.filter((w) => w.cat === id);
  }
  function newDeckSlots(id) {
    const s = st(), used = s.introD.date === S.today() ? s.introD[id] || 0 : 0;
    return Math.max(0, s.settings.newPerDay - used);
  }
  function deckQueue(id) {
    const list = deckWords(id);
    const due = dueWords(list).slice(0, 60);
    const fresh = list.filter((w) => !st().cards[w.id]).slice(0, newDeckSlots(id));
    return { due, fresh };
  }

  /* çeldirici seçimi: hedefle (dolaylı olarak da) anlam ortaklığı olmayan ögeler */
  const termsOf = (w) => {
    const out = new Set([w.w.toLowerCase()]);
    (w.syn + "," + w.tr).toLowerCase().split(/[,;/]|\b\d\.\s*/).forEach((t) => {
      t = t.replace(/\([^)]*\)/g, "").replace(/^\s*-[a-zçğıöşü]+\s+/, "").trim();
      if (t.length > 1) out.add(t);
    });
    if (/sonlandır|sona er|bitir|son ver|iptal|kaldır/.test(w.tr)) out.add("~son");   // Türkçede farklı yazılan "bitirmek" anlamları
    return out;
  };
  const overlaps = (a, b) => { for (const x of a) if (b.has(x)) return true; return false; };
  function unrelated(target, pool, n) {
    const all = pool.map((x) => [x, termsOf(x)]), t = termsOf(target), banned = new Set(t);
    for (let k = 0; k < 2; k++) all.forEach(([, tx]) => { if (overlaps(tx, banned)) tx.forEach((v) => banned.add(v)); });
    const out = [], used = new Set();
    for (const [x, tx] of shuffle(all)) {
      if (x.id === target.id || overlaps(tx, banned) || overlaps(tx, used)) continue;
      out.push(x); tx.forEach((v) => used.add(v));
      if (out.length === n) break;
    }
    return out;
  }
  const firstOf = (t) => t.split(/[,;]/)[0].replace(/^\s*\d\.\s*/, "").trim();
  const mkQ = (type, w, q, right, wrong, e) => {
    const o = shuffle([right].concat(wrong));
    return { id: type + ":" + w.id, ephemeral: true, wordId: w.id, type, topic: w.cat, q, o, a: o.indexOf(right), e };
  };
  // anlamca yakın bağlaç grupları: aynı ailedekiler birbirine çeldirici olmaz
  const FAMILY = { contrast: "karşıt", concession: "karşıt", compare: "karşıt", deny: "karşıt", replace: "karşıt", irrespective: "karşıt", addition: "ekleme", similar: "ekleme", exception: "ekleme",
    cause: "neden", means: "neden", basis: "neden", respect: "neden", time: "zaman", cond: "zaman" };
  const family = (w) => FAMILY[w.group] || w.group;
  function makeDeckItem(id, w, pool, i) {
    if (id === "pv") {
      const bad = unrelated(w, pool, 4), e = w.w + ": " + w.tr + " (" + w.syn + ") — " + w.ex;
      if (i % 3 === 0) return mkQ("pvq", w, "“" + w.w + "” fiilinin Türkçe anlamı hangisidir?", w.tr, bad.map((x) => x.tr), e);
      if (i % 3 === 1) return mkQ("pvq", w, "“" + w.w + "” fiiline anlamca en yakın seçenek hangisidir?", firstOf(w.syn), bad.map((x) => firstOf(x.syn)), e);
      return mkQ("pvq", w, "“" + w.tr + "” anlamına gelen phrasal verb hangisidir?", w.w, bad.map((x) => x.w), e);
    }
    if (id === "prep") return mkQ("prq", w, "Boşluğa uygun edatı seçin.\n\n" + w.blank, w.ans, w.alt, w.w + ": " + w.tr + ". " + w.exTr);
    if (id === "conn") {
      const e = w.w + ": " + w.tr + ". " + w.exTr;
      if (i % 3 !== 2) {   // boşluk doldurma: cümleye uymadığı elle denetlenmiş 4 çeldirici
        const cap = /(^|[.!?] )______/.test(w.blank) ? (t) => t.charAt(0).toUpperCase() + t.slice(1) : (t) => t;
        return mkQ("cnq", w, "Boşluğa uygun seçeneği bulun.\n\n" + w.blank, cap(w.w), w.alt.map(cap), e);
      }
      const other = pool.filter((x) => x.group !== "pair" && (w.group === "pair" || family(x) !== family(w)));
      return mkQ("cnq", w, "“" + w.w + "” ne anlama gelir?", w.tr, unrelated(w, other, 4).map((x) => x.tr), e);
    }
    // eş anlam
    const same = pool.filter((x) => x.pos === w.pos);
    let bad = unrelated(w, same, 4);
    if (bad.length < 4) bad = unrelated(w, pool, 4);
    const syns = w.syn.split(/,\s*/).filter(Boolean);
    return mkQ("snq", w, "“" + w.w + "” " + (w.w.includes(" ") ? "ifadesine" : "sözcüğüne") + " anlamca en yakın seçenek hangisidir?" + (w.ex ? "\n\n" + w.ex : ""),
      syns[0], bad.map((x) => firstOf(x.syn)), w.w + " = " + w.syn + " (" + w.tr + ")");
  }
  function makeDeckQuiz(id, n) {
    if (id === "exam") return makeVocabQuiz(n, deckWords("exam"));
    const pool = deckWords(id);
    return weakest(pool, n).map((w, i) => makeDeckItem(id, w, pool, i));
  }

  /* ================= Çıkmış sorular: kullanıcının yüklediği dosyadan, yalnızca bu cihazda ================= */
  const PAST_KEY = "yokdil.exams";
  let PAST = [];
  const PAST_Q = {};
  const MOCKS = (window.MOCKS || []).map((m) => Object.assign({ mock: true }, m));   // yeni yazılmış benzer denemeler (js/data/mocks.js)
  const examById = (id) => MOCKS.concat(PAST).find((x) => x.id === id);
  const qById = (id) => QBYID[id] || PAST_Q[id];
  const pastItem = (ex, x) => {
    const p = x.passage ? ex.passages[x.passage] : null;
    return { id: "osym:" + ex.id + ":" + x.no, past: true, examId: ex.id, no: x.no, type: "p:" + x.section, topic: "past", instr: x.instr || "", q: x.q, o: x.o, a: LET.indexOf(x.a),
      src: ex.name + " · Soru " + x.no, e: ex.mock ? (x.e || "") + " (Benzer deneme sorusu; gerçek sınavdan değildir.)" : "Kaynak: " + ex.name + ", " + x.no + ". soru (" + x.section + "). Doğru şık sınavın cevap anahtarındandır." + (x.note ? " Not: " + x.note : ""),
      origin: p && p.source ? p.source : null,
      passage: p ? p.text : "", title: p ? (p.kind === "cloze" ? "Cloze metni" : "Okuma parçası") + " · " + ex.name + " (Soru " + p.first + "–" + p.last + ")" : "" };
  };
  /* metnin bulunabilen asıl kaynağı: yalnızca https bağlantısı açılır */
  const originHTML = (o) => (o && o.label ? '<p class="muted src-note">🔎 ' + esc(o.label) + (/^https:\/\//.test(o.url || "") ? ' <a href="' + esc(o.url) + '" target="_blank" rel="noopener">Aç</a>' : "") + "</p>" : "");
  function buildPast() {
    Object.keys(PAST_Q).forEach((k) => delete PAST_Q[k]);
    MOCKS.concat(PAST).forEach((ex) => ex.questions.forEach((x) => { const it = pastItem(ex, x); PAST_Q[it.id] = it; }));
  }
  function readPack(text) {
    let d;
    try { d = JSON.parse(text); } catch (e) { throw new Error("Dosya okunamadı (JSON değil)"); }
    if (!d || d.type !== "yokdil-exam-pack" || !Array.isArray(d.exams) || !d.exams.length) throw new Error("Bu bir sınav dosyası değil");
    d.exams.forEach((ex) => {
      if (!ex || !/^[\w-]{1,40}$/.test(ex.id) || typeof ex.name !== "string" || !Array.isArray(ex.questions) || !ex.questions.length) throw new Error("Dosyada hatalı sınav kaydı var");
      ex.passages = ex.passages || {};
      ex.questions.forEach((x) => {
        const p = x.passage ? ex.passages[x.passage] : null;
        if (!Number.isInteger(x.no) || typeof x.q !== "string" || typeof x.section !== "string" || !Array.isArray(x.o) || x.o.length !== 5 ||
          x.o.some((o) => typeof o !== "string") || LET.indexOf(x.a) < 0 || (x.passage && !(p && typeof p.text === "string"))) throw new Error("Hatalı soru: " + ex.name + " " + x.no);
      });
    });
    return d.exams;
  }
  function importPack(text) {
    const list = readPack(text);
    const merged = PAST.filter((a) => !list.some((b) => b.id === a.id)).concat(list);
    try { localStorage.setItem(PAST_KEY, JSON.stringify(merged)); } catch (e) { throw new Error("Cihazda yer kalmadı"); }
    PAST = merged; buildPast();
    return list;
  }
  try { PAST = JSON.parse(localStorage.getItem(PAST_KEY) || "[]"); buildPast(); } catch (e) { PAST = []; buildPast(); }
  /* ---- güncellemeyle gelen şifreli kişisel sınav paketi (js/data/vault.js) ---- */
  const CODE_KEY = "yokdil.vaultCode", SEEN_KEY = "yokdil.vaultSeen";
  const vaultStamp = () => (window.VAULT ? window.VAULT.iv : "");
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  async function openVault(code) {
    const V = window.VAULT, clean = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!V || !window.crypto || !crypto.subtle) throw new Error("Bu cihazda şifre çözülemiyor");
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(clean), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey({ name: "PBKDF2", hash: "SHA-256", salt: b64(V.salt), iterations: V.iter }, base, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
    let plain;
    try { plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(V.iv) }, key, b64(V.data)); }
    catch (e) { throw new Error("Kod yanlış"); }
    const list = importPack(new TextDecoder().decode(plain));
    localStorage.setItem(CODE_KEY, clean); localStorage.setItem(SEEN_KEY, vaultStamp());
    return list;
  }
  // kod bir kez girildiyse, sonraki güncellemelerle gelen yeni paket kendiliğinden açılır
  function autoVault() {
    const code = localStorage.getItem(CODE_KEY);
    if (!code || !window.VAULT || localStorage.getItem(SEEN_KEY) === vaultStamp()) return;
    openVault(code).then((list) => { toast(list.length + " sınav güncellendi"); if (/^(#\/(past|practice)?)?$/.test(location.hash)) rerender(); }).catch(() => {});
  }
  function startPast(examId, sel) {
    const ex = examById(examId); if (!ex) return;
    let qs = ex.questions;
    if (sel.startsWith("s:")) qs = qs.filter((x) => x.section === sel.slice(2));
    else if (sel.startsWith("p:")) qs = qs.filter((x) => x.passage === sel.slice(2));
    const items = qs.map((x) => pastItem(ex, x)), exam = sel === "exam";
    startQuiz(items, exam ? "exam" : "practice", ex.name, exam ? items.length * 135 : 0);
  }
  /* sınav kelimelerinin hangi sınavda geçtiği */
  const EXAM_NAMES = { yokdil: "2026 Mart YÖKDİL Sağlık Bilimleri", yds: "2026 Kasım YDS" };
  const EXAM_OF = {};
  Object.keys(EXAM_NAMES).forEach((k) => DK.exam[k].forEach((w) => { const key = w.toLowerCase(); (EXAM_OF[key] = EXAM_OF[key] || []).push(EXAM_NAMES[k]); }));
  const examNote = (w) => (EXAM_OF[w.id.toLowerCase()] ? '<div class="muted src-note">📌 Geçtiği sınav: ' + esc(Array.from(new Set(EXAM_OF[w.id.toLowerCase()])).join(" ve ")) + "</div>" : "");

  /* ================= Oturum durumları ================= */
  let Q = null;       // soru oturumu
  let LAST = null;    // son sonuç
  let STUDY = null;   // kart oturumu
  let timer = null;
  const prefs = { types: new Set(["vocab", "grammar", "sentence", "trans_en", "trans_tr", "paracomp", "odd", "cloze", "reading"]), count: 10 };
  const filters = { cat: "all", q: "" };

  let overwriteArmed = false;
  function saveSession() {
    st().session = Q ? { mode: Q.mode, label: Q.label, items: Q.items, i: Q.i, ans: Q.ans, spent: Q.spent, start: Q.start, limit: Q.limit } : null;
    S.save();
  }
  function startQuiz(items, mode, label, limit) {
    if (!items.length) { toast("Bu seçimde soru yok"); return; }
    const old = st().session;
    if (old && old.mode === "exam" && !overwriteArmed) {
      overwriteArmed = true; setTimeout(() => { overwriteArmed = false; }, 5000);
      toast("Yarım kalan sınavın silinecek. Yine de başlamak için tekrar dokun."); return;
    }
    overwriteArmed = false;
    Q = { mode, items, i: 0, ans: new Array(items.length).fill(null), spent: new Array(items.length).fill(0), shownAt: 0, label, start: Date.now(), limit: limit || 0, confirm: false };
    saveSession();
    if (location.hash === "#/quiz") rerender(); else location.hash = "#/quiz";
  }
  function resumeQuiz() {
    const o = st().session; if (!o) return;
    Q = Object.assign({ shownAt: 0, confirm: false }, JSON.parse(JSON.stringify(o)));
    if (Q.mode === "exam" && remaining() <= 0) { finishQuiz(); return; }
    location.hash = "#/quiz";
  }
  const redirect = (h) => location.replace("#/" + h);

  /* ================= Görünümler ================= */
  const VIEWS = {};
  const headerBar = (title, back, right) =>
    '<header class="bar">' + (back ? '<button class="icon" data-act="back" aria-label="Geri">' + ic("back") + "</button>" : "") +
    "<h1>" + esc(title) + '</h1><div class="right">' + (right || "") + '<button class="icon" data-act="appearance" aria-label="Görünüm ve yazı boyutu">' + ic("type") + "</button></div></header>";

  /* ---- Ana sayfa ---- */
  function wordOfDay() { const core = dailyCoreWords(); return core[localDayNum() % core.length]; }
  const validWrong = () => st().wrong.filter((id) => qById(id));
  function tagStats() {
    const m = {};
    SINGLES.forEach((q) => {
      if (!q.tag) return;
      const t = m[q.tag] || (m[q.tag] = { n: 0, ok: 0, tot: 0 }), qs = st().qstat[q.id];
      t.tot++; if (qs) { t.n += qs.n; t.ok += qs.ok; }
    });
    return m;
  }
  function examPlan() {
    const ed = st().settings.examDate;
    if (!ed) return null;
    const days = Math.round((new Date(ed + "T00:00:00") - new Date(new Date().toDateString())) / DAY);
    if (isNaN(days) || days < 0) return null;
    const unseenW = unseenCount();
    const unseenQ = Object.keys(QBYID).filter((k) => !st().qstat[k]).length;
    const newPerDay = days <= 7 ? 0 : Math.max(5, Math.min(40, Math.ceil(unseenW / Math.max(1, days - 7))));   // son hafta yalnızca tekrar
    const qPerDay = Math.max(10, Math.min(60, Math.ceil(unseenQ / Math.max(1, days - 3))));
    return { days, unseenW, unseenQ, newPerDay, qPerDay, goal: newPerDay * 2 + qPerDay };
  }
  function todayPlan() {
    const s = st(), day = s.days[S.today()] || {}, dt = day.t || {}, dg = day.g || {};
    const due = dueWords().length, newAvail = Math.min(newSlotsToday(), unseenCount());
    const tasks = [{ ico: "cards", t: "Kelime kartları", sub: due + " tekrar · " + newAvail + " yeni", act: "go", arg: "study", done: due === 0 && newAvail === 0 && (day.cards || 0) > 0 }];
    const ts = tagStats(), tags = Object.keys(ts).filter((k) => window.GRAMMAR.some((g) => g.id === k));
    const fixed = s.plan && s.plan.date === S.today() ? s.plan : null;
    const wk = (fixed && tags.includes(fixed.tag) && fixed.tag) || tags.filter((k) => ts[k].n >= 4 && ts[k].ok / ts[k].n < 0.8).sort((a, b) => ts[a].ok / ts[a].n - ts[b].ok / ts[b].n)[0]
      || tags.slice().sort((a, b) => ts[a].n - ts[b].n)[0];
    if (wk) { const g = window.GRAMMAR.find((x) => x.id === wk); tasks.push({ ico: "grammar", t: "Dil bilgisi: " + g.title, sub: ts[wk].n ? "%" + pct(ts[wk].ok, ts[wk].n) + " başarı · 8 soru" : "henüz çözülmedi · 8 soru", act: "startTag", arg: wk, done: (dg[wk] || 0) >= 8 }); }
    const types = Object.keys(window.QTYPES).filter((t) => t !== "grammar");
    const wt = (fixed && types.includes(fixed.type) && fixed.type) || types.filter((t) => s.tstat[t] && s.tstat[t].n >= 5 && s.tstat[t].ok / s.tstat[t].n < 0.75).sort((a, b) => s.tstat[a].ok / s.tstat[a].n - s.tstat[b].ok / s.tstat[b].n)[0]
      || types.slice().sort((a, b) => ((s.tstat[a] || {}).n || 0) - ((s.tstat[b] || {}).n || 0))[0];
    if (wt) tasks.push({ ico: "target", t: window.QTYPES[wt].name + " soruları", sub: s.tstat[wt] && s.tstat[wt].n ? "%" + pct(s.tstat[wt].ok, s.tstat[wt].n) + " başarı · 8 soru" : "henüz çözülmedi · 8 soru", act: "practiceType", arg: wt, done: (dt[wt] || 0) >= 8 });
    if (!fixed) { s.plan = { date: S.today(), tag: wk || "", type: wt || "" }; S.save(); }
    const tp = todaysPassage();
    if (tp) tasks.push({ ico: "book", t: "Okuma: " + tp.set.title, sub: tp.label, act: "open", arg: tp.set.id, done: !!day.read });
    const nx = nextUnreadPassage();
    if (nx) tasks.push({ ico: "book", t: "Antoloji: " + nx.p.title, sub: nx.p.level + " · " + nx.ed.label, act: "go", arg: "apass/" + anthKey(nx.ed, nx.p.n), done: !!day.anth });
    const wn = validWrong().length;
    if (wn) tasks.push({ ico: "redo", t: "Yanlışlarını tekrar et", sub: wn + " soru", act: "startWrong", arg: "", done: false });
    return tasks;
  }
  VIEWS.home = {
    tab: "home",
    render() {
      const s = st(), key = S.today(), act = activityOf(key), goal = s.settings.goal;
      const wod = wordOfDay(), plan = examPlan(), wk = weekStats(0), tasks = todayPlan();
      const done = tasks.filter((t) => t.done).length;
      const R = 34, C = 2 * Math.PI * R, prog = goal ? Math.min(1, act / goal) : 0;
      const due = dueWords().length, newAvail = Math.min(newSlotsToday(), unseenCount());
      const todays = dailySets().filter((x) => x.date === key);
      const h = new Date().getHours(), hello = h < 5 ? "İyi geceler" : h < 12 ? "Günaydın" : h < 18 ? "İyi günler" : "İyi akşamlar";
      const wrongN = validWrong().length, ses = s.session;
      const tile = (act_, arg, icon, hue, title, sub) => '<button class="card tile hue-' + hue + '" data-act="' + act_ + '" data-arg="' + arg + '"><span class="tile-ico">' + ic(icon) + "</span><b>" + title + '</b><span class="muted">' + sub + "</span></button>";
      return headerBar("YÖKDİL Sağlık", false,
        '<button class="icon" data-act="go" data-arg="stats" aria-label="İstatistik">' + ic("chart") + '</button><button class="icon" data-act="go" data-arg="settings" aria-label="Ayarlar">' + ic("gear") + "</button>") +
        '<section class="hero"><div class="hero-main"><div class="hello">' + hello + '</div><div class="hero-t">Bugün ' + act + " / " + goal + '</div><div class="hero-sub">kart + soru</div>' +
        '<div class="hero-chips"><span>' + ic("flame") + streak() + " günlük seri</span><span>" + ic("calendar") + "Bu hafta " + wk.active + "/7</span>" + (plan ? "<span>" + ic("timer") + (plan.days === 0 ? "Sınav bugün" : "Sınava " + plan.days + " gün") + "</span>" : "") + "</div></div>" +
        '<svg class="ring" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="' + R + '" class="ring-bg"/><circle cx="40" cy="40" r="' + R + '" class="ring-fg" stroke-dasharray="' + (C * prog).toFixed(1) + " " + C.toFixed(1) + '" transform="rotate(-90 40 40)"/><text x="40" y="46" text-anchor="middle" class="ring-t">' + Math.min(100, pct(act, goal)) + "%</text></svg></section>" +
        (ses ? '<section class="card resume"><div><b>Yarım kalan ' + (ses.mode === "exam" ? "sınav" : "test") + '</b><div class="muted">' + esc(ses.label) + " · " + ses.ans.filter((x) => x !== null).length + "/" + ses.items.length + ' yanıtlandı</div></div><div class="resume-btns"><button class="btn small" data-act="resume">Devam et</button><button class="btn small ghost" data-act="dropSession">Sil</button></div></section>' : "") +
        '<section class="grid2">' +
        tile("go", "study", "cards", 1, "Kelime çalış", due + " tekrar · " + newAvail + " yeni") +
        tile("quick", "", "bolt", 2, "Hızlı soru çöz", "10 karışık soru") +
        tile("go", "exam", "timer", 3, "Deneme sınavı", "20 / 40 / 80 soru") +
        tile("startWrong", "", "redo", 4, "Yanlışlarım", wrongN + " soru") +
        "</section>" +
        pastCard() +
        '<div class="sec-h pad"><h3>Konu desteleri</h3></div><div class="chips deck-chips">' + Object.keys(DECKS).map((k) => '<button class="chip" data-act="go" data-arg="deck/' + k + '">' + DECKS[k].name + "</button>").join("") + "</div>" +
        '<section class="card"><div class="sec-h"><h3>Bugünün planı</h3><span class="pill">' + done + "/" + tasks.length + '</span></div><div class="meter thin"><i style="width:' + pct(done, tasks.length) + '%"></i></div><ul class="plan">' + tasks.map((t) =>
          '<li class="' + (t.done ? "done" : "") + '"><button data-act="' + t.act + '" data-arg="' + esc(t.arg) + '"><span class="chk">' + (t.done ? "✓" : ic(t.ico)) + "</span><div><b>" + esc(t.t) + '</b><div class="muted">' + esc(t.sub) + "</div></div>" + ic("chev", "chev") + "</button></li>").join("") + "</ul></section>" +
        (todays.length ? '<div class="sec-h pad"><h3>Bugünün ' + todays.length + ' okuması</h3></div><div class="hscroll">' + todays.map((x) => '<button class="card mini" data-act="open" data-arg="' + x.id + '"><span class="pill">' + esc(catName(x.topic)) + "</span><b>" + esc(x.title) + '</b><span class="muted">' + x.qs.length + " soru" + (st().seen.includes(x.id) ? " · ✓ okundu" : "") + "</span></button>").join("") + "</div>" : "") +
        (plan ? '<section class="card"><b>📅 ' + (plan.days === 0 ? "Sınav bugün!" : "Sınava " + plan.days + " gün kaldı") + '</b><div class="muted">' + plan.unseenW + " yeni kelime ve " + plan.unseenQ + " yeni soru kaldı. Önerilen: günde <b>" + plan.newPerDay + "</b> yeni kart + <b>" + plan.qPerDay + "</b> soru" + (plan.days <= 7 ? " (son hafta yalnızca tekrar)" : "") + ".</div>" +
          (s.settings.newPerDay !== plan.newPerDay || s.settings.goal !== plan.goal ? '<button class="btn small" data-act="applyPlan">Planı uygula</button>' : '<div class="muted">✔ Plan uygulanıyor.</div>') + "</section>"
          : '<button class="card row" data-act="go" data-arg="settings"><div><b>Sınav tarihini gir</b><div class="muted">Günlük kart ve soru hedefini sana göre hesaplayayım.</div></div>' + ic("chev", "chev") + "</button>") +
        '<section class="card wod"><div class="sec-h"><span class="muted">Günün kelimesi</span><button class="icon" data-act="speak" data-arg="' + esc(wod.w) + '" aria-label="Dinle">' + ic("sound") + '</button></div><div class="wod-w">' + esc(wod.w) + '</div><div class="muted">' + esc(wod.pos) + '</div><div class="wod-tr">' + esc(wod.tr) + '</div><div class="ex">' + esc(wod.ex) + "</div></section>";
    }
  };

  /* ---- Kelime ana sayfa ---- */
  VIEWS.vocab = {
    tab: "vocab",
    render() {
      const ws = generalWords(), s = st();
      const n = { new: 0, learn: 0, master: 0 };
      ws.forEach((w) => { n[cardState(w)]++; });
      const due = dueWords().length;
      return headerBar("Kelime") +
        '<section class="card"><div class="stats3"><div><b>' + n.new + '</b><span>Yeni</span></div><div><b>' + n.learn + '</b><span>Öğreniliyor</span></div><div><b>' + n.master + "</b><span>Pekişti</span></div></div>" +
        '<div class="meter"><i style="width:' + pct(n.master, ws.length) + '%"></i></div><div class="muted">' + ws.length + " kelimenin %" + pct(n.master, ws.length) + " pekişti</div></section>" +
        '<button class="btn big" data-act="go" data-arg="study">Kartları çalış (' + due + " tekrar + " + Math.min(newSlotsToday(), unseenCount()) + ' yeni)</button>' +
        '<button class="btn ghost big" data-act="vocabQuiz">Kelime testi (10 soru)</button>' +
        '<button class="btn ghost big" data-act="go" data-arg="words">Kelime listesi ve kendi kelimelerim</button>' +
        '<h3 class="pad">Konu desteleri</h3><section class="grid2">' + Object.keys(DECKS).map((k) => {
          const d = DECKS[k], list = deckWords(k), seen = list.filter((w) => s.cards[w.id]).length;
          return '<button class="card tile hue-' + d.hue + '" data-act="go" data-arg="deck/' + k + '"><span class="tile-ico">' + ic(d.ico) + "</span><b>" + d.name + '</b><span class="muted">' + seen + " / " + list.length + " çalışıldı</span></button>";
        }).join("") + "</section>" +
        '<p class="foot">Günde ' + s.settings.newPerDay + " yeni kart. Bildikçe aralıklar uzar (1-2-4-8-16-32 gün).</p>";
    }
  };

  /* ---- Kart çalışma ---- */
  const reEsc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  function blankSentence(w) {
    if (w.blank) return w.blank;
    if (!w.ex) return null;
    const re = new RegExp("\\b" + reEsc(w.w) + "\\w{0,4}\\b", "i");
    return re.test(w.ex) ? w.ex.replace(re, "______") : null;
  }
  function cardDir(w) {
    if (w.cat === "prep") return "ctx";   // edat kartında soru, boşluklu cümledir
    let d = st().settings.cardDir || "en";
    if (d === "mix") { const m = STUDY.dirs || (STUDY.dirs = {}); d = m[w.id] || (m[w.id] = ["en", "tr", "ctx"][Math.floor(Math.random() * 3)]); }
    return d === "ctx" && !blankSentence(w) ? "en" : d;
  }
  function hintFor(w, leech, typing) {
    if (leech) return '<div class="hint">İpucu: ' + esc(w.w[0]) + " " + "_ ".repeat(Math.max(0, w.w.length - 1)) + "(" + w.w.length + " harf)" + (w.syn ? " · ≈ " + esc(w.syn) : "") + "</div>";
    return typing ? '<div class="hint">(' + w.w.length + " harf)</div>" : "";
  }
  VIEWS.study = {
    tab: "vocab", full: true,
    render(arg) {
      const deck = DECKS[arg] ? arg : "";
      if (STUDY && (STUDY.day !== S.today() || STUDY.deck !== deck)) STUDY = null;
      if (!STUDY) {
        const dq = deck ? deckQueue(deck) : null;
        const queue = dq ? dq.due.concat(dq.fresh) : dueWords().slice(0, 60).concat(pickNewWords(newSlotsToday()));
        STUDY = { day: S.today(), deck, queue, i: 0, flip: false, total: queue.length, again: 0, good: 0, hard: 0, dirs: {}, typed: null };
      }
      const S_ = STUDY;
      if (S_.i >= S_.queue.length) {
        const d = S_;
        STUDY = null;
        return headerBar("Kelime", true) +
          '<section class="card center"><div class="big-emoji">' + (d.total ? "🎉" : "👌") + "</div><h2>" + (d.total ? "Seans tamam!" : "Şimdilik çalışılacak kart yok") + "</h2>" +
          (d.total ? '<p class="muted">' + d.total + " kart · ✔ " + d.good + " · ~ " + d.hard + " · ✖ " + d.again + "</p>" : '<p class="muted">Yeni kart sınırına ulaştın ya da tekrar zamanı gelmedi. İstersen ayarlardan günlük yeni kart sayısını artır veya soru çöz.</p>') +
          (d.deck ? '<button class="btn" data-act="go" data-arg="deck/' + d.deck + '">' + DECKS[d.deck].name + '</button> <button class="btn ghost" data-act="deckQuiz" data-arg="' + d.deck + '">Test çöz</button></section>'
                  : '<button class="btn" data-act="go" data-arg="vocab">Kelime sayfası</button> <button class="btn ghost" data-act="quick">Soru çöz</button></section>');
      }
      const w = S_.queue[S_.i], c = st().cards[w.id];
      const leech = !!c && (c.l || 0) >= 3, dir = cardDir(w), typing = !!st().settings.cardType && dir !== "en" && w.cat !== "prep";
      const pill = '<div class="fc-pills">' + (!c ? '<span class="pill new">Yeni</span>' : '<span class="pill">Kutu ' + c.b + "</span>") + (leech ? ' <span class="pill bad">Zor kart</span>' : "") + "</div>";
      let front;
      if (dir === "tr") front = '<div class="fc-tr">' + esc(w.tr) + '</div><div class="muted">' + esc(w.pos) + "</div>" + (S_.flip ? "" : hintFor(w, leech, typing));
      else if (dir === "ctx") front = '<div class="ex big">' + esc(blankSentence(w)) + "</div>" + (w.exTr ? '<div class="ex-tr">' + esc(w.exTr) + "</div>" : "") + (S_.flip ? "" : hintFor(w, leech, typing));
      else front = '<div class="fc-w">' + esc(w.w) + '</div><div class="muted">' + esc(w.pos) + "</div>" + (leech && w.ex && !S_.flip ? '<div class="ex">' + esc(w.ex) + "</div>" : "");
      const typedOk = S_.typed != null && S_.typed !== "" && S_.typed.toLowerCase() === w.w.toLowerCase();
      const typedBad = S_.typed != null && S_.typed !== "" && !typedOk;
      const back = (dir !== "en" ? '<div class="fc-w">' + esc(w.w) + '</div><div class="muted">' + esc(w.pos) + "</div>" : "") +
        (dir !== "tr" ? '<div class="fc-tr">' + esc(w.tr) + "</div>" : "") +
        (S_.typed ? '<div class="' + (typedOk ? "pill new" : "pill bad") + '">' + (typedOk ? "✔ Doğru yazdın" : "✖ Yazdığın: " + esc(S_.typed)) + "</div>" : "") +
        (w.syn ? '<div class="fc-syn">≈ ' + esc(w.syn) + "</div>" : "") + (w.ant ? '<div class="fc-syn">≠ ' + esc(w.ant) + "</div>" : "") +
        (w.ex ? '<div class="ex">' + hl(w.ex) + "</div>" + (w.exTr && dir !== "ctx" ? '<div class="ex-tr">' + esc(w.exTr) + "</div>" : "") : "");
      const showSpeak = dir === "en" || S_.flip;
      return headerBar("Kart " + (S_.i + 1) + "/" + S_.queue.length, true, (S_.undo ? '<button class="icon" data-act="undo" aria-label="Son puanı geri al">' + ic("undo") + "</button>" : "") + '<span class="pill">' + esc(catName(w.cat)) + "</span>") +
        '<div class="progress"><i style="width:' + pct(S_.i, S_.queue.length) + '%"></i></div>' +
        '<section class="card flash zoomable"' + (typing && !S_.flip ? "" : ' data-act="flip"') + ">" + pill + (showSpeak ? '<button class="icon spk" data-act="speak" data-arg="' + esc(w.w) + '" aria-label="Dinle">' + ic("sound") + "</button>" : "") + front +
        (S_.flip ? '<hr class="sep">' + back : (typing ? "" : '<div class="tap">Cevabı görmek için dokun</div>')) + "</section>" +
        (S_.flip
          ? '<div class="rate"><button class="btn bad' + (typedBad ? " suggest" : "") + '" data-act="rate" data-arg="again">Bilmiyorum</button><button class="btn mid" data-act="rate" data-arg="hard">Zor</button><button class="btn good' + (typedOk ? " suggest" : "") + '" data-act="rate" data-arg="good">Biliyorum</button></div>'
          : (typing ? '<input id="typed" class="search" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="İngilizcesini yaz"><button class="btn big" data-act="flip">Kontrol et</button>'
                    : '<button class="btn big" data-act="flip">Cevabı göster</button>'));
    }
  };

  /* ---- Kelime listesi ---- */
  function wordList() {
    const f = filters, q = f.q.trim().toLowerCase();
    return allWords().filter((w) => {
      if (f.cat === "core" && !(w.cat === "h" || w.cat === "a")) return false;
      if (f.cat === "other" && (isCore(w.cat) || isDeck(w.cat))) return false;
      if (f.cat === "u" && w.cat !== "u") return false;
      if (f.cat === "learn" && cardState(w) === "new") return false;
      if (f.cat === "leech" && !((st().cards[w.id] || {}).l >= 3)) return false;
      return !q || w.w.toLowerCase().includes(q) || w.tr.toLowerCase().includes(q);
    });
  }
  function wordListHTML() {
    const list = wordList();
    return '<div class="muted pad">' + list.length + ' kelime</div><ul class="list">' + list.slice(0, 400).map((w) =>
      '<li data-act="word" data-arg="' + esc(w.id) + '"><span class="dot ' + cardState(w) + '"></span><div><b>' + esc(w.w) + '</b> <span class="muted">' + esc(w.pos) + "</span><br><span>" + esc(w.tr) + "</span></div></li>").join("") +
      "</ul>" + (list.length > 400 ? '<p class="foot">İlk 400 kelime gösteriliyor; aramayı daralt.</p>' : "");
  }
  const updateWordList = () => { const el = $("#wlist"); if (el) el.innerHTML = wordListHTML(); };
  VIEWS.words = {
    tab: "vocab",
    render() {
      const f = filters;
      const chip = (id, name) => '<button class="chip' + (f.cat === id ? " on" : "") + '" data-act="wfilter" data-arg="' + id + '">' + name + "</button>";
      return headerBar("Kelime listesi", true) +
        '<input class="search" id="wsearch" type="search" placeholder="Ara: kelime veya anlam" value="' + esc(f.q) + '" data-bind="wq" autocomplete="off">' +
        '<div class="chips">' + chip("all", "Tümü") + chip("core", "Sağlık/Akademik") + chip("other", "Diğer konular") + chip("learn", "Çalıştıklarım") + chip("leech", "Zor kartlar") + chip("u", "Kendi kelimelerim") + "</div>" +
        '<details class="card"><summary>➕ Kendi kelimeni ekle</summary><form id="addw" class="form"><input name="w" placeholder="İngilizce kelime" required><input name="tr" placeholder="Türkçe anlamı" required><input name="ex" placeholder="Örnek cümle (isteğe bağlı)"><button class="btn" type="submit">Ekle</button></form></details>' +
        '<div id="wlist">' + wordListHTML() + "</div>";
    }
  };

  /* ---- Konu destesi sayfası ---- */
  const deckFilter = { q: "" };
  function deckListHTML(id) {
    const q = deckFilter.q.trim().toLowerCase();
    const list = deckWords(id).filter((w) => !q || w.w.toLowerCase().includes(q) || w.tr.toLowerCase().includes(q) || w.syn.toLowerCase().includes(q));
    return '<div class="muted pad">' + list.length + ' öge</div><ul class="list">' + list.slice(0, 400).map((w) =>
      '<li data-act="word" data-arg="' + esc(w.id) + '"><span class="dot ' + cardState(w) + '"></span><div><b>' + esc(w.w) + "</b><br><span>" + esc(w.tr) + "</span>" + (id === "syn" || id === "pv" ? '<br><span class="muted">≈ ' + esc(w.syn) + "</span>" : "") + "</div></li>").join("") +
      "</ul>" + (list.length > 400 ? '<p class="foot">İlk 400 öge gösteriliyor; aramayı daralt.</p>' : "");
  }
  let lastDeck = "";
  VIEWS.deck = {
    tab: "vocab",
    render(arg) {
      const d = DECKS[arg];
      if (!d) { redirect("vocab"); return ""; }
      if (lastDeck !== arg) { lastDeck = arg; deckFilter.q = ""; }
      const list = deckWords(arg), n = { new: 0, learn: 0, master: 0 };
      list.forEach((w) => { n[cardState(w)]++; });
      const dq = deckQueue(arg);
      const chip = (id, name) => '<button class="chip' + (examFilter.src === id ? " on" : "") + '" data-act="examSrc" data-arg="' + id + '">' + name + "</button>";
      return headerBar(d.name, true) +
        (arg === "exam" ? '<div class="chips">' + chip("all", "İkisi de") + chip("yokdil", "YÖKDİL Sağlık") + chip("yds", "YDS") + "</div>" : "") +
        '<section class="card"><p class="muted">' + d.desc + '</p><div class="stats3"><div><b>' + n.new + '</b><span>Yeni</span></div><div><b>' + n.learn + '</b><span>Öğreniliyor</span></div><div><b>' + n.master + '</b><span>Pekişti</span></div></div><div class="meter"><i style="width:' + pct(n.master, list.length) + '%"></i></div></section>' +
        '<button class="btn big" data-act="go" data-arg="study/' + arg + '">Kartları çalış (' + dq.due.length + " tekrar + " + dq.fresh.length + " yeni)</button>" +
        '<button class="btn ghost big" data-act="deckQuiz" data-arg="' + arg + '">Test çöz (10 soru)</button>' +
        '<input class="search" id="dsearch" type="search" placeholder="Ara" value="' + esc(deckFilter.q) + '" data-bind="dq" autocomplete="off">' +
        '<div id="dlist">' + deckListHTML(arg) + "</div>" + (d.src ? '<p class="foot">' + d.src + "</p>" : "");
    }
  };

  /* ---- Çıkmış sorular ---- */
  const isSample = (x) => /^osym-ornek/.test(x.id);
  const pastCard = () => '<button class="card row" data-act="go" data-arg="past"><div><b>📄 Çıkmış sorular</b><div class="muted">' +
    (PAST.length ? PAST.reduce((n, x) => n + x.questions.length, 0) + " çıkmış soru açık" + (MOCKS.length ? " · " + MOCKS.length + " benzer deneme" : "") : (MOCKS.length ? MOCKS.length + " benzer deneme hazır · " : "") + (window.VAULT ? "gerçek sınavlar için kodunu gir" : "gerçek sınavlar için dosyanı yükle")) + '</div></div><span class="chev">›</span></button>';
  VIEWS.past = {
    tab: "practice",
    render() {
      const done = (ex) => {   // bu setten kaç soru çözüldü ve doğru oranı
        let k = 0, n = 0, ok = 0;
        ex.questions.forEach((x) => { const q = st().qstat[pastItem(ex, x).id]; if (q) { k++; n += q.n; ok += q.ok; } });
        return k ? " · " + k + " çözüldü · %" + pct(ok, n) + " doğru" : "";
      };
      const row = (ex) => '<button class="card row" data-act="go" data-arg="pexam/' + ex.id + '"><div><b>' + esc(ex.name) + '</b><div class="muted">' + ex.questions.length + " soru" + (Object.keys(ex.passages).length ? " · " + Object.keys(ex.passages).length + " metin" : "") + done(ex) + '</div></div><span class="chev">›</span></button>';
      const full = PAST.filter((x) => !isSample(x)), samples = PAST.filter(isSample);
      const rows = (full.length ? '<h3 class="pad">Sınavlarım</h3>' + full.map(row).join("") : "") +
        (samples.length ? '<h3 class="pad">ÖSYM’nin yayımladığı örnek sorular</h3>' + samples.map(row).join("") : "");
      const mocks = MOCKS.length ? '<h3 class="pad">Benzer denemeler (yeni yazılmış sorular)</h3>' + MOCKS.map(row).join("") : "";
      const locked = window.VAULT && localStorage.getItem(SEEN_KEY) !== vaultStamp();
      const unlock = window.VAULT && (locked || !PAST.length) ?
        '<section class="card"><h3 style="margin-top:0">🔒 Sınavlarını aç</h3><p class="muted">Güncellemeyle gelen kişisel sınav paketin şifreli. Sana verilen kodu bir kez gir.</p><input class="search" id="vcode" placeholder="XXXX-XXXX-XXXX-XXXX-XXXX" autocomplete="off" autocapitalize="characters" spellcheck="false"><p class="muted" id="verr" role="alert"></p><button class="btn big" data-act="vaultOpen">Aç</button></section>' : "";
      return headerBar("Çıkmış sorular", true) + rows + unlock + mocks +
        '<section class="card"><h3 style="margin-top:0">Sınav dosyası yükle</h3><p class="muted">Sana ayrıca gönderilen <b>.json</b> sınav dosyasını seç. Sorular yalnızca bu cihazda saklanır, internete gönderilmez.</p>' +
        '<label class="btn big filebtn">Dosya seç<input type="file" id="pfile" accept=".json,application/json"></label>' +
        '<details><summary>Dosya seçilemiyorsa: metni yapıştır</summary><textarea id="ptext" rows="4" placeholder="Dosyanın tüm içeriğini buraya yapıştır…"></textarea><button class="btn ghost" data-act="pastPaste">Metni yükle</button></details></section>' +
        '<section class="card"><p class="muted" style="margin-top:0">ÖSYM sınavları telif korumalıdır; bu yüzden sorular uygulamada açık olarak dağıtılmaz. Yayımlanan kitapçıklar için ÖSYM sitesine bakabilirsin.</p><a class="btn ghost" href="https://www.osym.gov.tr" target="_blank" rel="noopener">ÖSYM sitesini aç</a></section>';
    }
  };
  let pastDelArmed = "";
  VIEWS.pexam = {
    tab: "practice",
    render(arg) {
      const ex = examById(arg);
      if (!ex) { redirect("past"); return ""; }
      const sections = Array.from(new Set(ex.questions.map((x) => x.section)));
      const done = ex.questions.filter((x) => st().qstat["osym:" + ex.id + ":" + x.no]).length;
      const passages = Object.keys(ex.passages).map((k) => {
        const p = ex.passages[k];
        return '<button class="card row" data-act="pastStart" data-arg="' + ex.id + "|p:" + esc(k) + '"><div><b>' + (p.kind === "cloze" ? "Cloze metni" : "Okuma parçası") + " · Soru " + p.first + "–" + p.last + '</b><div class="muted">' + esc(p.text.slice(0, 90)) + '…</div></div><span class="chev">›</span></button>';
      }).join("");
      return headerBar(ex.name, true) +
        '<section class="card"><p class="muted" style="margin:0">' + ex.questions.length + " sorudan " + done + " tanesini çözdün. Her soruda sınav adı ve soru numarası yazar.</p></section>" +
        '<button class="btn big" data-act="pastStart" data-arg="' + ex.id + '|exam">Sınav modunda çöz · ' + ex.questions.length + " soru · " + Math.round((ex.questions.length * 135) / 60) + " dk</button>" +
        '<button class="btn ghost big" data-act="pastStart" data-arg="' + ex.id + '|all">Sırayla çöz (cevaplar hemen görünür)</button>' +
        '<section class="card"><h3 style="margin-top:0">Bölüme göre</h3><div class="chips">' + sections.map((s) => '<button class="chip" data-act="pastStart" data-arg="' + ex.id + "|s:" + esc(s) + '">' + esc(s) + " (" + ex.questions.filter((x) => x.section === s).length + ")</button>").join("") + "</div></section>" +
        (passages ? '<h3 class="pad">Metinler</h3>' + passages : "") +
        (ex.mock ? '<p class="foot">Bu sorular gerçek sınavdan değildir; sınavın soru türleri ve sırasına göre bu uygulama için yeni yazılmıştır.</p>' :
          '<button class="btn ghost" data-act="pastDelete" data-arg="' + ex.id + '">' + (pastDelArmed === ex.id ? "Emin misin? Tekrar dokun" : "Bu sınavı cihazdan sil") + "</button>");
    }
  };

  /* ---- Soru ana sayfa ---- */
  VIEWS.practice = {
    tab: "practice",
    render() {
      const s = st();
      const chip = (t) => {
        const ts = s.tstat[t];
        return '<button class="chip' + (prefs.types.has(t) ? " on" : "") + '" data-act="toggleType" data-arg="' + t + '">' + esc(window.QTYPES[t].name) + (ts && ts.n ? " · %" + pct(ts.ok, ts.n) : "") + "</button>";
      };
      return headerBar("Soru çöz") +
        '<section class="card"><h3>Soru türleri</h3><div class="chips">' + Object.keys(window.QTYPES).map(chip).join("") + "</div>" +
        '<h3>Soru sayısı</h3><div class="chips">' + [10, 20, 30].map((n) => '<button class="chip' + (prefs.count === n ? " on" : "") + '" data-act="setCount" data-arg="' + n + '">' + n + "</button>").join("") + "</div>" +
        '<p class="muted">Sağlık dışı konu oranı: %' + s.settings.otherRatio + " (Ayarlar). Daha önce yapmadığın ve yanlış yaptığın sorular öne alınır.</p>" +
        '<button class="btn big" data-act="startPractice">Başla</button></section>' +
        pastCard() +
        '<section class="card"><h3>Konu testleri</h3><div class="chips">' + Object.keys(DECKS).map((k) => '<button class="chip" data-act="deckQuiz" data-arg="' + k + '">' + DECKS[k].name + "</button>").join("") + "</div></section>" +
        '<section class="grid2"><button class="card tile" data-act="startWrong"><span class="tile-ico">♻️</span><b>Yanlışlarım</b><span class="muted">' + validWrong().length + ' soru</span></button>' +
        '<button class="card tile" data-act="go" data-arg="exam"><span class="tile-ico">⏳</span><b>Deneme sınavı</b><span class="muted">Süreli</span></button></section>' +
        '<p class="foot">Soru bankası: ' + totalQ() + " soru (özgün sorular; gerçek sınav sorusu değildir).</p>";
    }
  };

  /* ---- Deneme sınavı seçimi ---- */
  VIEWS.exam = {
    tab: "practice",
    render() {
      const last = st().exams.slice(-3).reverse();
      const mk = (n, label) => '<button class="btn big" data-act="startExam" data-arg="' + n + '">' + (label ? label + " · " : "") + n + " soru · " + Math.round((n * 135) / 60) + " dk</button>";
      return headerBar("Deneme sınavı", true) +
        '<section class="card"><p>Gerçek sınavdaki gibi: yanıt ver, süreyi yönet. Açıklamalar sınav bitince görünür. Soru başına ortalama <b>2 dk 15 sn</b> ayrılır.</p>' + mk(20) + mk(40) + (totalQ() >= 120 ? mk(80, "Tam deneme") + '<p class="muted">Tam deneme: 80 soru, 180 dk. Soru türü dağılımı gerçek sınava yaklaşık benzer olacak şekilde ayarlanmıştır; resmî dağılım değildir.</p>' : "") + "</section>" +
        (last.length ? '<section class="card"><h3>Son denemeler</h3><ul class="plain">' + last.map((e) => "<li>" + new Date(e.ts).toLocaleDateString("tr-TR") + " — <b>" + e.correct + "/" + e.total + "</b> (%" + pct(e.correct, e.total) + ") · " + Math.round(e.secs / 60) + " dk</li>").join("") + "</ul></section>" : "");
    }
  };

  /* ---- Soru oturumu ---- */
  VIEWS.quiz = {
    tab: "practice", full: true,
    render() {
      if (!Q) { redirect("practice"); return ""; }
      const it = Q.items[Q.i], exam = Q.mode === "exam";
      const sel = Q.ans[Q.i], answered = sel !== null;
      if (!Q.shownAt && (exam || !answered)) Q.shownAt = Date.now();
      const typeName = typeLabel(it.type);
      let passage = "";
      if (it.passage) {
        let html = exam ? esc(it.passage) : hl(it.passage, true);   // sınavda kelime yardımı yok
        if (it.type === "cloze") html = html.replace("(" + it.n + ") ------", "<mark>(" + it.n + ") ------</mark>");
        if (it.past) html = html.replace("(" + it.no + ") ----", "<mark>(" + it.no + ") ----</mark>");
        html = html.replace(/\n+/g, '</p><p lang="en">');
        passage = '<details class="card passage zoomable" open><summary>' + esc(it.title || "Metin") + '</summary><p lang="en">' + html + "</p>" + (it.past && !exam ? originHTML(it.origin) : "") + "</details>";
      }
      const stem = it.type === "cloze" || (it.past && /^\(\d+\)$/.test(it.q)) ? "Boşluk " + esc(it.q) : esc(it.q);
      const opts = it.o.map((o, i) => {
        let cls = "opt";
        if (!exam && answered) { if (i === it.a) cls += " right"; else if (i === sel) cls += " wrong"; }
        if (exam && i === sel) cls += " chosen";
        return '<button class="' + cls + '" data-act="opt" data-arg="' + i + '"' + (!exam && answered ? " disabled" : "") + '><b>' + LET[i] + '</b><span>' + esc(o) + "</span></button>";
      }).join("");
      let fb = "";
      if (!exam && answered) {
        const ok = sel === it.a;
        fb = '<div class="fb ' + (ok ? "ok" : "no") + '"><b>' + (ok ? "Doğru ✔" : "Yanlış ✖ — doğru cevap " + LET[it.a]) + "</b><p>" + esc(it.e) + "</p>" + reportBtn(it) + "</div>" +
          '<button class="btn big" data-act="next">' + (Q.i + 1 >= Q.items.length ? "Sonucu gör" : "Sonraki") + "</button>";
      }
      let nav = "";
      if (exam) {
        const blanks = Q.ans.filter((a) => a === null).length;
        nav = '<div class="palette">' + Q.items.map((_, i) => '<button class="pal' + (Q.ans[i] !== null ? " done" : "") + (i === Q.i ? " cur" : "") + '" data-act="goto" data-arg="' + i + '">' + (i + 1) + "</button>").join("") + "</div>" +
          '<div class="rate"><button class="btn ghost" data-act="prev"' + (Q.i === 0 ? " disabled" : "") + '>‹ Önceki</button><button class="btn ghost" data-act="next"' + (Q.i + 1 >= Q.items.length ? " disabled" : "") + '>Sonraki ›</button></div>' +
          '<button class="btn ' + (Q.confirm ? "bad" : "") + ' big" data-act="finishExam">' + (Q.confirm ? "Emin misin? " + blanks + " boş — bitir" : "Sınavı bitir") + "</button>";
      }
      const right = exam ? '<span class="pill timer" id="timer">' + fmtTime(remaining()) + "</span>" : "";
      return headerBar(Q.label + " " + (Q.i + 1) + "/" + Q.items.length, true, right) +
        '<div class="progress"><i style="width:' + pct(Q.i + (!exam && answered ? 1 : 0), Q.items.length) + '%"></i></div>' +
        '<div class="badges"><span class="pill">' + esc(typeName) + '</span><span class="pill' + (it.past ? " src" : "") + '">' + esc(it.past ? "📌 " + it.src : catName(it.topic)) + "</span></div>" +
        (it.past && it.instr ? '<p class="muted pad">' + esc(it.instr) + "</p>" : "") +
        passage + '<section class="card q zoomable"><div class="stem">' + stem + '</div><div class="opts">' + opts + "</div></section>" + fb + nav;
    },
    after() { if (Q && Q.mode === "exam") startTimer(); const f = $(".fb"); if (f) f.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  };

  const TYPE_NAMES = { vq: "Kelime testi", gq: "Sözlükçe testi", pvq: "Phrasal verb testi", prq: "Preposition testi", cnq: "Bağlaç testi", snq: "Eş anlam testi" };
  const typeLabel = (t) => TYPE_NAMES[t] || (window.QTYPES[t] ? window.QTYPES[t].name : String(t).replace(/^p:/, ""));
  const reportBtn = (it) => it.ephemeral || it.past ? "" : '<button class="btn small ghost" data-act="report" data-arg="' + esc(it.id) + '">🚩 Hata bildir</button>';
  function touchQ() { if (Q && Q.shownAt) { Q.spent[Q.i] = (Q.spent[Q.i] || 0) + Date.now() - Q.shownAt; Q.shownAt = 0; } }
  const remaining = () => Math.max(0, Q.limit - Math.floor((Date.now() - Q.start) / 1000));
  const fmtTime = (s) => Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  function startTimer() {
    clearInterval(timer);
    timer = setInterval(() => {
      if (!Q || Q.mode !== "exam") { clearInterval(timer); return; }
      const el = $("#timer"); if (el) el.textContent = fmtTime(remaining());
      if (remaining() <= 0) { clearInterval(timer); finishQuiz(); }
    }, 1000);
  }

  function finishQuiz() {
    clearInterval(timer);
    if (!Q) return;
    touchQ();
    const exam = Q.mode === "exam";
    // sınavda duvar saati; testte yalnız sorularda geçirilen süre (ara verilen zaman sayılmaz)
    const secs = Math.round((exam ? Date.now() - Q.start : Q.spent.reduce((a, b) => a + (b || 0), 0)) / 1000);
    let correct = 0;
    const byType = {};
    Q.items.forEach((it, i) => {
      const a = Q.ans[i], ok = a === it.a;
      if (ok) correct++;
      const t = byType[it.type] || (byType[it.type] = { n: 0, ok: 0, ms: 0 });
      t.n++; if (ok) t.ok++; t.ms += Q.spent[i] || 0;
      if (exam) { if (a !== null) recordAnswer(it, ok, Q.spent[i]); else if (!it.ephemeral && !st().wrong.includes(it.id)) { st().wrong.push(it.id); S.save(); } }
    });
    LAST = { mode: Q.mode, label: Q.label, items: Q.items, ans: Q.ans, correct, total: Q.items.length, secs, byType };
    if (exam) { st().exams.push({ ts: Date.now(), total: LAST.total, correct, secs }); S.save(); }
    Q = null; st().session = null; S.save();
    location.replace("#/results");
  }

  /* ---- Sonuç ---- */
  VIEWS.results = {
    tab: "practice",
    render() {
      if (!LAST) { redirect("practice"); return ""; }
      const L = LAST, p = pct(L.correct, L.total);
      const emoji = p >= 80 ? "🏆" : p >= 60 ? "👍" : "💪";
      const types = Object.keys(L.byType).map((t) => "<li><span>" + esc(typeLabel(t)) + "</span><b>" + L.byType[t].ok + "/" + L.byType[t].n + (L.byType[t].ms ? ' <span class="muted">· ort. ' + Math.round(L.byType[t].ms / L.byType[t].n / 1000) + " sn</span>" : "") + "</b></li>").join("");
      const review = L.items.map((it, i) => {
        const a = L.ans[i], ok = a === it.a;
        if (ok) return "";
        const isGap = it.type === "cloze" || (it.past && /^\(\d+\)$/.test(it.q));
        const sumText = isGap ? (it.title ? it.title + " · " : "") + "Boşluk " + it.q : it.q;
        let pHtml = "";
        if (it.passage) {
          let ph = esc(it.passage);
          if (it.type === "cloze") ph = ph.replace("(" + it.n + ") ------", "<mark>(" + it.n + ") ------</mark>");
          if (it.past) ph = ph.replace("(" + it.no + ") ----", "<mark>(" + it.no + ") ----</mark>");
          pHtml = '<details class="passage"><summary>' + esc(it.title || "Metni gör") + '</summary><p lang="en">' + ph.replace(/\n+/g, '</p><p lang="en">') + "</p></details>";
        }
        return '<details class="card rev"><summary>' + (i + 1) + ". " + esc(sumText.length > 90 ? sumText.slice(0, 90) + "…" : sumText) + '</summary>' + (it.past ? '<div class="muted">📌 ' + esc(it.src) + "</div>" : "") + pHtml + '<div class="stem">' + (isGap ? "Boşluk " + esc(it.q) : esc(it.q)) + "</div>" +
          "<p>Senin cevabın: <b>" + (a === null ? "boş" : LET[a] + ") " + esc(it.o[a])) + "</b></p><p>Doğru cevap: <b>" + LET[it.a] + ") " + esc(it.o[it.a]) + "</b></p><p class=\"muted\">" + esc(it.e) + "</p>" + reportBtn(it) + "</details>";
      }).join("");
      return headerBar("Sonuç") +
        '<section class="card center"><div class="big-emoji">' + emoji + '</div><h2>' + L.correct + " / " + L.total + ' doğru</h2><div class="muted">%' + p + " · " + Math.max(1, Math.round(L.secs / 60)) + ' dk · soru başına ort. ' + Math.round(L.secs / L.total) + ' sn (sınavda ≈135 sn)</div><ul class="plain split">' + types + "</ul></section>" +
        (review ? "<h3 class=\"pad\">Yanlışların</h3>" + review : '<p class="center muted">Hiç yanlışın yok. Harika!</p>') +
        '<div class="rate"><button class="btn" data-act="go" data-arg="practice">Yeni set</button><button class="btn ghost" data-act="go" data-arg="">Ana sayfa</button></div>';
    }
  };

  /* ---- Okuma ---- */
  VIEWS.read = {
    tab: "read",
    render() {
      const row = (s, isNew) => {
        const done = s.qs.filter((q) => st().qstat[q.id]);
        const ok = done.filter((q) => !st().wrong.includes(q.id)).length;
        return '<button class="card row" data-act="open" data-arg="' + s.id + '"><div><b>' + esc(s.title) + (isNew ? ' <span class="pill new">Yeni</span>' : '') + '</b><div class="muted">' + (s.date ? s.date + " · " : "") + s.qs.length + " soru · " + esc(catName(s.topic)) + (done.length ? " · " + ok + "/" + s.qs.length + " doğru" : "") + (st().seen.includes(s.id) ? " · ✓ okundu" : "") + '</div></div><span class="chev">›</span></button>';
      };
      return headerBar("Okuma") +
        '<p class="muted pad">Metindeki altı çizili kelimelere dokun: anlamını gör, kartlara ekle. Günlük paragraflar internetten gelir.</p>' +
        (ANTH.length ? '<button class="card row" data-act="go" data-arg="anth"><div><b>📚 Okuma antolojisi</b><div class="muted">' + ANTH.length + " sürüm · " + ANTH.reduce((a, e) => a + e.passages.length, 0) + ' uzun metin · C1/C2 · İng-İng sözlükçe</div></div><span class="chev">›</span></button>' : "") +
        (dailySets().length ? "<h3 class=\"pad\">Günlük paragraflar</h3>" + dailySets().map((s) => row(s, !st().seen.includes(s.id) && !st().opened.includes(s.id))).join("") : "") +
        (SETS.some((s) => s.level === "makale") ? "<h3 class=\"pad\">Uzun makale okumaları (açık erişim)</h3>" + SETS.filter((s) => s.level === "makale").map((s) => row(s, false)).join("") : "") +
        "<h3 class=\"pad\">Zor parçalar (sınav ayarı)</h3>" + SETS.filter((s) => s.level === "zor").map((s) => row(s, false)).join("") +
        "<h3 class=\"pad\">Okuma parçaları</h3>" + SETS.filter((s) => s.type === "reading" && !s.daily && !s.level).map((s) => row(s, false)).join("") +
        "<h3 class=\"pad\">Cloze metinleri</h3>" + SETS.filter((s) => s.type === "cloze" && !s.level).map((s) => row(s, false)).join("");
    }
  };
  let readStart = null;
  const readBox = (act_, arg, on) => '<button class="btn big readmark' + (on ? " on" : "") + '" data-act="' + act_ + '" data-arg="' + arg + '" role="checkbox" aria-checked="' + on + '"><span class="box" aria-hidden="true">' + (on ? "✓" : "") + "</span>" + (on ? "Okundu" : "Okudum olarak işaretle") + "</button>" +
    (on ? '<p class="muted pad readhint">İşareti kaldırmak için tekrar dokun.</p>' : "");
  const readTools = () => '<div class="readtools"><button class="chip" data-act="step" data-arg="readScale:-10" aria-label="Metni küçült">A−</button><button class="chip" data-act="step" data-arg="readScale:10" aria-label="Metni büyüt">A+</button><button class="chip" data-act="appearance">Görünüm</button><button class="chip" data-act="focus">' + ic("focus") + " Odak</button></div>";
  VIEWS.reading = {
    tab: "read",
    render(arg) {
      const s = SETS.find((x) => x.id === arg);
      if (!s) { redirect("read"); return ""; }
      if (!st().opened.includes(s.id)) { st().opened.push(s.id); S.save(); }
      if (!readStart || readStart.id !== s.id) readStart = { id: s.id, t: Date.now() };
      const last = st().reads[s.id];
      return headerBar(s.title, true) + readTools() +
        '<section class="card article zoomable"><div class="badges"><span class="pill">' + esc(window.QTYPES[s.type].name) + '</span><span class="pill">' + esc(catName(s.topic)) + "</span>" + (s.date ? '<span class="pill">' + esc(s.date) + "</span>" : "") + "</div>" + (s.related ? '<p class="muted src-note">📌 ' + esc(s.related) + "</p>" : "") +
        s.text.split("\n\n").map((para) => '<p lang="en">' + hl(para, true) + "</p>").join("") +
        '<button class="btn ghost small" data-act="speakSet" data-arg="' + s.id + '">🔊 Metni dinle</button>' +
        (last ? '<div class="muted">Son okuma hızın ≈ ' + last.wpm + " kelime/dk</div>" : "") + "</section>" +
        readBox("toggleRead", s.id, st().seen.includes(s.id)) +
        (s.tr ? '<details class="card tr"><summary>🇹🇷 ' + (s.level === "makale" ? "Türkçe özeti göster" : "Türkçe çeviriyi göster") + "</summary>" + s.tr.split(/\n\n+/).map((p) => "<p>" + esc(p) + "</p>").join("") + "</details>" : "") +
        (s.source ? '<section class="card"><h3 style="margin-top:0">Kaynak</h3><p>' + esc(s.source.cite) + '</p><p class="muted">' + esc(s.source.note) + '</p><a class="btn ghost small" href="' + esc(s.source.url) + '" target="_blank" rel="noopener">Makalenin aslını aç</a></section>' : "") +
        '<button class="btn big" data-act="startSet" data-arg="' + s.id + '">Soruları çöz (' + s.qs.length + ")</button>" +
        '<p class="foot">Altı çizili kelimelere dokun: tanıdık olanların anlamı çıkar, tanımadıklarını kartlara ekleyebilirsin.</p>';
    }
  };

  /* ---- Okuma antolojisi ---- */
  const lvlPill = (l) => '<span class="pill ' + (l === "C2" ? "c2" : "c1") + '">' + l + "</span>";
  VIEWS.anth = {
    tab: "read",
    render() {
      const rows = ANTH.map((ed) => {
        const done = ed.passages.filter((p) => anthRead(ed, p.n)).length;
        const c2 = ed.passages.filter((p) => p.level === "C2").length;
        return '<button class="card row" data-act="go" data-arg="aed/' + ed.id + '"><div><b>' + esc(ed.label) + '</b><div class="muted">' + ed.passages.length + " metin · C1 " + (ed.passages.length - c2) + " / C2 " + c2 + " · okunan " + done + "/" + ed.passages.length + '</div></div><span class="chev">›</span></button>';
      }).join("");
      return headerBar("Okuma antolojisi", true) +
        '<p class="muted pad">Uzun akademik metinler (yaklaşık 350 kelime). Önemli kelimeler <b class="kt">işaretlidir</b>: dokununca İngilizce tanım, eş anlamlılar ve Türkçe karşılık çıkar. Her metinden sonra sözlükçe testi çözebilir, terimleri kartlara ekleyebilirsin.</p>' + (rows || '<p class="muted pad">Henüz antoloji yok.</p>');
    }
  };
  VIEWS.aed = {
    tab: "read",
    render(arg) {
      const ed = ANTH.find((e) => e.id === arg);
      if (!ed) { redirect("anth"); return ""; }
      return headerBar(ed.label, true) +
        ed.passages.map((p) => {
          const r = anthRead(ed, p.n), words = plain(p.paras.join(" ")).split(/\s+/).length;
          return '<button class="card row" data-act="go" data-arg="apass/' + anthKey(ed, p.n) + '"><div><b>' + p.n + ". " + esc(p.title) + "</b>" +
            '<div class="muted">' + lvlPill(p.level) + " " + esc(p.subject) + " · " + words + " kelime · " + p.glossary.length + " terim" + (r ? " · ✓ okundu" : "") + '</div></div><span class="chev">›</span></button>';
        }).join("");
    }
  };
  let anthStart = null;
  const termHtml = (ed, p, text) =>
    text.split("**").map((part, i) => {
      if (i % 2 === 0) return hl(part, true);
      const idx = p.glossary.findIndex((g) => g.t.toLowerCase() === part.toLowerCase());
      return idx >= 0 ? '<b class="kt" data-act="gloss" data-arg="' + anthKey(ed, p.n) + "." + idx + '">' + esc(part) + "</b>" : esc(part);
    }).join("");
  VIEWS.apass = {
    tab: "read",
    render(arg) {
      const f = findPassage(arg);
      if (!f) { redirect("anth"); return ""; }
      const { ed, p } = f;
      if (!anthStart || anthStart.key !== arg) anthStart = { key: arg, t: Date.now() };
      const idx = ed.passages.indexOf(p), prev = ed.passages[idx - 1], next = ed.passages[idx + 1];
      const r = anthRead(ed, p.n);
      return headerBar("Metin " + p.n + "/" + ed.passages.length, true, lvlPill(p.level)) + readTools() +
        '<section class="card article zoomable"><h2 style="margin-top:0">' + esc(p.title) + '</h2><div class="badges"><span class="pill">' + esc(p.subject) + '</span><span class="pill">' + esc(ed.label) + "</span></div>" +
        p.paras.map((t) => '<p lang="en">' + termHtml(ed, p, t) + "</p>").join("") +
        '<button class="btn ghost small" data-act="speakAnth" data-arg="' + arg + '">🔊 Metni dinle</button>' +
        (r && r.wpm ? '<div class="muted">Okuma hızın ≈ ' + r.wpm + " kelime/dk</div>" : "") + "</section>" +
        readBox("anthDone", arg, !!r) +
        '<section class="card"><h3 style="margin-top:0">📖 Sözlükçe (' + p.glossary.length + " terim)</h3>" +
        p.glossary.map((g, i) => '<div class="gl-item"><div class="gl-h"><span><b>' + esc(g.t) + '</b> <span class="muted">' + esc(g.pos) + "</span></span>" + (g.tr ? '<span class="gl-tr">' + esc(g.tr) + "</span>" : "") + '</div><div class="gl-def">' + esc(g.def) + "</div>" +
          (g.syn ? '<div class="gl-syn">≈ ' + esc(g.syn) + "</div>" : "") + '<button class="btn small ghost" data-act="gAdd" data-arg="' + arg + "." + i + '">＋ Kartlara ekle</button></div>').join("") + "</section>" +
        '<div class="rate"><button class="btn" data-act="glossQuiz" data-arg="' + arg + '">Terimleri sına</button><button class="btn ghost" data-act="gAddAll" data-arg="' + arg + '">Hepsini kartlara ekle</button></div>' +
        '<div class="passage-nav">' + (prev ? '<button class="btn ghost" data-act="go" data-arg="apass/' + anthKey(ed, prev.n) + '">‹ ' + prev.n + ". metin</button>" : "<span></span>") +
        (next ? '<button class="btn ghost" data-act="go" data-arg="apass/' + anthKey(ed, next.n) + '">' + next.n + ". metin ›</button>" : "<span></span>") + "</div>";
    }
  };

  function glossEntry(key) {   // "sürüm.n.i"
    const m = /^(.+)\.(\d+)\.(\d+)$/.exec(key || ""); if (!m) return null;
    const f = findPassage(m[1] + "." + m[2]); const g = f && f.p.glossary[+m[3]];
    return g ? { ed: f.ed, p: f.p, g } : null;
  }
  function sentenceWith(p, term) {
    for (const para of p.paras) {
      if (!para.toLowerCase().includes("**" + term.toLowerCase() + "**")) continue;
      for (const sn of para.split(/(?<=[.!?])\s+/)) if (sn.toLowerCase().includes("**" + term.toLowerCase() + "**")) return plain(sn);
    }
    return "";
  }
  function addGlossCard(key, later) {   // true: yeni kelime; false: zaten vardı. later: günlük yeni kart sınırıyla sırayla gelsin
    const e = glossEntry(key); if (!e) return null;
    const have = wordMap()[e.g.t.toLowerCase()];
    const cardId = have ? have.id : e.g.t;
    if (!later) {
      const c = st().cards[cardId] || (st().cards[cardId] = { b: 0, due: 0, n: 0, ok: 0 });
      c.due = Math.min(c.due || Date.now(), Date.now());
      STUDY = null;
    }
    if (have) { S.save(); return false; }
    st().custom.push([e.g.t, e.g.pos, e.g.tr || "(İng.) " + e.g.def, e.g.syn || "", sentenceWith(e.p, e.g.t), "Tanım: " + e.g.def, "u"]);
    STUDY = null;
    S.save(); return true;
  }
  function openGloss(key) {
    const e = glossEntry(key); if (!e) return;
    const g = e.g, sh = $("#sheet");
    sh.innerHTML = '<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet-card"><button class="icon close" data-act="closeSheet" aria-label="Kapat">✕</button>' +
      '<div class="wod-w">' + esc(g.t) + ' <button class="icon" data-act="speak" data-arg="' + esc(g.t) + '" aria-label="Dinle">🔊</button></div><div class="muted">' + esc(g.pos) + "</div>" +
      (g.tr ? "<h3>" + esc(g.tr) + "</h3>" : "") + '<div class="gl-def">' + esc(g.def) + "</div>" + (g.syn ? '<div class="gl-syn">≈ ' + esc(g.syn) + "</div>" : "") +
      '<button class="btn" data-act="gAdd" data-arg="' + key + '">＋ Kartlara ekle</button>' + dictLinks(g.t) + "</div>";
    showSheet();
  }
  function makeGlossQuiz(passageKey, n) {
    const f = findPassage(passageKey); if (!f) return [];
    const all = []; ANTH.forEach((ed) => ed.passages.forEach((p) => p.glossary.forEach((g, i) => all.push({ g, key: anthKey(ed, p.n) + "." + i, own: anthKey(ed, p.n) === passageKey, w: g.t, syn: g.syn || "", tr: g.tr || "" }))));
    const first = (t) => String(t).split(/[,;]/)[0].trim();
    const pickBad = (x, list, toTR) => {
      const tx = termsOf(x), bad = [], seen = new Set([(toTR ? first(x.g.tr) : x.g.t).toLowerCase()]);
      for (const y of shuffle(list)) {
        if (bad.length === 4) break;
        const k = (toTR ? first(y.g.tr) : y.g.t).toLowerCase();
        if (!k || seen.has(k) || overlaps(tx, termsOf(y))) continue;
        seen.add(k); bad.push(y);
      }
      return bad;
    };
    return shuffle(all.filter((x) => x.own)).slice(0, n).map((x, i) => {
      const toTR = !!x.g.tr && i % 2 === 1;
      const pool = all.filter((y) => y.g.t.toLowerCase() !== x.g.t.toLowerCase() && (toTR ? !!y.g.tr : true));
      const same = pool.filter((y) => y.g.pos === x.g.pos);
      let bad = pickBad(x, same, toTR);
      if (bad.length < 4) bad = pickBad(x, pool, toTR);
      const opts = shuffle([x].concat(bad));
      return {
        id: "gq:" + x.key, ephemeral: true, wordId: (wordMap()[x.g.t.toLowerCase()] || {}).id || x.g.t, type: "gq", topic: "a",
        q: toTR ? "“" + x.g.t + "” (" + x.g.pos + ") teriminin Türkçe karşılığı hangisidir?" : "Aşağıdaki tanıma uyan terim hangisidir?\n\n“" + x.g.def + "”",
        o: opts.map((y) => (toTR ? first(y.g.tr) : y.g.t)), a: opts.indexOf(x),
        e: x.g.t + " (" + x.g.pos + ")" + (x.g.tr ? ": " + x.g.tr : "") + " — " + x.g.def + (x.g.syn ? " Eş anlamlılar: " + x.g.syn + "." : "")
      };
    });
  }

  /* ---- Gramer ---- */
  VIEWS.grammar = {
    tab: "grammar",
    render() {
      return headerBar("Gramer") + '<p class="muted pad">Kısa özetleri oku, sonra ilgili sorularla pekiştir.</p>' +
        window.GRAMMAR.map((g) => {
          const n = SINGLES.filter((q) => q.tag === g.id).length;
          return '<button class="card row" data-act="lesson" data-arg="' + g.id + '"><div><b>' + g.icon + " " + esc(g.title) + '</b><div class="muted">' + n + ' soru</div></div><span class="chev">›</span></button>';
        }).join("");
    }
  };
  VIEWS.lesson = {
    tab: "grammar",
    render(arg) {
      const g = window.GRAMMAR.find((x) => x.id === arg);
      if (!g) { redirect("grammar"); return ""; }
      const n = SINGLES.filter((q) => q.tag === g.id).length;
      return headerBar(g.title, true) +
        '<section class="card lesson"><p>' + g.intro + "</p><ul>" + g.points.map((p) => "<li>" + p + "</li>").join("") + "</ul>" +
        '<h3>Örnekler</h3><ul class="plain">' + g.examples.map((e) => "<li>" + e + "</li>").join("") + "</ul></section>" +
        '<button class="btn big" data-act="startTag" data-arg="' + g.id + '">Bu konudan soru çöz (' + n + ")</button>";
    }
  };

  /* ---- İstatistik ---- */
  function badges() {
    const s = st(), ws = allWords(), master = ws.filter((w) => cardState(w) === "master").length;
    const tot = Object.values(s.tstat).reduce((a, t) => a + t.n, 0), best = Math.max(longestStreak(), streak(), s.bestStreak || 0);
    const B = (ico, name, val, goal) => ({ ico, name, ok: val >= goal, prog: Math.min(val, goal) + "/" + goal });
    return [B("🔥", "3 gün seri", best, 3), B("🔥", "7 gün seri", best, 7), B("🔥", "30 gün seri", best, 30),
      B("📚", "50 kelime pekişti", master, 50), B("📚", "250 kelime pekişti", master, 250), B("📚", "500 kelime pekişti", master, 500),
      B("✅", "100 soru", tot, 100), B("✅", "500 soru", tot, 500), B("✅", "2000 soru", tot, 2000),
      B("⏳", "İlk deneme", s.exams.length, 1), B("🏆", "5 deneme", s.exams.length, 5), B("📖", "10 paragraf", s.seen.length, 10)];
  }
  VIEWS.stats = {
    tab: "home",
    render() {
      const s = st(), ws = allWords();
      const n = { new: 0, learn: 0, master: 0 }; ws.forEach((w) => { n[cardState(w)]++; });
      const tot = Object.values(s.tstat).reduce((a, t) => ({ n: a.n + t.n, ok: a.ok + t.ok }), { n: 0, ok: 0 });
      const days = []; const d = new Date(); d.setDate(d.getDate() - 13);
      for (let i = 0; i < 14; i++) { days.push({ k: S.dayKey(d), a: activityOf(S.dayKey(d)), l: d.getDate() }); d.setDate(d.getDate() + 1); }
      const max = Math.max(10, ...days.map((x) => x.a));
      const bars = Object.keys(window.QTYPES).map((t) => {
        const ts = s.tstat[t]; if (!ts || !ts.n) return "";
        return '<div class="bar-row"><span>' + esc(window.QTYPES[t].name) + '</span><div class="meter"><i style="width:' + pct(ts.ok, ts.n) + '%"></i></div><b>%' + pct(ts.ok, ts.n) + "</b></div>";
      }).join("");
      const times = Object.keys(window.QTYPES).filter((t) => s.tstat[t] && s.tstat[t].c >= 3).map((t) => {
        const avg = Math.round(s.tstat[t].ms / s.tstat[t].c / 1000);
        return '<div class="bar-row"><span>' + esc(window.QTYPES[t].name) + '</span><div class="meter"><i style="width:' + Math.min(100, pct(avg, 180)) + '%;background:' + (avg > 135 ? "var(--bad)" : "var(--pri)") + '"></i></div><b>' + avg + " sn</b></div>";
      }).join("");
      const ts = tagStats();
      const topics = window.GRAMMAR.map((g) => ({ g, t: ts[g.id] || { n: 0, ok: 0 } })).sort((a, b) => (a.t.n ? a.t.ok / a.t.n : 2) - (b.t.n ? b.t.ok / b.t.n : 2)).map((x) =>
        '<button class="bar-row" style="width:100%;background:none;border:0;padding:4px 0;text-align:left" data-act="startTag" data-arg="' + x.g.id + '"><span>' + x.g.icon + " " + esc(x.g.title.replace(/ \(.*\)/, "")) + '</span><div class="meter"><i style="width:' + (x.t.n ? pct(x.t.ok, x.t.n) : 0) + '%"></i></div><b>' + (x.t.n ? "%" + pct(x.t.ok, x.t.n) : "–") + "</b></button>").join("");
      const w0 = weekStats(0), w1 = weekStats(7);
      const cmp = (label, a, b, fmt) => '<div><span class="muted">' + label + "</span><b>" + (fmt ? fmt(a) : a) + '</b><span class="muted">geçen: ' + (fmt ? fmt(b) : b) + "</span></div>";
      const reads = Object.values(s.reads), avgWpm = reads.length ? Math.round(reads.reduce((a, r) => a + r.wpm, 0) / reads.length) : 0;
      return headerBar("İstatistik", true) +
        '<section class="card"><div class="stats3"><div><b>' + streak() + "</b><span>Gün serisi</span></div><div><b>" + n.master + "</b><span>Pekişen kelime</span></div><div><b>%" + pct(tot.ok, tot.n) + "</b><span>Soru başarısı</span></div></div></section>" +
        '<section class="card"><h3 style="margin-top:0">Bu hafta</h3><div class="cmp">' + cmp("Çalışılan gün", w0.active, w1.active) + cmp("Kart", w0.cards, w1.cards) + cmp("Soru", w0.qs, w1.qs) + "</div>" +
        '<p class="muted" style="margin-bottom:0">Doğru oranı: %' + pct(w0.ok, w0.qs) + " (geçen hafta %" + pct(w1.ok, w1.qs) + ")</p></section>" +
        '<section class="card"><h3 style="margin-top:0">Rozetler</h3><div class="badges-grid">' + badges().map((b) => '<div class="bd' + (b.ok ? "" : " off") + '"><i>' + b.ico + "</i>" + esc(b.name) + (b.ok ? "" : '<div class="muted">' + b.prog + "</div>") + "</div>").join("") + "</div></section>" +
        '<section class="card"><h3 style="margin-top:0">Son 14 gün</h3><div class="spark">' + days.map((x) => '<div class="sp" title="' + x.k + ": " + x.a + '"><i style="height:' + Math.max(3, (100 * x.a) / max) + '%"></i><span>' + x.l + "</span></div>").join("") + "</div></section>" +
        '<section class="card"><h3 style="margin-top:0">Soru türüne göre başarı</h3>' + (bars || '<p class="muted">Henüz soru çözmedin.</p>') + "</section>" +
        '<section class="card"><h3 style="margin-top:0">Dil bilgisi konu haritası</h3><p class="muted">En zayıftan güçlüye. Dokununca o konudan soru başlar.</p>' + topics + "</section>" +
        '<section class="card"><h3 style="margin-top:0">Soru başına ortalama süre</h3>' + (times ? times + '<p class="muted" style="margin-bottom:0">Kırmızı: gerçek sınavdaki ortalama süreyi (≈135 sn) aşan türler.</p>' : '<p class="muted">Yeterli veri yok; birkaç soru çöz.</p>') + "</section>" +
        '<section class="card"><h3 style="margin-top:0">Kelime ve okuma</h3><p>Yeni: <b>' + n.new + "</b> · Öğreniliyor: <b>" + n.learn + "</b> · Pekişti: <b>" + n.master + "</b><br>Zor kart: <b>" + ws.filter((w) => (s.cards[w.id] || {}).l >= 3).length + "</b></p><p class=\"muted\" style=\"margin-bottom:0\">Çözülen soru: " + tot.n + " · Doğru: " + tot.ok + " · Yanlış listesi: " + validWrong().length + (avgWpm ? " · Ort. okuma hızı ≈ " + avgWpm + " kelime/dk" : "") + "</p></section>";
    }
  };

  /* ---- Ayarlar ---- */
  const reportText = () => st().reports.map((r) => "- [" + r.id + "] " + r.q).join("\n");
  function openExternal(url) {
    const a = document.createElement("a");
    a.href = url; a.target = "_blank"; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
  }
  /* ---- Yenilikler ---- */
  const LOG = window.CHANGELOG || [], LATEST = LOG.reduce((n, x) => Math.max(n, x.build || 0), 0), SEENB_KEY = "yokdil.seenBuild";
  let newSince = LATEST;   // Ayarlar açıldığında bu derlemeden sonrakiler "Yeni" işaretlenir
  const hasNews = () => LATEST > (+localStorage.getItem(SEENB_KEY) || 0);
  const markNews = () => { const a = document.querySelector('#tabs a[data-tab="settings"]'); if (a) a.classList.toggle("news", hasNews()); };
  function seeNews() {
    newSince = +localStorage.getItem(SEENB_KEY) || LATEST - 1;
    localStorage.setItem(SEENB_KEY, String(LATEST));
  }
  const trDate = (d) => new Date(d + "T12:00:00").toLocaleDateString("tr-TR", { day: "numeric", month: "long", year: "numeric" });
  function newsCard() {
    if (!LOG.length) return "";
    const item = (x) => '<div class="news-item"><b>' + trDate(x.date) + "</b>" + (x.build ? ' <span class="muted">· derleme ' + x.build + "</span>" : "") +
      ((x.build || 0) > newSince ? ' <span class="pill">Yeni</span>' : "") + "<ul>" + x.notes.map((n) => "<li>" + esc(n) + "</li>").join("") + "</ul></div>";
    return '<section class="card" id="news"><h3 style="margin-top:0">🆕 Yenilikler</h3>' + LOG.slice(0, 3).map(item).join("") +
      (LOG.length > 3 ? "<details><summary>Önceki güncellemeler (" + (LOG.length - 3) + ")</summary>" + LOG.slice(3).map(item).join("") + "</details>" : "") + "</section>";
  }

  VIEWS.settings = {
    tab: "settings",
    render() {
      const s = st().settings;
      const sel = (key, vals, fmt) => {
        const list = vals.some((v) => String(v) === String(s[key])) || s[key] === undefined ? vals : vals.concat([s[key]]);
        return '<select data-bind="' + key + '">' + list.map((v) => '<option value="' + v + '"' + (String(s[key]) === String(v) ? " selected" : "") + ">" + (fmt ? fmt(v) : v) + "</option>").join("") + "</select>";
      };
      const rp = st().reports;
      return headerBar("Ayarlar", false) + newsCard() +
        '<section class="card form"><h3 style="margin-top:0">Çalışma</h3><label>Günlük yeni kart ' + sel("newPerDay", [0, 5, 10, 15, 20, 30]) + "</label>" +
        "<label>Günlük hedef (kart + soru) " + sel("goal", [15, 20, 30, 50, 80]) + "</label>" +
        '<label>Sağlık dışı konu oranı ' + sel("otherRatio", [0, 10, 20, 30, 50], (v) => "%" + v) + "</label>" +
        '<label>Sınav tarihi <input type="date" data-bind="examDate" value="' + esc(s.examDate || "") + '"></label>' +
        '<label>Kart yönü ' + sel("cardDir", ["en", "tr", "ctx", "mix"], (v) => ({ en: "İngilizce → Türkçe", tr: "Türkçe → İngilizce", ctx: "Cümlede boşluk", mix: "Karışık" }[v])) + "</label>" +
        '<label>Yazarak cevapla (TR→EN, boşluk) ' + sel("cardType", [false, true], (v) => (v ? "Açık" : "Kapalı")) + "</label></section>" +
        '<button class="card row" data-act="appearance"><div><b>Görünüm ve yazı boyutu</b><div class="muted">Temalar (AMOLED dahil), vurgu rengi, metin boyutu, satır aralığı</div></div>' + ic("chev", "chev") + "</button>" +
        '<section class="card form"><h3 style="margin-top:0">Ses</h3><label>Sesli telaffuz ' + sel("tts", [true, false], (v) => (v ? "Açık" : "Kapalı")) + "</label></section>" +
        '<section class="card form"><h3 style="margin-top:0">Günlük paragraflar</h3><p class="muted">Her gün 3 yeni YDS/YÖKDİL tarzı paragraf internetten yüklenir; yüklendikten sonra çevrimdışı da okunur. ' + dailySets().length + " paragraf yüklü" + (st().lastFetch ? " · son güncelleme: " + new Date(st().lastFetch).toLocaleString("tr-TR") : "") + ".</p>" +
        '<label>Açılışta otomatik güncelle ' + sel("autoUpdate", [true, false], (v) => (v ? "Açık" : "Kapalı")) + '</label><button class="btn" data-act="updateNow">Şimdi güncelle</button></section>' +
        '<section class="card form"><h3 style="margin-top:0">Uygulama güncellemesi ve bildirimler</h3>' + nativeSettings(sel) + "</section>" +
        '<section class="card"><h3 style="margin-top:0">Hata bildirimleri (' + rp.length + ')</h3><p class="muted">Bir soruda hata görürsen soru ekranındaki "Hata bildir"e dokun. Burada birikir; GitHub\'da tek dokunuşla gönderebilir veya metni kopyalayabilirsin.</p>' +
        (rp.length ? '<button class="btn" data-act="reportSend">GitHub\'da gönder</button><button class="btn ghost" data-act="reportCopy">Metni kopyala</button><button class="btn ghost" data-act="reportClear">Listeyi temizle</button>' : "") + "</section>" +
        '<section class="card"><h3 style="margin-top:0">Yedek</h3><p class="muted">İlerlemen yalnızca bu cihazda tutulur. Telefon değiştirirsen yedeği paylaşıp/kopyalayıp yeni cihaza yapıştır.</p>' +
        '<button class="btn" data-act="backup">Yedeği panoya kopyala</button>' + (NB() && NB().share ? '<button class="btn ghost" data-act="shareBackup">Yedeği paylaş</button>' : "") +
        '<textarea id="restore" placeholder="Yedeği buraya yapıştır…" rows="3"></textarea><button class="btn ghost" data-act="restore">Yedekten yükle</button></section>' +
        '<section class="card"><h3 style="margin-top:0">Verileri sıfırla</h3><button class="btn bad" data-act="reset">' + (resetArmed ? "Emin misin? Dokun ve sil" : "Tüm ilerlemeyi sil") + "</button></section>" +
        '<p class="foot">YÖKDİL Sağlık v' + APP_VERSION + " · " + generalWords().length + " kelime · " + DECK_WORDS.length + " kalıp · " + totalQ() + " soru</p>";
    }
  };
  let resetArmed = false;
  function nativeSettings(sel) {
    if (!NB() || !NB().getInfo) return '<p class="muted">Otomatik güncelleme ve bildirimler Android uygulamasında çalışır. Tarayıcı sürümü her açılışta güncel dosyaları alır.</p>';
    const i = nativeInfo() || {};
    const status = { checking: "Denetleniyor…", none: "Uygulama güncel.", ready: "Yeni sürüm hazır; Yenile'ye dokun.", apk: "Yeni APK gerekiyor.", error: "Denetlenemedi: " + (UPD.msg || "") }[UPD.state] || "";
    const hours = []; for (let h = 6; h <= 23; h++) hours.push(pad2(h) + ":00");
    const canApk = NB().installUpdate;
    const apkBtn = APK ? (canApk
      ? '<button class="btn" data-act="installApk"' + (APK.state === "downloading" ? " disabled" : "") + ">Yeni APK'yı kur" + (APK.version ? " (" + esc(APK.version) + ")" : "") + "</button>"
      : '<a class="btn" href="' + esc(APK.url) + '">Yeni APK\'yı indir</a>') + (APK.msg ? '<p class="muted">' + esc(APK.msg) + "</p>" : "") : "";
    return '<p class="muted">Sürüm ' + esc(i.versionName || "?") + " · derleme " + esc(i.build || "?") + " · " + (i.source === "ota" ? "internetten güncellendi" : "APK içindeki sürüm") + (status ? "<br>" + esc(status) : "") + "</p>" +
      '<button class="btn" data-act="checkApp">Güncellemeleri denetle</button>' +
      (UPD.state === "ready" ? ' <button class="btn ghost" data-act="applyUpdate">Yenile</button>' : "") + apkBtn +
      '<p class="muted">Web dosyaları değişince uygulama bunları kendiliğinden indirir (APK kurmaya gerek yok). Yalnızca native kod değişirse yeni APK istenir.</p>' +
      (NB().setUpdateNotify
        ? '<label>Her güncellemede bildirim ' + sel("notifyUpdates", [true, false], (v) => (v ? "Açık" : "Kapalı")) + '</label><button class="btn ghost" data-act="testNotify">Deneme bildirimi gönder</button>' +
          (i.notifications === false ? '<p class="muted">⚠️ Telefonda bu uygulamanın bildirimleri kapalı. Telefon Ayarları > Uygulamalar > YÖKDİL Sağlık > Bildirimler bölümünden aç.</p>' : "")
        : '<p class="muted">Her güncellemede telefona bildirim için yeni APK (2.3.0) gerekir.</p>') +
      '<label>Günlük hatırlatma ve yeni paragraf bildirimi ' + sel("remind", [true, false], (v) => (v ? "Açık" : "Kapalı")) + "</label>" +
      "<label>Hatırlatma saati " + sel("remindTime", hours) + "</label>" +
      (NB().installUpdate ? "<label>Yeni APK'yı açılışta kendiliğinden kur " + sel("apkAuto", [false, true], (v) => (v ? "Açık" : "Kapalı")) + "</label>" : "");
  }

  /* ================= Yönlendirme ================= */
  function route() {
    clearInterval(timer);
    stopSpeech();
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    const name = parts[0] || "home", arg = decodeURIComponent(parts[1] || "");
    const v = VIEWS[name] || VIEWS.home;
    hideSheet();
    document.body.classList.remove("focus");
    if (name !== "reading") readStart = null;
    if (name !== "apass") anthStart = null;
    if (name === "settings") seeNews();
    markNews();
    const html = v.render(arg);
    $("#view").innerHTML = html;
    document.body.classList.toggle("full", !!v.full);
    document.querySelectorAll("#tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === v.tab));
    if (v.after) v.after();
    if (name !== "quiz") window.scrollTo(0, 0);
    bindForms();
  }
  function rerender() {
    const y = window.scrollY;
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    const v = VIEWS[parts[0] || "home"] || VIEWS.home;
    $("#view").innerHTML = v.render(decodeURIComponent(parts[1] || ""));
    window.scrollTo(0, y);
    bindForms();
    if (v.after) v.after();   // kaydırmadan sonra: geri bildirim görünür alana gelir
  }
  function go(h) { location.hash = "#/" + h; }

  function loadPackText(text) {
    try { const list = importPack(text); toast(list.length + " sınav yüklendi"); rerender(); }
    catch (e) { toast(e.message); }
  }
  function bindForms() {
    const pf = $("#pfile");
    if (pf) pf.addEventListener("change", () => {
      const file = pf.files && pf.files[0];
      if (!file) return;
      if (file.size > 3 * 1024 * 1024) { toast("Dosya çok büyük"); return; }
      file.text().then(loadPackText).catch(() => toast("Dosya okunamadı"));
    });
    const f = $("#addw");
    if (f) f.addEventListener("submit", (e) => {
      e.preventDefault();
      const d = new FormData(f), w = String(d.get("w")).trim(), tr = String(d.get("tr")).trim();
      if (!w || !tr) return;
      if (wordMap()[w.toLowerCase()]) { toast("Bu kelime zaten listede"); return; }
      st().custom.push([w, "", tr, "", String(d.get("ex") || "").trim(), "", "u"]);
      STUDY = null; S.save(); toast("Kelime eklendi"); rerender();
    });
  }

  /* ================= Kelime kartı penceresi ================= */
  const POS_TR = { noun: "isim", verb: "fiil", adjective: "sıfat", adverb: "zarf", preposition: "edat", conjunction: "bağlaç", pronoun: "zamir" };
  const gtrCache = {};
  function renderGTrans(el, word, res, err) {
    if ($("#gtr") !== el) return;
    const webUrl = "https://www.google.com/search?q=" + encodeURIComponent("translate " + word + " to turkish");
    if (!res) {
      el.innerHTML = '<div class="gtr-box"><div class="muted">Çeviri alınamadı' + (err ? " (" + esc(err) + ")" : "") + '.</div><a href="' + esc(webUrl) + '" target="_blank" rel="noopener">Google\'da aç ↗</a></div>';
      return;
    }
    const dictHtml = res.dict.map((d) => '<div class="muted"><b>' + esc(POS_TR[d.pos] || d.pos) + ":</b> " + esc(d.terms.join(", ")) + "</div>").join("");
    el.innerHTML = '<div class="gtr-box"><div><b>' + esc(res.src || "Google Çeviri") + ':</b> <span class="wod-tr">' + esc(res.main) + "</span></div>" + dictHtml +
      '<div style="margin-top:.35rem"><a href="' + esc(webUrl) + '" target="_blank" rel="noopener">Google\'da aç ↗</a></div></div>';
    const inp = $('#addu input[name="tr"]');
    if (inp && !inp.value.trim() && res.main) inp.value = res.main;
  }
  async function getJson(url, ms) {
    const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), ms || 6000);
    try {
      const r = await fetch(url, { signal: ctrl.signal, referrerPolicy: "no-referrer" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }
  async function fetchGTrans(word) {
    const el = $("#gtr");
    if (!el || !word) return;
    const key = String(word).trim().toLowerCase(), q = encodeURIComponent(word);
    if (gtrCache[key]) { renderGTrans(el, word, gtrCache[key]); return; }
    el.innerHTML = '<div class="gtr-box"><span class="muted">Çeviri yükleniyor…</span></div>';
    let lastErr = "";
    const tries = [
      async () => {
        const j = await getJson("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=tr&dt=t&dt=bd&q=" + q);
        const main = (Array.isArray(j[0]) ? j[0] : []).map((x) => x && x[0]).filter(Boolean).join("").trim();
        const dict = (Array.isArray(j[1]) ? j[1] : []).map((g) => ({ pos: String(g[0] || ""), terms: (Array.isArray(g[1]) ? g[1] : []).slice(0, 6) })).filter((d) => d.terms.length);
        return (main || dict.length) ? { main: main || dict[0].terms[0], dict, src: "Google Çeviri" } : null;
      },
      async () => {
        const j = await getJson("https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=tr&q=" + q);
        const main = Array.isArray(j) ? String(typeof j[0] === "string" ? j[0] : (Array.isArray(j[0]) ? j[0][0] : "") || "").trim() : "";
        return main ? { main, dict: [], src: "Google Çeviri" } : null;
      },
      async () => {
        const j = await getJson("https://api.mymemory.translated.net/get?q=" + q + "&langpair=en|tr");
        const main = String((j && j.responseData && j.responseData.translatedText) || "").trim();
        if (!main || j.responseStatus !== 200) return null;
        const alts = Array.from(new Set((Array.isArray(j.matches) ? j.matches : [])
          .filter((m) => m && m.match >= 0.7 && m.translation && m.translation.toLowerCase() !== main.toLowerCase() && m.translation.length < 40)
          .map((m) => m.translation.trim()))).slice(0, 4);
        return { main, dict: alts.length ? [{ pos: "diğer", terms: alts }] : [], src: "Çeviri" };
      }
    ];
    for (const fn of tries) {
      try {
        const res = await fn();
        if (res && res.main) { gtrCache[key] = res; renderGTrans(el, word, res); return; }
      } catch (e) {
        lastErr = e && e.name === "AbortError" ? "zaman aşımı" : "bağlantı hatası";
      }
    }
    renderGTrans(el, word, null, lastErr);
  }
  function dictLinks(w) {
    const q = encodeURIComponent(String(w));
    return '<div class="chips"><a class="btn small ghost" href="https://tureng.com/tr/turkce-ingilizce/' + q + '" target="_blank" rel="noopener">Tureng\'de ara</a>' +
      '<button type="button" class="btn small ghost" data-act="gtrans" data-arg="' + esc(w) + '">Google Çeviri</button></div><div id="gtr"></div>';
  }
  function openSheet(id) {
    const w = wordMap()[String(id).toLowerCase()];
    if (!w) return;
    const c = st().cards[w.id];
    const sh = $("#sheet");
    sh.innerHTML = '<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet-card"><button class="icon close" data-act="closeSheet" aria-label="Kapat">✕</button>' +
      '<div class="wod-w">' + esc(w.w) + ' <button class="icon" data-act="speak" data-arg="' + esc(w.w) + '" aria-label="Dinle">🔊</button></div><div class="muted">' + esc(w.pos) + " · " + esc(catName(w.cat)) + "</div>" +
      "<h3>" + esc(w.tr) + "</h3>" + (w.syn ? '<div class="fc-syn">≈ ' + esc(w.syn) + "</div>" : "") +
      (w.ex ? '<div class="ex">' + esc(w.ex) + "</div>" + (w.exTr ? '<div class="ex-tr">' + esc(w.exTr) + "</div>" : "") : "") + examNote(w) +
      '<div class="muted pad">' + (c ? "Kutu " + c.b + " · " + c.n + " tekrar" : "Henüz çalışılmadı") + "</div>" +
      '<button class="btn" data-act="promote" data-arg="' + esc(w.id) + '">' + (c ? "Şimdi tekrar et" : "Çalışma kuyruğuna ekle") + "</button>" +
      (w.cat === "u" ? ' <button class="btn ghost" data-act="delWord" data-arg="' + esc(w.id) + '">Sil</button>' : "") + dictLinks(w.w) + "</div>";
    showSheet();
  }
  function openUnknown(word) {
    const w = String(word).toLowerCase(), sh = $("#sheet");
    sh.innerHTML = '<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet-card"><button class="icon close" data-act="closeSheet" aria-label="Kapat">✕</button>' +
      '<div class="wod-w">' + esc(w) + ' <button class="icon" data-act="speak" data-arg="' + esc(w) + '" aria-label="Dinle">🔊</button></div><div class="muted">Bu kelime kart destende yok.</div>' +
      '<form id="addu" class="form" data-w="' + esc(w) + '"><input name="tr" placeholder="Türkçe anlamı (isteğe bağlı)" autocomplete="off"><button class="btn" type="submit">Kartlara ekle</button></form>' +
      dictLinks(w) + "</div>";
    showSheet();
  }
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "addu") return;
    e.preventDefault();
    const w = e.target.dataset.w, tr = String(new FormData(e.target).get("tr") || "").trim() || "(anlam eklenmedi)";
    if (!wordMap()[w]) { st().custom.push([w, "", tr, "", "", "", "u"]); st().cards[w] = { b: 0, due: 0, n: 0, ok: 0 }; STUDY = null; S.save(); }
    closeSheet(); toast("Kartlara eklendi"); rerender();
  });
  function showSheet() {
    $("#sheet").hidden = false;
    if (!(history.state && history.state.sheet)) history.pushState({ sheet: true }, "");
  }
  function hideSheet() { const sh = $("#sheet"); if (sh) sh.hidden = true; }
  const closeSheet = () => { hideSheet(); if (history.state && history.state.sheet) history.back(); };
  window.addEventListener("popstate", hideSheet);

  /* ================= Görünüm paneli ve tercihler ================= */
  function drawAppearance() {
    const sh = $("#sheet"), old = sh.querySelector(".sheet-card"), top = old ? old.scrollTop : 0;
    sh.innerHTML = '<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet-card appearance"><button class="icon close" data-act="closeSheet" aria-label="Kapat">' + ic("close") + '</button><h2>Görünüm</h2>' + window.UI.appearanceHTML(st().settings) + "</div>";
    sh.querySelector(".sheet-card").scrollTop = top;
  }
  const openAppearance = () => { drawAppearance(); showSheet(); };
  function setPref(key, value, redraw) {
    st().settings[key] = value; S.save(); applyTheme();
    if (redraw && !$("#sheet").hidden && $("#sheet .appearance")) drawAppearance();
  }

  /* ================= Olaylar ================= */
  const ACT = {
    go: (a) => go(a),
    back: () => { if (history.length > 1) history.back(); else go(""); },
    appearance: () => openAppearance(),
    pref: (a) => { const i = a.indexOf(":"), k = a.slice(0, i), v = a.slice(i + 1); setPref(k, v === "true" ? true : v === "false" ? false : v, true); },
    step: (a) => {
      const [k, d] = a.split(":"), v = window.UI.clamp((+st().settings[k] || 100) + +d, 80, k === "readScale" ? 200 : 160);
      setPref(k, v, true); if ($("#sheet").hidden) toast((k === "zoom" ? "Yazı boyutu %" : "Okuma metni %") + v);
    },
    focus: () => { const on = document.body.classList.toggle("focus"); toast(on ? "Odak modu: çıkmak için Odak'a tekrar dokun" : "Odak modu kapalı"); },
    resume: () => resumeQuiz(),
    dropSession: () => { st().session = null; Q = null; S.save(); rerender(); },
    installApk: () => { if (APK && NB() && NB().installUpdate) { APK.state = "downloading"; APK.msg = "İndiriliyor…"; renderBanner(); if (location.hash === "#/settings") rerender(); NB().installUpdate(APK.url); } },
    undo: () => {
      const u = STUDY && STUDY.undo; if (!u) return;
      if (u.card) st().cards[u.id] = u.card; else delete st().cards[u.id];
      st().intro = u.intro; st().introD = u.introD;
      const d = S.day(); d.cards = Math.max(0, d.cards - 1); if (!u.card) d.newc = Math.max(0, d.newc - 1);   // aradaki soru sayıları korunur
      S.save(); syncSoon();
      Object.assign(STUDY, u.study); STUDY.undo = null; STUDY.flip = false; STUDY.typed = null; rerender();
    },
    speak: (a) => speak(a),
    speakSet: (a) => { const s = SETS.find((x) => x.id === a); if (s) speakLong(s.text); },
    word: (a) => openSheet(a),
    gtrans: (a) => fetchGTrans(a),
    closeSheet,
    promote: (a) => {
      const w = wordMap()[a.toLowerCase()]; if (!w) return;
      const c = st().cards[w.id] || (st().cards[w.id] = { b: 0, due: 0, n: 0, ok: 0 });
      c.due = Date.now(); if (!location.hash.startsWith("#/study")) STUDY = null;   // açık kart oturumu sürer
      S.save(); closeSheet(); toast("Çalışma kuyruğuna eklendi");
      if (location.hash === "#/words" || location.hash === "#/vocab") rerender();
    },
    delWord: (a) => { st().custom = st().custom.filter((x) => x[0] !== a); delete st().cards[a]; STUDY = null; S.save(); closeSheet(); rerender(); },
    flip: () => {
      if (!STUDY) return;
      if (!STUDY.flip) { const el = $("#typed"); STUDY.typed = el ? el.value.trim() : null; } else STUDY.typed = null;
      STUDY.flip = !STUDY.flip; rerender();
    },
    rate: (a) => {
      if (!STUDY) return;
      const w = STUDY.queue[STUDY.i];
      const copy = (x) => (x ? JSON.parse(JSON.stringify(x)) : null);
      STUDY.undo = { id: w.id, card: copy(st().cards[w.id]), intro: copy(st().intro), introD: copy(st().introD), study: { queue: STUDY.queue.slice(), i: STUDY.i, again: STUDY.again, hard: STUDY.hard, good: STUDY.good } };
      rateCard(w, a, STUDY.deck);
      if (a === "again") { STUDY.again++; STUDY.queue.splice(Math.min(STUDY.i + 4, STUDY.queue.length), 0, w); }
      else if (a === "hard") STUDY.hard++; else STUDY.good++;
      STUDY.i++; STUDY.flip = false; STUDY.typed = null; rerender();
    },
    quick: () => startQuiz(pickQuestions(Object.keys(window.QTYPES), 10, null, true), "practice", "Soru"),   // karttaki gibi tam 10
    startPractice: () => {
      const types = Array.from(prefs.types);
      if (!types.length) { toast("En az bir tür seç"); return; }
      startQuiz(pickQuestions(types, prefs.count), "practice", "Soru");
    },
    practiceType: (a) => startQuiz(pickQuestions([a], 10), "practice", window.QTYPES[a].name),
    startTag: (a) => startQuiz(pickQuestions(["grammar"], 10, a), "practice", "Gramer"),
    startSet: (a) => {
      const s = SETS.find((x) => x.id === a); if (!s) return;
      if (readStart && readStart.id === a) {
        const secs = (Date.now() - readStart.t) / 1000, words = s.text.split(/\s+/).length;
        if (s.type === "reading" && secs >= 8 && secs <= 1200) { const wpm = Math.round(words / (secs / 60)); st().reads[a] = { wpm, ts: Date.now() }; S.save(); toast("Okuma hızın ≈ " + wpm + " kelime/dk"); }
      }
      startQuiz(s.qs.slice(), "practice", s.type === "cloze" ? "Cloze" : "Okuma");
    },
    applyPlan: () => { const p = examPlan(); if (!p) return; st().settings.newPerDay = p.newPerDay; st().settings.goal = p.goal; S.save(); toast("Plan uygulandı"); rerender(); },
    report: (a) => {
      const it = QBYID[a]; if (!it) { toast("Bu soru bildirilemez"); return; }
      if (st().reports.some((r) => r.id === a)) { toast("Bu soru zaten bildirildi"); return; }
      st().reports.push({ id: a, q: it.q.replace(/\s+/g, " ").slice(0, 90), ts: Date.now() }); S.save();
      toast("Bildirildi. Ayarlar'dan gönderebilirsin");
    },
    reportCopy: () => { Promise.resolve(copyText(reportText())).then((ok) => toast(ok ? "Kopyalandı" : "Kopyalanamadı")); },
    reportSend: () => {
      const repo = (window.CONFIG || {}).repo, n = st().reports.length;
      if (!repo || !n) return;
      openExternal("https://github.com/" + repo + "/issues/new?title=" + encodeURIComponent("Soru hataları (" + n + ")") + "&body=" + encodeURIComponent(reportText().slice(0, 6000)));
    },
    reportClear: () => { st().reports = []; S.save(); rerender(); },
    shareBackup: () => { if (NB() && NB().share) NB().share(S.exportJSON(true)); },
    unk: (a) => openUnknown(a),
    gloss: (a) => openGloss(a),
    speakAnth: (a) => { const f = findPassage(a); if (f) speakLong(plain(f.p.paras.join(" "))); },
    testNotify: () => { const nb = NB(); if (nb && nb.testNotification) nb.testNotification(); },
    toggleRead: (a) => {
      const on = st().seen.includes(a), d = S.day();
      if (on) st().seen = st().seen.filter((x) => x !== a); else st().seen.push(a);
      d.readIds = (d.readIds || []).filter((x) => x !== a); if (!on) d.readIds.push(a);
      d.read = d.readIds.length > 0;   // bugünkü plandaki okuma görevi
      S.save(); rerender();
    },
    anthDone: (a) => {
      const f = findPassage(a); if (!f) return;
      if (st().anth.read[a]) {   // işareti kaldır
        delete st().anth.read[a];
        S.day().anth = Object.values(st().anth.read).some((x) => S.dayKey(new Date(x.ts)) === S.today());
        S.save(); rerender(); return;
      }
      const rec = { ts: Date.now() };
      if (anthStart && anthStart.key === a) {
        const secs = (Date.now() - anthStart.t) / 1000, words = plain(f.p.paras.join(" ")).split(/\s+/).length;
        if (secs >= 20 && secs <= 3600) { rec.wpm = Math.round(words / (secs / 60)); toast("Okuma hızın ≈ " + rec.wpm + " kelime/dk"); }
      }
      st().anth.read[a] = rec; S.day().anth = true; S.save(); rerender();
    },
    gAdd: (a) => { const r = addGlossCard(a); if (r === null) return; toast(r ? "Kartlara eklendi" : "Zaten destede: çalışma kuyruğuna alındı"); closeSheet(); },
    gAddAll: (a) => {
      const f = findPassage(a); if (!f) return;
      let n = 0; f.p.glossary.forEach((g, i) => { if (addGlossCard(a + "." + i, true)) n++; });
      STUDY = null; toast(n + " terim desteye eklendi; yeni kartlarda önce gelecek"); rerender();
    },
    glossQuiz: (a) => { const items = makeGlossQuiz(a, 10); if (items.length) startQuiz(items, "practice", "Sözlükçe"); else toast("Test oluşturulamadı"); },
    startWrong: () => {
      const items = st().wrong.map(qById).filter(Boolean);
      if (!items.length) { toast("Yanlış listen boş. Harika!"); return; }
      startQuiz(shuffle(items).slice(0, 20), "practice", "Yanlışlar");
    },
    vocabQuiz: () => startQuiz(makeVocabQuiz(10), "practice", "Kelime"),
    deckQuiz: (a) => startQuiz(makeDeckQuiz(a, 10), "practice", DECKS[a].name),
    examSrc: (a) => { examFilter.src = a; STUDY = null; rerender(); },
    pastStart: (a) => { const i = a.indexOf("|"); startPast(a.slice(0, i), a.slice(i + 1)); },
    pastPaste: () => loadPackText($("#ptext").value.trim()),
    vaultOpen: () => {
      const code = $("#vcode").value;
      if (!code.trim()) { toast("Kodu yaz"); return; }
      toast("Açılıyor…");
      openVault(code).then((list) => { toast(list.length + " sınav açıldı"); rerender(); }).catch((e) => { const el = $("#verr"); if (el) el.textContent = "⚠️ " + e.message + ". Harfleri kontrol edip tekrar dene."; toast(e.message); });
    },
    pastDelete: (a) => {
      if (pastDelArmed !== a) { pastDelArmed = a; setTimeout(() => { pastDelArmed = ""; }, 5000); rerender(); return; }
      pastDelArmed = ""; PAST = PAST.filter((x) => x.id !== a); localStorage.setItem(PAST_KEY, JSON.stringify(PAST)); buildPast();
      const pref = "osym:" + a + ":";
      st().wrong = st().wrong.filter((id) => !id.startsWith(pref));
      if (st().session && st().session.items && st().session.items.some((x) => x.examId === a)) { st().session = null; Q = null; }
      S.save(); toast("Sınav silindi"); go("past");
    },
    startExam: (a) => {
      const n = Math.min(+a, totalQ());
      let items;
      if (n >= 80) {   // tam deneme: soru türleri gerçek sınava yaklaşık benzer dağılımda, türe göre gruplu
        const cloze = pickQuestions(["cloze"], Math.round(n * 0.13), null, true);
        const reading = pickQuestions(["reading"], Math.round(n * 0.2), null, true);
        const SW = { vocab: 0.2, grammar: 0.12, sentence: 0.1, trans_en: 0.07, trans_tr: 0.07, paracomp: 0.07, odd: 0.04 };
        const singleTarget = Math.max(0, n - cloze.length - reading.length);
        const swSum = Object.values(SW).reduce((x, y) => x + y, 0);
        const singles = [];
        Object.keys(SW).forEach((t) => singles.push(...pickQuestions([t], Math.round((singleTarget * SW[t]) / swSum), null, true)));
        if (singles.length > singleTarget) singles.length = singleTarget;
        if (singles.length < singleTarget) {
          const used = new Set(singles.map((q) => q.id));
          const extra = pickQuestions(Object.keys(SW), singleTarget + singles.length, null, true).filter((q) => !used.has(q.id));
          singles.push(...extra.slice(0, singleTarget - singles.length));
        }
        items = singles.concat(cloze, reading);
      } else {
        items = pickQuestions(Object.keys(window.QTYPES), n, null, true);
      }
      startQuiz(items, "exam", n >= 80 ? "Tam deneme" : "Sınav", items.length * 135);
    },
    toggleType: (a) => { prefs.types.has(a) ? prefs.types.delete(a) : prefs.types.add(a); rerender(); },
    setCount: (a) => { prefs.count = +a; rerender(); },
    wfilter: (a) => { filters.cat = a; document.querySelectorAll('[data-act="wfilter"]').forEach((b) => b.classList.toggle("on", b.dataset.arg === a)); updateWordList(); },
    open: (a) => go("reading/" + a),
    lesson: (a) => go("lesson/" + a),
    opt: (a) => {
      if (!Q) return;
      const i = +a, it = Q.items[Q.i];
      if (Q.mode === "exam") { Q.ans[Q.i] = i; Q.confirm = false; saveSession(); rerender(); return; }
      if (Q.ans[Q.i] !== null) return;
      touchQ(); const ms = Q.spent[Q.i];
      Q.ans[Q.i] = i; recordAnswer(it, i === it.a, ms); saveSession(); rerender();
    },
    next: () => { if (!Q) return; Q.confirm = false; touchQ(); if (Q.i + 1 >= Q.items.length) { if (Q.mode === "exam") return; finishQuiz(); } else { Q.i++; saveSession(); rerender(); window.scrollTo(0, 0); } },
    prev: () => { if (Q && Q.i > 0) { touchQ(); Q.i--; saveSession(); rerender(); window.scrollTo(0, 0); } },
    goto: (a) => { if (Q) { touchQ(); Q.i = +a; saveSession(); rerender(); window.scrollTo(0, 0); } },
    finishExam: () => { if (!Q) return; if (!Q.confirm && Q.ans.some((x) => x === null)) { Q.confirm = true; rerender(); } else finishQuiz(); },
    checkApp: () => { if (NB() && NB().checkUpdate) NB().checkUpdate(true); checkApk(); },
    applyUpdate: () => { if (NB() && NB().applyUpdate) NB().applyUpdate(); },
    dismissBanner: (k) => { if (k === "apk" && APK) APK.dismissed = true; else UPD.dismissed = true; renderBanner(); },
    updateNow: () => { fetchDaily(true).then(() => { if (location.hash === "#/settings") rerender(); }); },
    backup: () => { const r = copyText(S.exportJSON(true)); Promise.resolve(r).then((ok) => toast(ok ? "Yedek panoya kopyalandı" : "Kopyalanamadı")); },
    restore: () => {
      try { S.importJSON($("#restore").value.trim()); Q = null; STUDY = null; loadDaily(); syncReminder(); toast("Yedek yüklendi"); applyTheme(); go(""); }
      catch (e) { toast("Yedek geçersiz"); }
    },
    reset: () => { if (!resetArmed) { resetArmed = true; rerender(); setTimeout(() => { resetArmed = false; }, 4000); return; } resetArmed = false; S.reset(); Q = null; STUDY = null; loadDaily(); syncReminder(); applyTheme(); toast("Tüm veriler silindi"); go(""); }
  };

  document.addEventListener("click", (e) => {
    const t = e.target.closest("[data-act]");
    if (!t || t.disabled) return;
    if (t.classList.contains("spk") || t.dataset.act === "speak") e.stopPropagation();
    const f = ACT[t.dataset.act];
    if (f) f(t.dataset.arg === undefined ? undefined : t.dataset.arg);
  });
  document.addEventListener("change", (e) => {
    const k = e.target.dataset && e.target.dataset.bind;
    if (!k || k === "wq" || k === "dq") return;
    const v = e.target.value;
    st().settings[k] = (k === "tts" || k === "autoUpdate" || k === "remind" || k === "cardType" || k === "apkAuto" || k === "notifyUpdates") ? v === "true" : /^\d+$/.test(v) ? +v : v;
    STUDY = null; S.save(); if (k === "remind" || k === "remindTime" || k === "notifyUpdates") syncReminder(); toast("Kaydedildi");
  });
  document.addEventListener("input", (e) => {
    const d = e.target.dataset || {};
    if (d.bind === "wq") { filters.q = e.target.value; updateWordList(); }   // giriş kutusu yeniden çizilmez (klavye bozulmaz)
    if (d.bind === "dq") { deckFilter.q = e.target.value; const el = $("#dlist"); if (el) el.innerHTML = deckListHTML(lastDeck); }
    if (d.range) {
      const v = +e.target.value; setPref(d.range, v, false);
      const out = document.querySelector('[data-out="' + d.range + '"]'); if (out) out.textContent = "%" + v;
    }
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.id === "typed") { e.preventDefault(); ACT.flip(); } });

  function applyTheme() { window.UI.apply(st().settings); }
  if (window.matchMedia) { const mq = matchMedia("(prefers-color-scheme: dark)"); if (mq.addEventListener) mq.addEventListener("change", applyTheme); }

  /* gün değişince veya uygulamaya geri dönünce tazele */
  let curDay = S.today();
  function refresh(resumed) {
    const newDay = S.today() !== curDay;
    if (newDay) { curDay = S.today(); STUDY = null; loadDaily(); }
    if (resumed || newDay) {
      if (st().settings.autoUpdate && Date.now() - st().lastFetch > 6 * 3600000) fetchDaily(false).then((r) => { if (r && r.added && isHomeOrRead()) rerender(); });
      if (NB() && NB().checkUpdate) { try { NB().checkUpdate(false); } catch (e) { /* eski köprü */ } }
      syncReminder();
    }
    if (resumed) checkApk();
    if (newDay && location.hash !== "#/quiz" && $("#sheet").hidden) rerender();   // 5) yarım test ana sayfayı dünde bırakmaz
  }
  const isHomeOrRead = () => /^(#\/?(read)?)?$/.test(location.hash);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") refresh(true); });

  /* ================= Başlat ================= */
  window.addEventListener("hashchange", route);
  window.addEventListener("DOMContentLoaded", () => {
    applyTheme();
    route();
    if (NB() && NB().checkUpdate) { try { NB().checkUpdate(false); } catch (e) { /* eski köprü */ } }
    syncReminder();
    if (st().settings.autoUpdate && Date.now() - st().lastFetch > 6 * 3600000) {
      fetchDaily(false).then((r) => { if (r && r.added && isHomeOrRead()) rerender(); });
    }
    window.UI.bindPinch(() => +st().settings.readScale || 100, (v) => setPref("readScale", v, false));
    setInterval(() => refresh(false), 60000);
    checkApk();
    try { if (NB() && NB().ready) NB().ready(); } catch (e) { /* eski köprü */ }   // açılış başarılı: güncelleme geçerli sayılır
    // Tarayıcıda (WebView dışında) çevrimdışı kullanım için service worker
    if ("serviceWorker" in navigator && location.protocol === "https:" && location.hostname !== "appassets.androidplatform.net") {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  });
  window.__app = { openVault, autoVault, importPack, PAST_Q, deckWords, deckQueue, makeDeckQuiz, makeDeckItem, checkApk, saveSession, syncReminder, reminderBody, fetchDaily, loadDaily, dailySets, VIEWS, ACT, st, allWords, pickQuestions, SINGLES, SETS, QBYID, makeVocabQuiz, route };
  autoVault();
})();
