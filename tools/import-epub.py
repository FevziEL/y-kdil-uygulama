#!/usr/bin/env python3
"""YDS/YÖKDİL okuma antolojisi EPUB'larını content/anthology/<sürüm>.json dosyalarına çevirir.

Kullanım:  python3 tools/import-epub.py dosya1.epub dosya2.epub ...
Beklenen biçim: passage_NN.xhtml (başlık, rozetler, <p> paragraflar, <strong> anahtar kelimeler) ve
glossary.xhtml (gloss-NN bölümleri: term-head, term-pos, tanım, Synonyms).
EPUB dosyaları güvenilmeyen veri olarak ele alınır: yalnızca metin okunur, hiçbir şey çalıştırılmaz."""
import html, json, os, re, sys, zipfile

OUT = os.path.join(os.path.dirname(__file__), "..", "content", "anthology")
MONTHS = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"]

def clean(s):
    s = re.sub(r"<[^>]+>", "", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()

def inline(s):
    s = re.sub(r"<strong>(.*?)</strong>", lambda m: "**" + clean(m.group(1)) + "**", s, flags=re.S)
    s = re.sub(r"<(?!/?strong)[^>]+>", "", s)       # kalan etiketleri at
    s = html.unescape(re.sub(r"\s+", " ", s)).strip()
    return s

def read(z, name):
    cands = [n for n in z.namelist() if n.endswith("/" + name) or n == name]
    return z.read(cands[0]).decode("utf-8") if cands else ""

def edition_id(path):
    base = re.sub(r"^[0-9a-f]{8}-", "", os.path.basename(path)[:-5])
    m = re.search(r"(\d{4})-(\d{2})-(\d{2})_(\d{2})(?:_(\d+))?$", base)
    if not m: raise SystemExit("Dosya adından tarih/saat çıkarılamadı: " + base)
    y, mo, d, h, extra = m.groups()
    return "e%s%s%s-%s%s" % (y, mo, d, h, "" if not extra else chr(ord("a") + int(extra))), "%s-%s-%s" % (y, mo, d), h + ":00", int(mo), int(d), int(y)

def convert(path):
    eid, date, slot, mo, d, y = edition_id(path)
    z = zipfile.ZipFile(path)
    cover = read(z, "cover.xhtml")
    meta = clean(re.search(r'class="cover-meta">(.*?)</p>', cover, re.S).group(1)) if "cover-meta" in cover else ""
    gl_html = read(z, "glossary.xhtml")
    gloss = {}
    for sec in re.finditer(r'<section class="glossary-section" id="gloss-(\d+)">(.*?)</section>', gl_html, re.S):
        items = []
        for li in re.finditer(r'<li class="glossary-item">(.*?)</li>', sec.group(2), re.S):
            t = li.group(1)
            term = clean(re.search(r'term-head">(.*?)</span>', t, re.S).group(1))
            pos = clean(re.search(r'term-pos">(.*?)</span>', t, re.S).group(1)).strip("()")
            syn_m = re.search(r'<span class="term-syn">.*?</em>(.*?)</span>', t, re.S)
            syn = clean(syn_m.group(1)).rstrip(".") if syn_m else ""
            body = re.sub(r'<span class="term-syn">.*?</span>', "", re.sub(r'<span class="term-head">.*?</span>', "", re.sub(r'<span class="term-pos">.*?</span>', "", t, flags=re.S), flags=re.S), flags=re.S)
            definition = clean(body).lstrip(":").strip()
            items.append({"t": term, "pos": pos, "def": definition, "syn": syn})
        gloss[int(sec.group(1))] = items
    passages = []
    for n in sorted(int(re.search(r"passage_(\d+)", x).group(1)) for x in z.namelist() if re.search(r"passage_\d+\.xhtml$", x)):
        h = read(z, "passage_%02d.xhtml" % n)
        title = clean(re.search(r"<h1[^>]*>(.*?)</h1>", h, re.S).group(1))
        title = re.sub(r"^Passage\s+\d+:\s*", "", title)
        badges = [clean(b) for b in re.findall(r'<span class="badge">(.*?)</span>', h, re.S)]
        level = "C2" if badges and "C2" in badges[0] else "C1"
        paras = [inline(p) for p in re.findall(r"<p>(.*?)</p>", h, re.S)]
        paras = [p for p in paras if p]
        passages.append({"n": n, "title": title, "level": level, "subject": badges[1] if len(badges) > 1 else "", "paras": paras, "glossary": gloss.get(n, [])})
    return {"id": eid, "date": date, "slot": slot, "label": "%d %s %d · %s" % (d, MONTHS[mo - 1], y, slot), "meta": meta, "passages": passages}

if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for p in sys.argv[1:]:
        ed = convert(p)
        out = os.path.join(OUT, ed["id"] + ".json")
        json.dump(ed, open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        bold = lambda ps: sum(len(re.findall(r"\*\*(.+?)\*\*", x)) for x in ps["paras"])
        print("%s  %d metin, %d kalın kelime, %d sözlükçe girdisi  (%s)" % (ed["id"], len(ed["passages"]), sum(bold(x) for x in ed["passages"]), sum(len(x["glossary"]) for x in ed["passages"]), ed["meta"][:40]))
