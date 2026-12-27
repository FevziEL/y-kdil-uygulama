/* Yerel veri deposu: her şey cihazdaki localStorage'ta tutulur (internet gerekmez). */
(function () {
  const KEY = "yokdil.v1";
  const defaults = () => ({
    v: 1,
    settings: { newPerDay: 10, otherRatio: 20, goal: 30, theme: "auto", tts: true, autoUpdate: true, remind: true, remindTime: "20:00", notifyUpdates: true, examDate: "", cardDir: "en", cardType: false,
      darkVariant: "night", accent: "blue", zoom: 100, readScale: 100, lineSpace: "normal", serif: false, reduceMotion: false, apkAuto: false },
    cards: {},      // kelime kartları: {id: {b: kutu 0-6, due: zaman, n: tekrar, ok: doğru}}
    custom: [],     // kullanıcının eklediği kelimeler (VOCAB ile aynı biçim)
    qstat: {},      // soru istatistiği: {id: {n, ok, last}}
    tstat: {},      // tür istatistiği: {type: {n, ok}}
    wrong: [],      // yanlış yapılan, henüz doğrulanmamış soru kimlikleri
    days: {},       // günlük etkinlik: {"2026-12-20": {cards, qs, ok, newc}}
    exams: [],      // deneme sınavı geçmişi
    intro: { date: "", n: 0 },
    introD: { date: "" }, // konu destelerinde bugün açılan yeni kartlar: {date, pv: n, ...}
    daily: [],      // internetten gelen günlük paragraflar (doğrulanmış)
    seen: [],       // "Okudum" diye işaretlenen metin kimlikleri
    opened: [],     // açılmış metinler ("Yeni" etiketi için; okundu sayılmaz)
    lastFetch: 0,   // son başarılı güncelleme zamanı
    reports: [],    // "hata bildir" ile işaretlenen sorular
    reads: {},      // okuma hızı kayıtları {paragrafId: {wpm, ts}}
    anth: { read: {} }, // antoloji: okunan metinler {"sürüm.n": {ts, wpm}}
    plan: { date: "", tag: "", type: "" },  // bugünün planında sabitlenen konu
    session: null,  // yarım kalan soru/sınav oturumu
    bestStreak: 0
  });

  let state = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || "null");
    if (raw && typeof raw === "object") merge(raw);
  } catch (e) { /* bozuk veri: varsayılanlarla devam */ }

  function merge(raw) {
    const d = defaults();
    state = Object.assign({}, d, raw);
    state.settings = Object.assign({}, d.settings, raw.settings && typeof raw.settings === "object" ? raw.settings : {});
    state.intro = Object.assign({}, d.intro, raw.intro && typeof raw.intro === "object" ? raw.intro : {});
    state.introD = Object.assign({}, d.introD, raw.introD && typeof raw.introD === "object" ? raw.introD : {});
    state.anth = Object.assign({}, d.anth, raw.anth && typeof raw.anth === "object" ? raw.anth : {});
    if (!state.anth.read || typeof state.anth.read !== "object") state.anth.read = {};
    ["seen", "opened", "wrong", "custom", "daily", "exams", "reports"].forEach((k) => { if (!Array.isArray(state[k])) state[k] = []; });
    // eski sürüm ayarları
    const s = state.settings;
    if (s.theme === "dark") s.theme = "night";
    if (s.fontSize === "large") s.zoom = 115;
    if (s.fontSize === "xl") s.zoom = 125;
    delete s.fontSize;
  }

  const pad = (n) => String(n).padStart(2, "0");
  function dayKey(date) {
    const d = date || new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  const Store = {
    get state() { return state; },
    save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* kota dolu */ } },
    dayKey,
    today() { return dayKey(); },
    day(key) {
      const k = key || dayKey();
      return state.days[k] || (state.days[k] = { cards: 0, qs: 0, ok: 0, newc: 0 });
    },
    /* light: günlük paragraflar hariç (internetten yeniden indirilir); paylaşım penceresi büyük veriyi taşıyamaz */
    exportJSON(light) { return JSON.stringify(light ? Object.assign({}, state, { daily: [], lastFetch: 0 }) : state); },
    importJSON(text) {
      const raw = JSON.parse(text);
      if (!raw || typeof raw !== "object" || !raw.settings || !raw.cards) throw new Error("Geçersiz yedek");
      // paylaşılan (hafif) yedekte günlük paragraf yoktur: cihazdakiler kalsın
      if (!Array.isArray(raw.daily) || !raw.daily.length) { raw.daily = state.daily; raw.lastFetch = state.lastFetch; }
      merge(raw);
      Store.save();
    },
    reset() { state = defaults(); Store.save(); }
  };
  window.Store = Store;
})();
