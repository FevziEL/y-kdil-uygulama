/* Gramer özetleri (YDS/YÖKDİL'de en çok sorulan konular). id = soru etiketi (tag). */
window.GRAMMAR = [
{ id: "tense", title: "Zamanlar (Tenses)", icon: "⏱",
  intro: "Sınavda zaman sorularının çoğu zarf ipuçlarıyla çözülür. Önce cümledeki zaman ifadesini bul.",
  points: [
    "<b>since + başlangıç noktası / for + süre</b> → present perfect (<i>has treated</i>) veya present perfect continuous.",
    "<b>by the time + past simple</b> → ana cümlede <b>past perfect</b> (<i>had lost</i>).",
    "<b>by the end of / by next year</b> → <b>future perfect</b> (<i>will have tested</i>).",
    "<b>while / when</b> ile süren eylem + kesen eylem → süren eylem <b>past continuous</b>, kesen eylem past simple.",
    "<b>ago, yesterday, in 1998, last week</b> → past simple. <b>already, yet, so far, recently, ever</b> → genellikle present perfect.",
    "Gelecek planı/öngörü: <i>will</i>; önceden planlanmış: <i>be going to</i>; tarifeli: present simple."
  ],
  examples: ["The patient <b>has been</b> in hospital <b>since</b> Monday.", "By the time help arrived, he <b>had lost</b> consciousness."]
},
{ id: "passive", title: "Edilgen çatı (Passive)", icon: "↔",
  intro: "Fiilin yapanı önemsizse veya bilinmiyorsa edilgen kullanılır; akademik/tıbbi metinlerde çok yaygındır.",
  points: [
    "<b>be + V3</b>: <i>is given, was performed, will be published, has been approved, must be taken</i>.",
    "<b>It is said / believed / estimated / known that …</b> = <b>Özne + is said to V1</b> (<i>is said to be effective</i>); geçmiş için <i>to have V3</i>.",
    "<b>need / want / deserve + V-ing</b> edilgen anlam taşır: <i>The wound needs cleaning.</i>",
    "<b>have / get + nesne + V3</b> (ettirgen): <i>She had her blood pressure checked.</i>",
    "Edilgen cümlede zaman, ‘be’ fiilinin hâlinden okunur; hata çoğunlukla V3 veya be fiilinin yanlış seçilmesinden çıkar."
  ],
  examples: ["The drug <b>was approved</b> last year.", "Vitamin D deficiency <b>is known to increase</b> the risk of fractures."]
},
{ id: "cond", title: "Koşul cümleleri (Conditionals)", icon: "❓",
  intro: "If cümleciğindeki zamandan ana cümlenin yapısını bul. Yan cümle ‘unless’ ise anlam olumsuzdur.",
  points: [
    "<b>Tip 0</b>: If + present, present — genel doğrular.",
    "<b>Tip 1</b>: If + present, will/may/can + V1 — gerçekçi gelecek.",
    "<b>Tip 2</b>: If + past (<i>were</i>), would/could + V1 — şimdiki/gelecekteki gerçek dışı durum.",
    "<b>Tip 3</b>: If + had V3, would/could have V3 — geçmişe ilişkin pişmanlık.",
    "<b>Devrik:</b> <i>Had she come…</i> (tip 3), <i>Were he to…</i>, <i>Should you need…</i> — ‘if’ düşer, yardımcı fiil başa geçer.",
    "<b>Unless</b> = if … not; <b>provided/providing that, as long as</b> = yeter ki; <b>otherwise</b> = aksi takdirde; <b>but for + isim</b> = -mese idi."
  ],
  examples: ["If the disease <b>had been diagnosed</b> earlier, the patient <b>could have been saved</b>.", "<b>Unless</b> the fever drops, call a doctor."]
},
{ id: "rel", title: "İlgi cümlecikleri (Relative clauses)", icon: "🔗",
  intro: "Cümlecikteki boşluğun görevine bak: özne mi, nesne mi, iyelik mi, yer/zaman mı?",
  points: [
    "<b>who / that</b> (insan, özne), <b>whom</b> (insan, nesne), <b>which / that</b> (nesne/hayvan), <b>whose + isim</b> (iyelik).",
    "<b>where</b> = in which, <b>when</b> = in/on which, <b>why</b> = for which.",
    "<b>Edat + whom/which</b>: <i>the hospital in which she was born</i>. ‘that’ ve ‘where’ edattan sonra gelmez.",
    "<b>Reduced relative</b>: <i>drugs (which were) tested</i> → V3; <i>patients (who are) suffering</i> → V-ing.",
    "<b>Virgüllü</b> ilgi cümleciği ek bilgi verir ve ‘that’ ile kurulmaz: <i>The drug, which was approved…</i>",
    "Miktar + of + whom/which: <i>many of whom, some of which, none of whom</i>."
  ],
  examples: ["The scientist <b>whose</b> research on malaria saved lives won the prize.", "Patients <b>suffering</b> from asthma should avoid dust."]
},
{ id: "noun", title: "İsim cümlecikleri (Noun clauses)", icon: "📦",
  intro: "Cümleciğin kendisi özne/nesne görevindedir. Soru sözcüğünden sonra düz cümle sırası kullanılır.",
  points: [
    "<b>that</b> (bilgi), <b>whether / if</b> (evet-hayır), <b>wh-</b> (what, when, where, why, how, which, who).",
    "<i>Nobody knows <b>when</b> the virus appeared.</i> (devrik değil!)",
    "<b>whether</b> edattan sonra ve ‘or not’ ile kullanılır; <b>if</b> sadece nesne cümleciğinde.",
    "<b>What</b> = ‘-diği şey’ (<i>What matters is early diagnosis.</i>); <b>whatever / whoever / whichever</b> = her ne / her kim.",
    "Özne konumunda ‘that’ cümleciği: <i>That smoking is harmful is well known.</i>"
  ],
  examples: ["It is not clear <b>whether</b> the drug is safe.", "<b>What</b> concerns doctors is the rise in resistance."]
},
{ id: "verb", title: "Ortaçlar, V-ing ve to-V", icon: "✂",
  intro: "Hangi fiilin hangi kalıpla kullanıldığını bilmek puan getirir.",
  points: [
    "<b>V-ing alanlar:</b> suggest, avoid, enjoy, consider, deny, admit, postpone, risk, involve, recommend (+V-ing).",
    "<b>to V alanlar:</b> decide, hope, plan, refuse, manage, afford, fail, tend, appear, seem, agree.",
    "<b>Edat + V-ing:</b> <i>Despite/Instead of/By/Without + V-ing</i>.",
    "<b>Ortaç cümleleri:</b> özneyle etken ilişkisi → V-ing (<i>Suffering from…, he was admitted</i>); edilgen → V3 (<i>Given in time, the drug works</i>); önce olmuş → <i>Having + V3</i>.",
    "<b>stop/remember/try:</b> V-ing (olmuş/yapma denemesi) ↔ to V (amaç/yapılacak iş)."
  ],
  examples: ["The doctor suggested <b>eating</b> more vegetables.", "<b>Having completed</b> the course, she stopped taking the drug."]
},
{ id: "modal", title: "Modallar (Modals)", icon: "🎚",
  intro: "Geçmişe dönük modallar: <b>modal + have + V3</b>.",
  points: [
    "<b>must have V3</b>: -miş olmalı (güçlü çıkarım). <b>can't have V3</b>: -miş olamaz.",
    "<b>may / might / could have V3</b>: -miş olabilir (olasılık).",
    "<b>should / ought to have V3</b>: -meliydi (yapmadı, pişmanlık/eleştiri).",
    "<b>needn't have V3</b>: -mesine gerek yoktu (ama yaptı). <b>didn't need to</b>: gerek yoktu (yapıp yapmadığı belirsiz).",
    "<b>be able to / manage to</b>: başarabildi; <b>could</b> genel yetenek.",
    "<b>would rather + V1</b>: tercih; <b>had better + V1</b>: -sen iyi olur."
  ],
  examples: ["He <b>must have taken</b> the wrong pills.", "You <b>needn't have worried</b> — the results were normal."]
},
{ id: "link", title: "Bağlaçlar (Linkers)", icon: "🧩",
  intro: "YÖKDİL'in en kritik konusu. Önce cümlenin anlam ilişkisini belirle (karşıtlık/neden/sonuç/ekleme), sonra bağlacın yapısına bak.",
  points: [
    "<b>Karşıtlık (cümle):</b> although, though, even though, while, whereas + özne + fiil. <b>(isim/V-ing):</b> despite, in spite of.",
    "<b>Karşıtlık (zarf):</b> however, nevertheless, nonetheless, on the other hand, still, yet.",
    "<b>Neden:</b> because, since, as + cümle; because of, due to, owing to, thanks to + isim.",
    "<b>Sonuç:</b> therefore, consequently, as a result, thus, hence, so; <b>so … that / such … that</b>.",
    "<b>Ekleme:</b> moreover, furthermore, in addition, besides, also, as well as, not only … but also.",
    "<b>Amaç:</b> in order to, so as to, so that, in case, lest. <b>Koşul:</b> unless, provided that, as long as, otherwise.",
    "<b>Ayrıca:</b> neither … nor, either … or, both … and, whether … or."
  ],
  examples: ["<b>Since</b> the treatment is costly, many patients cannot afford it.", "The drug worked; <b>however</b>, it had side effects."]
},
{ id: "comp", title: "Karşılaştırma (Comparison)", icon: "⚖",
  intro: "Karşılaştırma yapıları sınavda hem dil bilgisi hem çeviri sorularında çıkar.",
  points: [
    "<b>The + karşılaştırma, the + karşılaştırma</b>: <i>The more you exercise, the lower your risk.</i>",
    "<b>as … as</b> eşitlik; <b>not as/so … as</b> = daha az; <b>twice as … as</b>, <b>three times as … as</b>.",
    "<b>far / much / a great deal + karşılaştırma</b> = çok daha; <b>slightly / a little</b> = biraz.",
    "<b>no sooner … than</b>, <b>hardly … when</b>, <b>the same … as</b>, <b>different from</b>.",
    "<b>Superlative:</b> the most/-est + (that) … ever + present perfect: <i>the best treatment ever developed</i>.",
    "<b>Çift karşılaştırma:</b> <i>increasingly, more and more, less and less</i>."
  ],
  examples: ["Exercise is <b>far more</b> effective than diet alone.", "Healthcare costs are <b>twice as high as</b> they were in 2000."]
},
{ id: "inv", title: "Devrik cümle (Inversion)", icon: "🔄",
  intro: "Olumsuz/kısıtlayıcı bir ifade cümlenin başına gelirse yardımcı fiil özneden önce gelir.",
  points: [
    "<b>Not only … but also</b>: <i>Not only does it prevent …, but it also …</i>",
    "<b>Never, Seldom, Rarely, Little, Nowhere, Hardly ever</b> + yardımcı + özne + fiil.",
    "<b>Hardly / Scarcely … when</b>, <b>No sooner … than</b> + <i>had</i> + özne + V3.",
    "<b>Only when / Only after / Only by / Not until</b> + yardımcı + özne: <i>Only after the test did they know.</i>",
    "<b>Koşul:</b> Had + özne + V3 … / Were + özne + to … / Should + özne + V1 …",
    "<b>So / Such</b> başta: <i>So rapidly did it spread that …</i>",
    "Yardımcı fiil yoksa do/does/did eklenir (present simple/past simple)."
  ],
  examples: ["<b>Hardly had</b> the surgery finished <b>when</b> the patient woke up.", "<b>Only after</b> the test <b>did</b> doctors know the cause."]
},
{ id: "rep", title: "Dolaylı anlatım ve dilek kipleri", icon: "💬",
  intro: "Aktarma, wish ve gereklilik bildiren cümlelerde fiil kalıpları sabittir.",
  points: [
    "<b>Reported speech:</b> zaman bir geri kayar (<i>is → was, will → would, has done → had done</i>); soru cümlesi düz sıraya döner: <i>asked whether he had …</i>",
    "<b>wish + past</b> (şimdi): <i>I wish I knew.</i> <b>wish + had V3</b> (geçmiş pişmanlık). <b>wish + would</b> (şikâyet).",
    "<b>It is essential / important / vital / necessary that + özne + V1</b> (subjunctive): <i>…that every patient <b>be</b> informed.</i>",
    "<b>suggest / recommend / insist / demand / propose that + özne + (should) V1</b>.",
    "<b>It's (high) time + past</b>: <i>It's time we took action.</i> <b>would rather + özne + past</b>.",
    "<b>as if / as though + past</b> (gerçek dışı)."
  ],
  examples: ["The nurse asked <b>whether</b> he <b>had</b> any allergies.", "It is vital that the dose <b>be</b> checked."]
},
{ id: "prep", title: "Edatlar, miktar sözcükleri, kalıplar", icon: "📌",
  intro: "Fiil/sıfat + edat birlikteliklerini ve miktar sözcüklerini ezberlemek çok hızlı puan getirir.",
  points: [
    "<b>Sıfat + edat:</b> unaware <i>of</i>, susceptible <i>to</i>, resistant <i>to</i>, responsible <i>for</i>, prone <i>to</i>, capable <i>of</i>, dependent <i>on</i>, vulnerable <i>to</i>.",
    "<b>Fiil + edat:</b> result <i>in</i> (neden olmak) / result <i>from</i> (-den kaynaklanmak), contribute <i>to</i>, depend <i>on</i>, suffer <i>from</i>, cope <i>with</i>, comply <i>with</i>, refer <i>to</i>.",
    "<b>Sayılabilir:</b> few, many, a number of, fewer, several. <b>Sayılamaz:</b> little, much, an amount of, less.",
    "<b>Her ikisi:</b> a lot of, plenty of, some, any, no, most, all, other.",
    "<b>each / every + tekil</b>; <b>both / several / a few + çoğul</b>; <b>neither / either + tekil</b>.",
    "<b>Edatlı kalıplar:</b> in terms of, with regard to, in the case of, on account of, in contrast to, as opposed to, apart from."
  ],
  examples: ["Many people are <b>unaware of</b> the dangers.", "<b>Very few</b> patients reported side effects."]
}
];
