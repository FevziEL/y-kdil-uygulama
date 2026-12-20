/* YÖKDİL Sağlık — ana uygulama. Sunucu yok; veri cihazda (localStorage). */
(function () {
  "use strict";
  const S = Store;
  const st = () => S.state;
  const DAY = 86400000;
  const INTERVALS = [0, 1, 2, 4, 8, 16, 32]; // kutuya göre gün
  const APP_VERSION = "1.0.0";

  /* ================= Yardımcılar ================= */
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
  const LET = ["A", "B", "C", "D", "E"];
  const isCore = (cat) => cat === "h" || cat === "a" || cat === "u";
  const catName = (c) => (c === "u" ? "Kendi kelimem" : window.TOPICS[c] || (c === "env" ? "Çevre" : c));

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
  const BASE_DECK = window.VOCAB.map((a) => ({ id: a[0], w: a[0], pos: a[1], tr: a[2], syn: a[3], ex: a[4], exTr: a[5], cat: a[6] }));
  function allWords() {
    const c = st().custom.map((a) => ({ id: a[0], w: a[0], pos: a[1], tr: a[2], syn: a[3] || "", ex: a[4] || "", exTr: a[5] || "", cat: "u" }));
    return BASE_DECK.concat(c);
  }
  const wordMap = () => { const m = {}; allWords().forEach((w) => { m[w.id.toLowerCase()] = w; }); return m; };

  const QBYID = {};
  const SINGLES = [];
  const SETS = [];
  Object.keys(window.QS_RAW).forEach((type) => {
    window.QS_RAW[type].forEach((r, i) => {
      const q = { id: type + (i + 1), type, q: r[0], o: r[1], a: LET.indexOf(r[2]), e: r[3], topic: r[4] || "h", tag: r[5] || "" };
      QBYID[q.id] = q; SINGLES.push(q);
    });
  });
  window.SETS_RAW.forEach((s) => {
    const set = { id: s.id, type: s.type, topic: s.topic, title: s.title, text: s.text, qs: [] };
    s.qs.forEach((r, i) => {
      const q = { id: s.id + "." + (i + 1), type: s.type, q: r[0], o: r[1], a: LET.indexOf(r[2]), e: r[3], topic: s.topic, setId: s.id, passage: s.text, title: s.title, n: i + 1 };
      QBYID[q.id] = q; set.qs.push(q);
    });
    SETS.push(set);
  });
  const totalQ = () => Object.keys(QBYID).length;

  /* ================= Android köprüsü: uygulama güncellemesi ve hatırlatma ================= */
  const NB = () => window.AndroidBridge || null;
  let UPD = { state: "idle" };
  function nativeInfo() { try { return JSON.parse(NB().getInfo()); } catch (e) { return null; } }
  const pad2 = (n) => String(n).padStart(2, "0");
  function reminderBody() {
    const due = dueWords().length;
    const fresh = Math.min(newSlotsToday(), allWords().filter((w) => !st().cards[w.id]).length);
    const parts = [];
    if (due) parts.push(due + " kelime tekrarı");
    if (fresh) parts.push(fresh + " yeni kart");
    parts.push("10 soru");
    const tp = todaysPassage();
    return "Bugünkü çalışma: " + parts.join(", ") + "." + (tp ? " Günün paragrafı: " + tp.set.title + "." : "");
  }
  function syncReminder() {
    const nb = NB(); if (!nb || !nb.setReminder) return;
    try {
      const s = st().settings, hm = String(s.remindTime || "20:00").split(":").map(Number);
      nb.setReminder(!!s.remind, hm[0] || 0, hm[1] || 0, reminderBody(), activityOf(S.today()) > 0 ? S.today() : "");
    } catch (e) { /* köprü yoksa sessiz geç */ }
  }
  let syncTimer;
  function syncSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(syncReminder, 1500); }
  function renderBanner() {
    const el = $("#banner"); if (!el) return;
    const u = UPD;
    if (u.dismissed || (u.state !== "ready" && u.state !== "apk")) { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    el.innerHTML = u.state === "ready"
      ? "<div><b>Yeni sürüm hazır</b>" + (u.version ? " (v" + esc(u.version) + ")" : "") + (u.notes ? '<div class="muted">' + esc(u.notes).replace(/\n/g, "<br>") + "</div>" : "") + '</div><div class="bn-btns"><button class="btn small" data-act="applyUpdate">Yenile</button><button class="btn small ghost" data-act="dismissBanner">Sonra</button></div>'
      : "<div><b>Uygulamanın yeni APK'sı var</b><div class=\"muted\">Bu güncelleme için APK'yı yeniden kurman gerekiyor.</div></div><div class=\"bn-btns\">" + (u.url ? '<a class="btn small" href="' + esc(u.url) + '">İndir</a>' : "") + '<button class="btn small ghost" data-act="dismissBanner">Sonra</button></div>';
  }
  window.onNativeUpdate = (o) => {
    UPD = o || { state: "idle" };
    renderBanner();
    if (location.hash === "#/settings") rerender();
    if (UPD.state === "none") toast("Uygulama güncel");
    if (UPD.state === "error") toast("Güncelleme denetlenemedi: " + (UPD.msg || "hata"));
  };

  /* ================= Günlük paragraflar (internetten güncelleme) ================= */
  function loadDaily() {
    for (let i = SETS.length - 1; i >= 0; i--) if (SETS[i].daily) SETS.splice(i, 1);
    Object.keys(QBYID).forEach((k) => { if (k.indexOf("d-") === 0) delete QBYID[k]; });
    st().daily.forEach((d) => {
      const id = "d-" + d.id;
      const set = { id, type: "reading", topic: d.topic, title: d.title, text: d.text, date: d.date, daily: true, qs: [] };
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
    if (exact) return { set: exact, label: "Bugünün paragrafı" };
    const newest = list[0];
    if (newest.date < S.today() && !st().seen.includes(newest.id)) return { set: newest, label: "Yeni paragraf" };
    return { set: list[Math.floor(Date.now() / DAY) % list.length], label: "Arşivden bir paragraf" };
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
        if (!byId[v.id]) added++;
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
  function recordAnswer(item, ok) {
    const s = st(), day = S.day();
    day.qs++; if (ok) day.ok++;
    const t = s.tstat[item.type] || (s.tstat[item.type] = { n: 0, ok: 0 });
    t.n++; if (ok) t.ok++;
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
  function streak() {
    const d = new Date(); let n = 0;
    if (!activityOf(S.dayKey(d))) d.setDate(d.getDate() - 1);
    while (activityOf(S.dayKey(d)) > 0) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  /* ================= Kelime kartları (aralıklı tekrar) ================= */
  const cardState = (w) => { const c = st().cards[w.id]; return !c ? "new" : c.b >= 4 ? "master" : "learn"; };
  function dueWords() {
    const now = Date.now(), cs = st().cards;
    return allWords().filter((w) => cs[w.id] && cs[w.id].due <= now).sort((a, b) => cs[a.id].due - cs[b.id].due);
  }
  function newSlotsToday() {
    const s = st();
    const used = s.intro.date === S.today() ? s.intro.n : 0;
    return Math.max(0, s.settings.newPerDay - used);
  }
  function pickNewWords(slots) {
    const unseen = allWords().filter((w) => !st().cards[w.id]);
    const core = unseen.filter((w) => isCore(w.cat)), other = unseen.filter((w) => !isCore(w.cat));
    const ratio = st().settings.otherRatio / 100;
    let nOther = Math.min(other.length, Math.round(slots * ratio));
    let nCore = Math.min(core.length, slots - nOther);
    nOther = Math.min(other.length, slots - nCore);
    return core.slice(0, nCore).concat(shuffle(other).slice(0, nOther));
  }
  function rateCard(word, r) {
    const s = st(), now = Date.now();
    let c = s.cards[word.id];
    const day = S.day();
    if (!c) {
      c = s.cards[word.id] = { b: 0, due: 0, n: 0, ok: 0 };
      if (s.intro.date !== S.today()) s.intro = { date: S.today(), n: 0 };
      s.intro.n++; day.newc++;
    }
    c.n++; day.cards++;
    if (r === "again") { c.b = 0; c.due = now + 10 * 60000; }
    else if (r === "hard") { c.b = Math.max(1, c.b); c.due = now + Math.max(1, Math.ceil(INTERVALS[c.b] / 2)) * DAY; }
    else { c.ok++; c.b = Math.min(6, c.b + 1); c.due = now + INTERVALS[c.b] * DAY; }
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
  function hl(text) {
    const map = wordMap(); let out = "", last = 0, m;
    const re = /[A-Za-z][A-Za-z'-]*/g;
    while ((m = re.exec(text))) {
      out += esc(text.slice(last, m.index));
      const w = lookup(m[0], map);
      out += w ? '<span class="vw" data-act="word" data-arg="' + esc(w.id) + '">' + esc(m[0]) + "</span>" : esc(m[0]);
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
  function pickQuestions(types, count, tag) {
    const all = unitsOf(types, tag).sort((a, b) => priority(b) - priority(a));
    const core = all.filter((u) => isCore(u.topic)), other = all.filter((u) => !isCore(u.topic));
    const targetOther = tag ? 0 : Math.round((count * st().settings.otherRatio) / 100);
    const chosen = []; let n = 0;
    for (const u of other) { if (n >= targetOther) break; chosen.push(u); n += u.items.length; }
    for (const u of core) { if (n >= count) break; chosen.push(u); n += u.items.length; }
    if (n < count) for (const u of other) { if (n >= count) break; if (!chosen.includes(u)) { chosen.push(u); n += u.items.length; } }
    // setler kendi içinde sıralı kalır, birimlerin sırası karışır
    return shuffle(chosen).flatMap((u) => u.items);
  }

  function makeVocabQuiz(n) {
    const words = allWords();
    const pool = shuffle(words).sort((a, b) => {
      const ca = st().cards[a.id], cb = st().cards[b.id];
      return (ca ? ca.b : -1) - (cb ? cb.b : -1) + (Math.random() - 0.5) * 3;
    }).slice(0, n);
    const first = (t) => t.split(/[,;]/)[0].trim();
    return pool.map((w, i) => {
      const toTR = i % 2 === 0;
      const same = words.filter((x) => x.id !== w.id && x.pos === w.pos);
      const others = same.length >= 4 ? same : words.filter((x) => x.id !== w.id);
      const bad = shuffle(others).filter((x) =>
        toTR ? first(x.tr) !== first(w.tr)
             : !(w.syn || "").toLowerCase().split(/,\s*/).includes(x.w.toLowerCase()) && first(x.tr) !== first(w.tr)).slice(0, 4);
      const opts = shuffle([w].concat(bad));
      const info = w.w + " (" + w.pos + "): " + w.tr + (w.syn ? " — eş anlamlı: " + w.syn : "");
      return {
        id: "vq:" + w.id, ephemeral: true, wordId: w.id, type: "vq", topic: w.cat,
        q: toTR ? "“" + w.w + "” (" + w.pos + ") kelimesinin Türkçe karşılığı hangisidir?" : "“" + first(w.tr) + "” anlamına gelen İngilizce kelime hangisidir?",
        o: opts.map((x) => (toTR ? first(x.tr) : x.w)), a: opts.indexOf(w), e: info
      };
    });
  }

  /* ================= Oturum durumları ================= */
  let Q = null;       // soru oturumu
  let LAST = null;    // son sonuç
  let STUDY = null;   // kart oturumu
  let timer = null;
  const prefs = { types: new Set(["vocab", "grammar", "sentence", "trans_en", "trans_tr", "paracomp", "odd", "cloze", "reading"]), count: 10 };
  const filters = { cat: "all", q: "" };

  function startQuiz(items, mode, label, limit) {
    if (!items.length) { toast("Bu seçimde soru yok"); return; }
    Q = { mode, items, i: 0, ans: new Array(items.length).fill(null), label, start: Date.now(), limit: limit || 0, confirm: false };
    location.hash = "#/quiz";
  }

  /* ================= Görünümler ================= */
  const VIEWS = {};
  const headerBar = (title, back, right) =>
    '<header class="bar">' + (back ? '<button class="icon" data-act="back" aria-label="Geri">‹</button>' : "") +
    "<h1>" + esc(title) + '</h1><div class="right">' + (right || "") + "</div></header>";

  /* ---- Ana sayfa ---- */
  VIEWS.home = {
    tab: "home",
    render() {
      const s = st(), key = S.today(), act = activityOf(key), goal = s.settings.goal;
      const due = dueWords().length, slots = newSlotsToday();
      const newAvail = Math.min(slots, allWords().filter((w) => !s.cards[w.id]).length);
      const core = allWords().filter((w) => isCore(w.cat));
      const dayNo = Math.floor(Date.now() / DAY);
      const wod = core[dayNo % core.length];
      const R = 34, C = 2 * Math.PI * R, prog = Math.min(1, act / goal);
      const weak = Object.keys(s.tstat).filter((t) => window.QTYPES[t] && s.tstat[t].n >= 5).map((t) => ({ t, acc: pct(s.tstat[t].ok, s.tstat[t].n) })).sort((a, b) => a.acc - b.acc)[0];
      return headerBar("YÖKDİL Sağlık", false,
        '<button class="icon" data-act="go" data-arg="stats" aria-label="İstatistik">📊</button><button class="icon" data-act="go" data-arg="settings" aria-label="Ayarlar">⚙️</button>') +
        '<section class="card hero"><svg class="ring" viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="' + R + '" class="ring-bg"/><circle cx="40" cy="40" r="' + R + '" class="ring-fg" stroke-dasharray="' + (C * prog).toFixed(1) + " " + C.toFixed(1) + '" transform="rotate(-90 40 40)"/><text x="40" y="45" text-anchor="middle" class="ring-t">' + Math.min(100, pct(act, goal)) + "%</text></svg>" +
        '<div><div class="hero-t">Bugün ' + act + " / " + goal + '</div><div class="muted">Kart + soru sayısı</div><div class="streak">🔥 ' + streak() + " günlük seri</div></div></section>" +
        '<section class="grid2">' +
        '<button class="card tile" data-act="go" data-arg="study"><span class="tile-ico">🔤</span><b>Kelime çalış</b><span class="muted">' + due + " tekrar · " + newAvail + " yeni</span></button>" +
        '<button class="card tile" data-act="quick"><span class="tile-ico">✅</span><b>Hızlı soru çöz</b><span class="muted">10 karışık soru</span></button>' +
        '<button class="card tile" data-act="go" data-arg="exam"><span class="tile-ico">⏳</span><b>Deneme sınavı</b><span class="muted">Süreli mini sınav</span></button>' +
        '<button class="card tile" data-act="startWrong"><span class="tile-ico">♻️</span><b>Yanlışlarım</b><span class="muted">' + s.wrong.length + " soru</span></button>" +
        "</section>" +
        (weak && weak.acc < 70 ? '<section class="card"><div class="muted">Zayıf noktan</div><b>' + esc(window.QTYPES[weak.t].name) + "</b> · %" + weak.acc + ' doğru<br><button class="btn small" data-act="practiceType" data-arg="' + weak.t + '">Bu türden çalış</button></section>' : "") +
        (() => { const tp = todaysPassage(); return tp ? '<button class="card row" data-act="open" data-arg="' + tp.set.id + '"><div><div class="muted">' + tp.label + '</div><b>' + esc(tp.set.title) + '</b><div class="muted">' + tp.set.qs.length + ' soru' + (st().seen.includes(tp.set.id) ? '' : ' · Yeni') + '</div></div><span class="chev">›</span></button>' : ''; })() +
        '<section class="card wod"><div class="muted">Günün kelimesi</div><div class="wod-w">' + esc(wod.w) + ' <button class="icon" data-act="speak" data-arg="' + esc(wod.w) + '" aria-label="Dinle">🔊</button></div><div class="muted">' + esc(wod.pos) + "</div><div>" + esc(wod.tr) + '</div><div class="ex">' + esc(wod.ex) + "</div></section>" +
        '<p class="foot">Sağlık dışı konular: %' + s.settings.otherRatio + " · Ayarlardan değiştirebilirsin.</p>";
    }
  };

  /* ---- Kelime ana sayfa ---- */
  VIEWS.vocab = {
    tab: "vocab",
    render() {
      const ws = allWords(), s = st();
      const n = { new: 0, learn: 0, master: 0 };
      ws.forEach((w) => { n[cardState(w)]++; });
      const due = dueWords().length;
      return headerBar("Kelime") +
        '<section class="card"><div class="stats3"><div><b>' + n.new + '</b><span>Yeni</span></div><div><b>' + n.learn + '</b><span>Öğreniliyor</span></div><div><b>' + n.master + "</b><span>Pekişti</span></div></div>" +
        '<div class="meter"><i style="width:' + pct(n.master, ws.length) + '%"></i></div><div class="muted">' + ws.length + " kelimenin %" + pct(n.master, ws.length) + " pekişti</div></section>" +
        '<button class="btn big" data-act="go" data-arg="study">Kartları çalış (' + due + " tekrar + " + Math.min(newSlotsToday(), n.new) + ' yeni)</button>' +
        '<button class="btn ghost big" data-act="vocabQuiz">Kelime testi (10 soru)</button>' +
        '<button class="btn ghost big" data-act="go" data-arg="words">Kelime listesi ve kendi kelimelerim</button>' +
        '<p class="foot">Günde ' + s.settings.newPerDay + " yeni kart. Bildikçe aralıklar uzar (1-2-4-8-16-32 gün).</p>";
    }
  };

  /* ---- Kart çalışma ---- */
  VIEWS.study = {
    tab: "vocab", full: true,
    render() {
      if (!STUDY) {
        const queue = dueWords().slice(0, 60).concat(pickNewWords(newSlotsToday()));
        STUDY = { queue, i: 0, flip: false, total: queue.length, again: 0, good: 0, hard: 0 };
      }
      const S_ = STUDY;
      if (S_.i >= S_.queue.length) {
        const d = S_;
        STUDY = null;
        return headerBar("Kelime", true) +
          '<section class="card center"><div class="big-emoji">' + (d.total ? "🎉" : "👌") + "</div><h2>" + (d.total ? "Seans tamam!" : "Şimdilik çalışılacak kart yok") + "</h2>" +
          (d.total ? '<p class="muted">' + d.total + " kart · ✔ " + d.good + " · ~ " + d.hard + " · ✖ " + d.again + "</p>" : '<p class="muted">Yeni kart sınırına ulaştın ya da tekrar zamanı gelmedi. İstersen ayarlardan günlük yeni kart sayısını artır veya soru çöz.</p>') +
          '<button class="btn" data-act="go" data-arg="vocab">Kelime sayfası</button> <button class="btn ghost" data-act="quick">Soru çöz</button></section>';
      }
      const w = S_.queue[S_.i], c = st().cards[w.id];
      const tag = !c ? '<span class="pill new">Yeni</span>' : '<span class="pill">Kutu ' + c.b + "</span>";
      const front = '<div class="fc-w">' + esc(w.w) + '</div><div class="muted">' + esc(w.pos) + "</div>";
      const back = '<div class="fc-tr">' + esc(w.tr) + "</div>" +
        (w.syn ? '<div class="fc-syn">≈ ' + esc(w.syn) + "</div>" : "") +
        (w.ex ? '<div class="ex">' + hl(w.ex) + "</div>" + (w.exTr ? '<div class="ex-tr">' + esc(w.exTr) + "</div>" : "") : "");
      return headerBar("Kart " + (S_.i + 1) + "/" + S_.queue.length, true, '<span class="pill">' + esc(catName(w.cat)) + "</span>") +
        '<div class="progress"><i style="width:' + pct(S_.i, S_.queue.length) + '%"></i></div>' +
        '<section class="card flash" data-act="flip">' + tag + '<button class="icon spk" data-act="speak" data-arg="' + esc(w.w) + '" aria-label="Dinle">🔊</button>' + front +
        (S_.flip ? '<hr class="sep">' + back : '<div class="tap">Cevabı görmek için dokun</div>') + "</section>" +
        (S_.flip
          ? '<div class="rate"><button class="btn bad" data-act="rate" data-arg="again">Bilmiyorum</button><button class="btn mid" data-act="rate" data-arg="hard">Zor</button><button class="btn good" data-act="rate" data-arg="good">Biliyorum</button></div>'
          : '<button class="btn big" data-act="flip">Cevabı göster</button>');
    }
  };

  /* ---- Kelime listesi ---- */
  VIEWS.words = {
    tab: "vocab",
    render() {
      const ws = allWords();
      const f = filters, q = f.q.trim().toLowerCase();
      const list = ws.filter((w) => {
        if (f.cat === "core" && !(w.cat === "h" || w.cat === "a")) return false;
        if (f.cat === "other" && (isCore(w.cat))) return false;
        if (f.cat === "u" && w.cat !== "u") return false;
        if (f.cat === "learn" && cardState(w) === "new") return false;
        return !q || w.w.toLowerCase().includes(q) || w.tr.toLowerCase().includes(q);
      });
      const chip = (id, name) => '<button class="chip' + (f.cat === id ? " on" : "") + '" data-act="wfilter" data-arg="' + id + '">' + name + "</button>";
      return headerBar("Kelime listesi", true) +
        '<input class="search" id="wsearch" type="search" placeholder="Ara: kelime veya anlam" value="' + esc(f.q) + '" data-bind="wq" autocomplete="off">' +
        '<div class="chips">' + chip("all", "Tümü") + chip("core", "Sağlık/Akademik") + chip("other", "Diğer konular") + chip("learn", "Çalıştıklarım") + chip("u", "Kendi kelimelerim") + "</div>" +
        '<details class="card"><summary>➕ Kendi kelimeni ekle</summary><form id="addw" class="form"><input name="w" placeholder="İngilizce kelime" required><input name="tr" placeholder="Türkçe anlamı" required><input name="ex" placeholder="Örnek cümle (isteğe bağlı)"><button class="btn" type="submit">Ekle</button></form></details>' +
        '<div class="muted pad">' + list.length + " kelime</div>" +
        '<ul class="list">' + list.slice(0, 400).map((w) => {
          const stt = cardState(w);
          return '<li data-act="word" data-arg="' + esc(w.id) + '"><span class="dot ' + stt + '"></span><div><b>' + esc(w.w) + '</b> <span class="muted">' + esc(w.pos) + "</span><br><span>" + esc(w.tr) + "</span></div></li>";
        }).join("") + "</ul>" + (list.length > 400 ? '<p class="foot">İlk 400 kelime gösteriliyor; aramayı daralt.</p>' : "");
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
        '<section class="grid2"><button class="card tile" data-act="startWrong"><span class="tile-ico">♻️</span><b>Yanlışlarım</b><span class="muted">' + s.wrong.length + ' soru</span></button>' +
        '<button class="card tile" data-act="go" data-arg="exam"><span class="tile-ico">⏳</span><b>Deneme sınavı</b><span class="muted">Süreli</span></button></section>' +
        '<p class="foot">Soru bankası: ' + totalQ() + " soru (özgün sorular; gerçek sınav sorusu değildir).</p>";
    }
  };

  /* ---- Deneme sınavı seçimi ---- */
  VIEWS.exam = {
    tab: "practice",
    render() {
      const last = st().exams.slice(-3).reverse();
      const mk = (n) => '<button class="btn big" data-act="startExam" data-arg="' + n + '">' + n + " soru · " + Math.round((n * 135) / 60) + " dk</button>";
      return headerBar("Deneme sınavı", true) +
        '<section class="card"><p>Gerçek sınavdaki gibi: yanıt ver, süreyi yönet. Açıklamalar sınav bitince görünür. Soru başına ortalama <b>2 dk 15 sn</b> ayrılır.</p>' + mk(20) + mk(40) + "</section>" +
        (last.length ? '<section class="card"><h3>Son denemeler</h3><ul class="plain">' + last.map((e) => "<li>" + new Date(e.ts).toLocaleDateString("tr-TR") + " — <b>" + e.correct + "/" + e.total + "</b> (%" + pct(e.correct, e.total) + ") · " + Math.round(e.secs / 60) + " dk</li>").join("") + "</ul></section>" : "");
    }
  };

  /* ---- Soru oturumu ---- */
  VIEWS.quiz = {
    tab: "practice", full: true,
    render() {
      if (!Q) { location.hash = "#/practice"; return ""; }
      const it = Q.items[Q.i], exam = Q.mode === "exam";
      const sel = Q.ans[Q.i], answered = sel !== null;
      const typeName = it.type === "vq" ? "Kelime testi" : window.QTYPES[it.type].name;
      let passage = "";
      if (it.passage) {
        let html = hl(it.passage);
        if (it.type === "cloze") html = html.replace("(" + it.n + ") ------", "<mark>(" + it.n + ") ------</mark>");
        passage = '<details class="card passage" open><summary>' + esc(it.title || "Metin") + "</summary><p>" + html + "</p></details>";
      }
      const stem = it.type === "cloze" ? "Boşluk " + esc(it.q) : esc(it.q);
      const opts = it.o.map((o, i) => {
        let cls = "opt";
        if (!exam && answered) { if (i === it.a) cls += " right"; else if (i === sel) cls += " wrong"; }
        if (exam && i === sel) cls += " chosen";
        return '<button class="' + cls + '" data-act="opt" data-arg="' + i + '"' + (!exam && answered ? " disabled" : "") + '><b>' + LET[i] + '</b><span>' + esc(o) + "</span></button>";
      }).join("");
      let fb = "";
      if (!exam && answered) {
        const ok = sel === it.a;
        fb = '<div class="fb ' + (ok ? "ok" : "no") + '"><b>' + (ok ? "Doğru ✔" : "Yanlış ✖ — doğru cevap " + LET[it.a]) + "</b><p>" + esc(it.e) + "</p></div>" +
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
        '<div class="badges"><span class="pill">' + esc(typeName) + '</span><span class="pill">' + esc(catName(it.topic)) + "</span></div>" +
        passage + '<section class="card q"><div class="stem">' + stem + '</div><div class="opts">' + opts + "</div></section>" + fb + nav;
    },
    after() { if (Q && Q.mode === "exam") startTimer(); const f = $(".fb"); if (f) f.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  };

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
    const exam = Q.mode === "exam";
    const secs = Math.round((Date.now() - Q.start) / 1000);
    let correct = 0;
    const byType = {};
    Q.items.forEach((it, i) => {
      const a = Q.ans[i], ok = a === it.a;
      if (ok) correct++;
      const t = byType[it.type] || (byType[it.type] = { n: 0, ok: 0 });
      t.n++; if (ok) t.ok++;
      if (exam) { if (a !== null) recordAnswer(it, ok); else if (!it.ephemeral && !st().wrong.includes(it.id)) { st().wrong.push(it.id); S.save(); } }
    });
    LAST = { mode: Q.mode, label: Q.label, items: Q.items, ans: Q.ans, correct, total: Q.items.length, secs, byType };
    if (exam) { st().exams.push({ ts: Date.now(), total: LAST.total, correct, secs }); S.save(); }
    Q = null;
    location.hash = "#/results";
  }

  /* ---- Sonuç ---- */
  VIEWS.results = {
    tab: "practice",
    render() {
      if (!LAST) { location.hash = "#/practice"; return ""; }
      const L = LAST, p = pct(L.correct, L.total);
      const emoji = p >= 80 ? "🏆" : p >= 60 ? "👍" : "💪";
      const types = Object.keys(L.byType).map((t) => "<li><span>" + esc(t === "vq" ? "Kelime testi" : window.QTYPES[t].name) + "</span><b>" + L.byType[t].ok + "/" + L.byType[t].n + "</b></li>").join("");
      const review = L.items.map((it, i) => {
        const a = L.ans[i], ok = a === it.a;
        if (ok) return "";
        return '<details class="card rev"><summary>' + (i + 1) + ". " + esc(it.q.length > 90 ? it.q.slice(0, 90) + "…" : it.q) + '</summary><div class="stem">' + esc(it.q) + "</div>" +
          "<p>Senin cevabın: <b>" + (a === null ? "boş" : LET[a] + ") " + esc(it.o[a])) + "</b></p><p>Doğru cevap: <b>" + LET[it.a] + ") " + esc(it.o[it.a]) + "</b></p><p class=\"muted\">" + esc(it.e) + "</p></details>";
      }).join("");
      return headerBar("Sonuç") +
        '<section class="card center"><div class="big-emoji">' + emoji + '</div><h2>' + L.correct + " / " + L.total + ' doğru</h2><div class="muted">%' + p + " · " + Math.max(1, Math.round(L.secs / 60)) + ' dk</div><ul class="plain split">' + types + "</ul></section>" +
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
        return '<button class="card row" data-act="open" data-arg="' + s.id + '"><div><b>' + esc(s.title) + (isNew ? ' <span class="pill new">Yeni</span>' : '') + '</b><div class="muted">' + (s.date ? s.date + " · " : "") + s.qs.length + " soru · " + esc(catName(s.topic)) + (done.length ? " · " + ok + "/" + s.qs.length + " doğru" : "") + '</div></div><span class="chev">›</span></button>';
      };
      return headerBar("Okuma") +
        '<p class="muted pad">Metindeki altı çizili kelimelere dokun: anlamını gör, kartlara ekle.</p>' +
        (dailySets().length ? "<h3 class=\"pad\">Günlük paragraflar</h3>" + dailySets().map((s) => row(s, !st().seen.includes(s.id))).join("") : "") +
        "<h3 class=\"pad\">Okuma parçaları</h3>" + SETS.filter((s) => s.type === "reading" && !s.daily).map(row).join("") +
        "<h3 class=\"pad\">Cloze metinleri</h3>" + SETS.filter((s) => s.type === "cloze").map(row).join("");
    }
  };
  VIEWS.reading = {
    tab: "read",
    render(arg) {
      const s = SETS.find((x) => x.id === arg);
      if (!s) { location.hash = "#/read"; return ""; }
      if (!st().seen.includes(s.id)) { st().seen.push(s.id); S.save(); }
      return headerBar(s.title, true) +
        '<section class="card article"><div class="badges"><span class="pill">' + esc(window.QTYPES[s.type].name) + '</span><span class="pill">' + esc(catName(s.topic)) + '</span></div><p>' + hl(s.text) + "</p>" +
        '<button class="btn ghost small" data-act="speakSet" data-arg="' + s.id + '">🔊 Metni dinle</button></section>' +
        '<button class="btn big" data-act="startSet" data-arg="' + s.id + '">Soruları çöz (' + s.qs.length + ")</button>";
    }
  };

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
      if (!g) { location.hash = "#/grammar"; return ""; }
      const n = SINGLES.filter((q) => q.tag === g.id).length;
      return headerBar(g.title, true) +
        '<section class="card lesson"><p>' + g.intro + "</p><ul>" + g.points.map((p) => "<li>" + p + "</li>").join("") + "</ul>" +
        '<h3>Örnekler</h3><ul class="plain">' + g.examples.map((e) => "<li>" + e + "</li>").join("") + "</ul></section>" +
        '<button class="btn big" data-act="startTag" data-arg="' + g.id + '">Bu konudan soru çöz (' + n + ")</button>";
    }
  };

  /* ---- İstatistik ---- */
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
      return headerBar("İstatistik", true) +
        '<section class="card"><div class="stats3"><div><b>' + streak() + "</b><span>Gün serisi</span></div><div><b>" + n.master + "</b><span>Pekişen kelime</span></div><div><b>%" + pct(tot.ok, tot.n) + "</b><span>Soru başarısı</span></div></div></section>" +
        '<section class="card"><h3>Son 14 gün</h3><div class="spark">' + days.map((x) => '<div class="sp" title="' + x.k + ": " + x.a + '"><i style="height:' + Math.max(3, (100 * x.a) / max) + '%"></i><span>' + x.l + "</span></div>").join("") + "</div></section>" +
        '<section class="card"><h3>Soru türüne göre başarı</h3>' + (bars || '<p class="muted">Henüz soru çözmedin.</p>') + "</section>" +
        '<section class="card"><h3>Kelime durumu</h3><p>Yeni: <b>' + n.new + "</b> · Öğreniliyor: <b>" + n.learn + "</b> · Pekişti: <b>" + n.master + "</b></p><p class=\"muted\">Çözülen soru: " + tot.n + " · Doğru: " + tot.ok + " · Yanlış listesi: " + s.wrong.length + "</p></section>";
    }
  };

  /* ---- Ayarlar ---- */
  VIEWS.settings = {
    tab: "home",
    render() {
      const s = st().settings;
      const sel = (key, vals, fmt) => '<select data-bind="' + key + '">' + vals.map((v) => '<option value="' + v + '"' + (String(s[key]) === String(v) ? " selected" : "") + ">" + (fmt ? fmt(v) : v) + "</option>").join("") + "</select>";
      return headerBar("Ayarlar", true) +
        '<section class="card form"><label>Günlük yeni kart ' + sel("newPerDay", [5, 10, 15, 20, 30]) + "</label>" +
        "<label>Günlük hedef (kart + soru) " + sel("goal", [15, 20, 30, 50, 80]) + "</label>" +
        '<label>Sağlık dışı konu oranı ' + sel("otherRatio", [0, 10, 20, 30, 50], (v) => "%" + v) + "</label>" +
        '<label>Tema ' + sel("theme", ["auto", "light", "dark"], (v) => ({ auto: "Otomatik", light: "Açık", dark: "Koyu" }[v])) + "</label>" +
        '<label>Sesli telaffuz ' + sel("tts", [true, false], (v) => (v ? "Açık" : "Kapalı")) + "</label></section>" +
        '<section class="card form"><h3>Günlük paragraflar</h3><p class="muted">Her gün yeni YDS/YÖKDİL tarzı sağlık paragrafları internetten yüklenir; yüklendikten sonra çevrimdışı da okunur. ' + dailySets().length + " paragraf yüklü" + (st().lastFetch ? " · son güncelleme: " + new Date(st().lastFetch).toLocaleString("tr-TR") : "") + ".</p>" +
        '<label>Açılışta otomatik güncelle ' + sel("autoUpdate", [true, false], (v) => (v ? "Açık" : "Kapalı")) + '</label><button class="btn" data-act="updateNow">Şimdi güncelle</button></section>' +
        '<section class="card form"><h3>Uygulama güncellemesi ve bildirimler</h3>' + nativeSettings(sel) + "</section>" +
        '<section class="card"><h3>Yedek</h3><p class="muted">İlerlemen yalnızca bu cihazda tutulur. Telefon değiştirirsen yedeği kopyalayıp yeni cihaza yapıştır.</p>' +
        '<button class="btn" data-act="backup">Yedeği panoya kopyala</button>' +
        '<textarea id="restore" placeholder="Yedeği buraya yapıştır…" rows="3"></textarea><button class="btn ghost" data-act="restore">Yedekten yükle</button></section>' +
        '<section class="card"><h3>Verileri sıfırla</h3><button class="btn bad" data-act="reset">' + (resetArmed ? "Emin misin? Dokun ve sil" : "Tüm ilerlemeyi sil") + "</button></section>" +
        '<p class="foot">YÖKDİL Sağlık v' + APP_VERSION + " · " + allWords().length + " kelime · " + totalQ() + " soru</p>";
    }
  };
  let resetArmed = false;
  function nativeSettings(sel) {
    if (!NB() || !NB().getInfo) return '<p class="muted">Otomatik güncelleme ve bildirimler Android uygulamasında çalışır. Tarayıcı sürümü her açılışta güncel dosyaları alır.</p>';
    const i = nativeInfo() || {};
    const status = { checking: "Denetleniyor…", none: "Uygulama güncel.", ready: "Yeni sürüm hazır; Yenile'ye dokun.", apk: "Yeni APK gerekiyor.", error: "Denetlenemedi: " + (UPD.msg || "") }[UPD.state] || "";
    const hours = []; for (let h = 6; h <= 23; h++) hours.push(pad2(h) + ":00");
    return '<p class="muted">Sürüm ' + esc(i.versionName || "?") + " · derleme " + esc(i.build || "?") + " · " + (i.source === "ota" ? "internetten güncellendi" : "APK içindeki sürüm") + (status ? "<br>" + esc(status) : "") + "</p>" +
      '<button class="btn" data-act="checkApp">Güncellemeleri denetle</button>' +
      '<p class="muted">Web dosyaları değişince uygulama bunları kendiliğinden indirir (APK kurmaya gerek yok). Yalnızca native kod değişirse yeni APK istenir.</p>' +
      '<label>Bildirimler (hatırlatma, yeni paragraf, güncelleme) ' + sel("remind", [true, false], (v) => (v ? "Açık" : "Kapalı")) + "</label>" +
      "<label>Hatırlatma saati " + sel("remindTime", hours) + "</label>";
  }

  /* ================= Yönlendirme ================= */
  function route() {
    clearInterval(timer);
    const parts = location.hash.replace(/^#\/?/, "").split("/");
    const name = parts[0] || "home", arg = decodeURIComponent(parts[1] || "");
    const v = VIEWS[name] || VIEWS.home;
    if (name !== "quiz" && Q && Q.mode !== "exam") { /* oturum açık kalabilir */ }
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
    if (v.after) v.after();
    bindForms();
    window.scrollTo(0, y);
  }
  function go(h) { location.hash = "#/" + h; }

  function bindForms() {
    const f = $("#addw");
    if (f) f.addEventListener("submit", (e) => {
      e.preventDefault();
      const d = new FormData(f), w = String(d.get("w")).trim(), tr = String(d.get("tr")).trim();
      if (!w || !tr) return;
      if (wordMap()[w.toLowerCase()]) { toast("Bu kelime zaten listede"); return; }
      st().custom.push([w, "", tr, "", String(d.get("ex") || "").trim(), "", "u"]);
      S.save(); toast("Kelime eklendi"); rerender();
    });
  }

  /* ================= Kelime kartı penceresi ================= */
  function openSheet(id) {
    const w = wordMap()[String(id).toLowerCase()];
    if (!w) return;
    const c = st().cards[w.id];
    const sh = $("#sheet");
    sh.innerHTML = '<div class="sheet-bg" data-act="closeSheet"></div><div class="sheet-card"><button class="icon close" data-act="closeSheet" aria-label="Kapat">✕</button>' +
      '<div class="wod-w">' + esc(w.w) + ' <button class="icon" data-act="speak" data-arg="' + esc(w.w) + '" aria-label="Dinle">🔊</button></div><div class="muted">' + esc(w.pos) + " · " + esc(catName(w.cat)) + "</div>" +
      "<h3>" + esc(w.tr) + "</h3>" + (w.syn ? '<div class="fc-syn">≈ ' + esc(w.syn) + "</div>" : "") +
      (w.ex ? '<div class="ex">' + esc(w.ex) + "</div>" + (w.exTr ? '<div class="ex-tr">' + esc(w.exTr) + "</div>" : "") : "") +
      '<div class="muted pad">' + (c ? "Kutu " + c.b + " · " + c.n + " tekrar" : "Henüz çalışılmadı") + "</div>" +
      '<button class="btn" data-act="promote" data-arg="' + esc(w.id) + '">' + (c ? "Şimdi tekrar et" : "Çalışma kuyruğuna ekle") + "</button>" +
      (w.cat === "u" ? ' <button class="btn ghost" data-act="delWord" data-arg="' + esc(w.id) + '">Sil</button>' : "") + "</div>";
    sh.hidden = false;
  }
  const closeSheet = () => { $("#sheet").hidden = true; };

  /* ================= Olaylar ================= */
  const ACT = {
    go: (a) => go(a),
    back: () => { if (history.length > 1) history.back(); else go(""); },
    speak: (a) => speak(a),
    speakSet: (a) => { const s = SETS.find((x) => x.id === a); if (s) speak(s.text); },
    word: (a) => openSheet(a),
    closeSheet,
    promote: (a) => {
      const w = wordMap()[a.toLowerCase()]; if (!w) return;
      const c = st().cards[w.id] || (st().cards[w.id] = { b: 0, due: 0, n: 0, ok: 0 });
      c.due = Date.now(); S.save(); closeSheet(); toast("Çalışma kuyruğuna eklendi");
      if (location.hash === "#/words" || location.hash === "#/vocab") rerender();
    },
    delWord: (a) => { st().custom = st().custom.filter((x) => x[0] !== a); delete st().cards[a]; S.save(); closeSheet(); rerender(); },
    flip: () => { if (STUDY) { STUDY.flip = !STUDY.flip; rerender(); } },
    rate: (a) => {
      if (!STUDY) return;
      const w = STUDY.queue[STUDY.i];
      rateCard(w, a);
      if (a === "again") { STUDY.again++; STUDY.queue.splice(Math.min(STUDY.i + 4, STUDY.queue.length), 0, w); }
      else if (a === "hard") STUDY.hard++; else STUDY.good++;
      STUDY.i++; STUDY.flip = false; rerender();
    },
    quick: () => startQuiz(pickQuestions(Object.keys(window.QTYPES), 10), "practice", "Soru"),
    startPractice: () => {
      const types = Array.from(prefs.types);
      if (!types.length) { toast("En az bir tür seç"); return; }
      startQuiz(pickQuestions(types, prefs.count), "practice", "Soru");
    },
    practiceType: (a) => startQuiz(pickQuestions([a], 10), "practice", window.QTYPES[a].name),
    startTag: (a) => startQuiz(pickQuestions(["grammar"], 10, a), "practice", "Gramer"),
    startSet: (a) => { const s = SETS.find((x) => x.id === a); if (s) startQuiz(s.qs.slice(), "practice", s.type === "cloze" ? "Cloze" : "Okuma"); },
    startWrong: () => {
      const items = st().wrong.map((id) => QBYID[id]).filter(Boolean);
      if (!items.length) { toast("Yanlış listen boş. Harika!"); return; }
      startQuiz(shuffle(items).slice(0, 20), "practice", "Yanlışlar");
    },
    vocabQuiz: () => startQuiz(makeVocabQuiz(10), "practice", "Kelime"),
    startExam: (a) => {
      const n = Math.min(+a, totalQ()), items = pickQuestions(Object.keys(window.QTYPES), n).slice(0, n + 3);
      startQuiz(items, "exam", "Sınav", items.length * 135);
    },
    toggleType: (a) => { prefs.types.has(a) ? prefs.types.delete(a) : prefs.types.add(a); rerender(); },
    setCount: (a) => { prefs.count = +a; rerender(); },
    wfilter: (a) => { filters.cat = a; rerender(); },
    open: (a) => go("reading/" + a),
    lesson: (a) => go("lesson/" + a),
    opt: (a) => {
      if (!Q) return;
      const i = +a, it = Q.items[Q.i];
      if (Q.mode === "exam") { Q.ans[Q.i] = i; Q.confirm = false; rerender(); return; }
      if (Q.ans[Q.i] !== null) return;
      Q.ans[Q.i] = i; recordAnswer(it, i === it.a); rerender();
    },
    next: () => { if (!Q) return; Q.confirm = false; if (Q.i + 1 >= Q.items.length) { if (Q.mode === "exam") return; finishQuiz(); } else { Q.i++; rerender(); window.scrollTo(0, 0); } },
    prev: () => { if (Q && Q.i > 0) { Q.i--; rerender(); window.scrollTo(0, 0); } },
    goto: (a) => { if (Q) { Q.i = +a; rerender(); window.scrollTo(0, 0); } },
    finishExam: () => { if (!Q) return; if (!Q.confirm && Q.ans.some((x) => x === null)) { Q.confirm = true; rerender(); } else finishQuiz(); },
    checkApp: () => { if (NB() && NB().checkUpdate) NB().checkUpdate(true); },
    applyUpdate: () => { if (NB() && NB().applyUpdate) NB().applyUpdate(); },
    dismissBanner: () => { UPD.dismissed = true; renderBanner(); },
    updateNow: () => { fetchDaily(true).then(() => { if (location.hash === "#/settings") rerender(); }); },
    backup: () => { const r = copyText(S.exportJSON()); Promise.resolve(r).then((ok) => toast(ok ? "Yedek panoya kopyalandı" : "Kopyalanamadı")); },
    restore: () => {
      try { S.importJSON($("#restore").value.trim()); toast("Yedek yüklendi"); applyTheme(); go(""); }
      catch (e) { toast("Yedek geçersiz"); }
    },
    reset: () => { if (!resetArmed) { resetArmed = true; rerender(); setTimeout(() => { resetArmed = false; }, 4000); return; } resetArmed = false; S.reset(); applyTheme(); toast("Tüm veriler silindi"); go(""); }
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
    if (!k || k === "wq") return;
    const v = e.target.value;
    st().settings[k] = (k === "tts" || k === "autoUpdate" || k === "remind") ? v === "true" : /^\d+$/.test(v) ? +v : v;
    S.save(); if (k === "theme") applyTheme(); if (k === "remind" || k === "remindTime") syncReminder(); toast("Kaydedildi");
  });
  document.addEventListener("input", (e) => {
    if (e.target.dataset && e.target.dataset.bind === "wq") {
      filters.q = e.target.value;
      const pos = e.target.selectionStart;
      rerender();
      const el = $("#wsearch"); if (el) { el.focus(); el.setSelectionRange(pos, pos); }
    }
  });

  function applyTheme() {
    const t = st().settings.theme;
    document.documentElement.dataset.theme = t === "auto" ? "" : t;
    const dark = t === "dark" || (t === "auto" && window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    const m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? "#0f172a" : "#1f4fbf";
  }

  /* ================= Başlat ================= */
  window.addEventListener("hashchange", route);
  window.addEventListener("DOMContentLoaded", () => {
    applyTheme();
    route();
    if (NB() && NB().checkUpdate) { try { NB().checkUpdate(false); } catch (e) { /* eski köprü */ } }
    syncReminder();
    if (st().settings.autoUpdate && Date.now() - st().lastFetch > 6 * 3600000) {
      fetchDaily(false).then((r) => { if (r && r.added && /^#\/(read)?$/.test(location.hash)) rerender(); });
    }
    // Tarayıcıda (WebView dışında) çevrimdışı kullanım için service worker
    if ("serviceWorker" in navigator && location.protocol === "https:" && location.hostname !== "appassets.androidplatform.net") {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    }
  });
  window.__app = { syncReminder, reminderBody, fetchDaily, loadDaily, dailySets, VIEWS, ACT, st, allWords, pickQuestions, SINGLES, SETS, QBYID, makeVocabQuiz, route };
})();
