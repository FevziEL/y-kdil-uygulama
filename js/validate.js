/* Günlük içerik doğrulaması. Hem uygulama (tarayıcı) hem tools/ komutları (Node) kullanır. */
(function (root) {
  const TOPICS = ["h", "a", "env", "tech", "eco", "soc", "psy"];
  const isStr = (v, min, max) => typeof v === "string" && v.trim().length >= min && v.length <= max;

  /* Bir günlük paragraf kaydını doğrular; geçerliyse temiz kopyayı, değilse null döndürür.
   * errors verilirse nedenleri içine yazar. */
  function item(it, errors) {
    const err = (m) => { if (errors) errors.push(m); return null; };
    if (!it || typeof it !== "object") return err("kayıt nesne değil");
    if (!/^[a-z0-9][a-z0-9-]{2,40}$/.test(String(it.id || ""))) return err("id geçersiz (a-z, 0-9, tire; 3-41 karakter): " + it.id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(it.date || ""))) return err(it.id + ": date YYYY-AA-GG olmalı");
    if (!isStr(it.title, 1, 120)) return err(it.id + ": title 1-120 karakter olmalı");
    if (!isStr(it.text, 60, 2500)) return err(it.id + ": text 60-2500 karakter olmalı");
    if (it.tr !== undefined && !isStr(it.tr, 40, 4000)) return err(it.id + ": tr (Türkçe çeviri) 40-4000 karakter olmalı");
    const topic = it.topic || "h";
    if (!TOPICS.includes(topic)) return err(it.id + ": topic geçersiz: " + topic);
    if (!Array.isArray(it.qs) || it.qs.length < 1 || it.qs.length > 6) return err(it.id + ": qs 1-6 soru içermeli");
    const qs = [];
    for (let i = 0; i < it.qs.length; i++) {
      const q = it.qs[i], tag = it.id + " soru " + (i + 1);
      if (!Array.isArray(q) || q.length < 4) return err(tag + ": [kök, [5 seçenek], harf, açıklama] biçiminde olmalı");
      if (!isStr(q[0], 3, 400)) return err(tag + ": soru kökü 3-400 karakter olmalı");
      if (!Array.isArray(q[1]) || q[1].length !== 5 || !q[1].every((o) => isStr(o, 1, 220))) return err(tag + ": tam 5 seçenek olmalı");
      if (new Set(q[1].map((o) => o.trim().toLowerCase())).size !== 5) return err(tag + ": seçenekler birbirinden farklı olmalı");
      if (!/^[A-E]$/.test(String(q[2]))) return err(tag + ": doğru cevap A-E harfi olmalı");
      if (!isStr(q[3], 3, 700)) return err(tag + ": açıklama 3-700 karakter olmalı");
      qs.push([q[0], q[1].slice(), q[2], q[3]]);
    }
    return { id: it.id, date: it.date, title: it.title.trim(), text: it.text.trim(), tr: it.tr ? it.tr.trim() : "", topic, qs };
  }

  const api = { item, TOPICS };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.ContentValidate = api;
})(typeof window !== "undefined" ? window : globalThis);
