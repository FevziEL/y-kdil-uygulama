/* Arayüz yardımcıları: ikonlar, temalar, metin boyutu, okuma ayarları ve iki parmakla yakınlaştırma. */
(function () {
  "use strict";

  const P = {
    home: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v9.5h13V10"/><path d="M10 19.5v-5h4v5"/>',
    words: '<rect x="3" y="5" width="14" height="15" rx="2.5"/><path d="M7 2.5h11.5A2.5 2.5 0 0 1 21 5v12"/><path d="m7 16 3-8 3 8M8 13.5h4"/>',
    quiz: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 2.8 2.8L16.5 9.5"/>',
    book: '<path d="M12 6.5C10 5 7 4.5 3.5 5v13.5c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5c-3.500-.5-6.500 0-8.500 1.500Z"/><path d="M12 6.500V20"/>',
    grammar: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3Z"/><path d="M5 17a3 3 0 0 1 3-3h11"/><path d="M9 8h6"/>',
    chart: '<path d="M4 20V11M10 20V4M16 20v-7M22 20H2"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.500l1.700 1.700M16.800 16.800l1.700 1.700M5.500 18.500l1.700-1.700M16.800 7.200l1.700-1.700"/>',
    type: '<path d="M3 18 8 6l5 12M4.800 14h6.400"/><path d="M15 18l3-7 3 7M16 15.500h4"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9Z"/><path d="M16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7Z"/>',
    timer: '<circle cx="12" cy="13.500" r="7.500"/><path d="M12 9.500v4l2.500 2M9.500 2.500h5"/>',
    redo: '<path d="M20 12a8 8 0 1 1-2.400-5.700L20 8.500"/><path d="M20 3.500v5h-5"/>',
    cards: '<rect x="4" y="7" width="12" height="13" rx="2.500"/><path d="M8 4h9a3 3 0 0 1 3 3v9"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.200"/>',
    flame: '<path d="M12 3c1 4 6 5.500 6 11a6 6 0 0 1-12 0c0-2.500 1.200-4 2.500-5 .3 1.500 1 2.300 2 2.800C10 9 10.500 5.500 12 3Z"/>',
    calendar: '<rect x="3.500" y="5" width="17" height="15.500" rx="2.500"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
    focus: '<path d="M4 9V5.500A1.500 1.500 0 0 1 5.500 4H9M15 4h3.500A1.500 1.500 0 0 1 20 5.500V9M20 15v3.500a1.500 1.500 0 0 1-1.500 1.500H15M9 20H5.500A1.500 1.500 0 0 1 4 18.500V15"/>',
    undo: '<path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6v1"/>'
  };
  const icon = (name, cls) => '<svg class="ic' + (cls ? " " + cls : "") + '" viewBox="0 0 24 24" aria-hidden="true">' + (P[name] || "") + "</svg>";

  const THEMES = [
    { id: "auto", name: "Otomatik", bg: "linear-gradient(135deg,#f5f7fc 50%,#000 50%)", dark: false },
    { id: "light", name: "Açık", bg: "#f4f6fb", dark: false },
    { id: "sepia", name: "Sepya", bg: "#f6efe0", dark: false },
    { id: "night", name: "Gece", bg: "#10151f", dark: true },
    { id: "amoled", name: "AMOLED siyah", bg: "#000000", dark: true },
    { id: "navy", name: "Lacivert", bg: "#0b1533", dark: true },
    { id: "forest", name: "Orman", bg: "#0c1a15", dark: true }
  ];
  const ACCENTS = [
    { id: "blue", name: "Mavi", c: "#3b6ef5" }, { id: "teal", name: "Turkuaz", c: "#0f9f95" }, { id: "violet", name: "Mor", c: "#8257e5" },
    { id: "rose", name: "Gül", c: "#d9467a" }, { id: "amber", name: "Kehribar", c: "#c77908" }
  ];
  const BARS = { light: "#f4f6fb", sepia: "#f6efe0", night: "#10151f", amoled: "#000000", navy: "#0b1533", forest: "#0c1a15" };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const systemDark = () => !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const resolve = (s) => (s.theme === "auto" || !BARS[s.theme] ? (systemDark() ? s.darkVariant || "night" : "light") : s.theme);

  /** Ayarları sayfaya uygular (tema, vurgu rengi, metin boyutu, okuma görünümü). */
  function apply(s) {
    const theme = resolve(s), root = document.documentElement;
    root.dataset.theme = theme;
    root.dataset.accent = s.accent || "blue";
    root.style.fontSize = clamp(+s.zoom || 100, 80, 160) + "%";
    root.style.setProperty("--read-scale", clamp(+s.readScale || 100, 80, 200) / 100);
    root.style.setProperty("--read-line", s.lineSpace === "wide" ? "2.05" : s.lineSpace === "tight" ? "1.45" : "1.72");
    root.classList.toggle("serif", !!s.serif);
    root.classList.toggle("calm", !!s.reduceMotion);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = BARS[theme];
    try {
      const nb = window.AndroidBridge;
      if (nb && nb.setBars) nb.setBars(BARS[theme], theme === "light" || theme === "sepia");
    } catch (e) { /* eski APK: sistem çubukları sabit kalır */ }
  }

  const stepper = (key, value, label) =>
    '<div class="stepper"><button class="step" data-act="step" data-arg="' + key + ':-5" aria-label="' + label + ' küçült">A−</button>' +
    '<input type="range" min="80" max="' + (key === "readScale" ? 200 : 160) + '" step="5" value="' + value + '" data-range="' + key + '" aria-label="' + label + '">' +
    '<button class="step big" data-act="step" data-arg="' + key + ':5" aria-label="' + label + ' büyüt">A+</button><output data-out="' + key + '">%' + value + "</output></div>";
  const seg = (key, value, opts) =>
    '<div class="seg">' + opts.map((o) => '<button class="' + (String(value) === String(o[0]) ? "on" : "") + '" data-act="pref" data-arg="' + key + ":" + o[0] + '">' + o[1] + "</button>").join("") + "</div>";

  /** "Görünüm" panelinin içeriği. */
  function appearanceHTML(s) {
    const swatches = THEMES.map((t) => '<button class="swatch' + (s.theme === t.id ? " on" : "") + '" data-act="pref" data-arg="theme:' + t.id + '"><i style="background:' + t.bg + '"></i><span>' + t.name + "</span></button>").join("");
    const dots = ACCENTS.map((a) => '<button class="dotc' + (s.accent === a.id ? " on" : "") + '" style="--c:' + a.c + '" data-act="pref" data-arg="accent:' + a.id + '" aria-label="' + a.name + '"></button>').join("");
    return '<h3>Tema</h3><div class="swatches">' + swatches + "</div>" +
      (s.theme === "auto" ? '<p class="muted">Telefon koyu moddayken kullanılacak tema:</p>' + seg("darkVariant", s.darkVariant, [["night", "Gece"], ["amoled", "AMOLED"], ["navy", "Lacivert"], ["forest", "Orman"]]) : "") +
      "<h3>Vurgu rengi</h3><div class=\"dots\">" + dots + "</div>" +
      "<h3>Uygulama yazı boyutu</h3>" + stepper("zoom", s.zoom, "Uygulama yazısı") +
      "<h3>Okuma metni boyutu</h3>" + stepper("readScale", s.readScale, "Okuma yazısı") +
      '<p class="muted">Okuma ekranlarında iki parmakla yakınlaştırıp uzaklaştırabilirsin.</p>' +
      '<div class="sample zoomable"><p>Early diagnosis improves the chances of recovery.</p></div>' +
      "<h3>Satır aralığı</h3>" + seg("lineSpace", s.lineSpace, [["tight", "Sık"], ["normal", "Normal"], ["wide", "Geniş"]]) +
      "<h3>Okuma yazı tipi</h3>" + seg("serif", !!s.serif, [[false, "Düz"], [true, "Kitap (serif)"]]) +
      "<h3>Animasyonlar</h3>" + seg("reduceMotion", !!s.reduceMotion, [[false, "Açık"], [true, "Azaltılmış"]]);
  }

  /* İki parmakla yakınlaştırma: yalnızca okuma alanlarında, metin boyutunu değiştirir. */
  function bindPinch(getScale, setScale) {
    let start = 0, base = 100, active = false, last = 100;
    const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
    document.addEventListener("touchstart", (e) => {
      if (e.touches.length !== 2 || !e.target.closest || !e.target.closest(".zoomable")) return;
      active = true; start = dist(e.touches) || 1; base = getScale(); last = base;
    }, { passive: true });
    document.addEventListener("touchmove", (e) => {
      if (!active || e.touches.length !== 2) return;
      e.preventDefault();
      last = clamp(Math.round((base * dist(e.touches)) / start / 5) * 5, 80, 200);
      document.documentElement.style.setProperty("--read-scale", last / 100);
    }, { passive: false });
    const end = () => { if (!active) return; active = false; if (last !== base) setScale(last); };
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", end);
  }

  window.UI = { icon, apply, appearanceHTML, bindPinch, resolve, clamp, THEMES, ACCENTS };
})();
