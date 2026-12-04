/* إعلان فرسان الأسبوع على شاشة التلفاز.
   محرّك العرض والحركة والصوت منقول من النموذج المغلق (notes/design-v1/knights-reveal-mockup-2026-12-03/reveal.html، الجولة 11،
   بصمته 4faebdd9d418f77d) بأقل تغيير: حُذف شريط المشرف التجريبي ومعاملات الرابط وقراءة reveal-data.js وreveal-sponsors.js؛
   البيانات من رسالة «ابدأ إعلان الفرسان» (صفحة المشرف)، والانتقال بين المشاهد تقرّره آلة الحالات في tv.js.
   TvRevealPlan: المدد والخطة والعبارات بلا DOM (تقرؤها tv.js، وتُختبر في node). */
'use strict';

const TvRevealPlan = (function () {
    const OPENING_BUILD = 4000;   // الافتتاح يكتمل بناؤه في 4 ث (phases.hold في النموذج)
    const OPENING_HOLD = 30000;   // ثم يقف 30 ث ويبدأ أول حلقة وحده
    const HERO_HOLD = 2000;       // م4: الضربة 2 (الاسم الكبير) تطول 2000 مللي ليسع نداء المعلم
    function fnv(s) { let h = 2166136261; for (const c of s) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; }
    /* ف2 + ل3: الضوء يقفز ولا يستقر على الفائز؛ آخر وقفة من بصمة الحلقة (ثابتة لا عشوائية). */
    function lightPlan(n, stop) {
      const pos = j => { if (n === 2) return j % 2; const c = [0, 1, 2, 1]; return n === 3 ? c[j % 4] : (() => { const per = 2 * (n - 1), m = j % per; return m < n ? m : per - m; })(); };
      const tries = n === 2 ? [7, 8, 6, 9] : [11, 12, 10, 13, 9, 14];
      let M = tries[0];
      for (const m of tries) if (pos(m) === stop) { M = m; break; }
      const LONG = n === 2 ? [700, 950, 1250] : [820, 1150, 1550];
      const steps = [], q = M - 3;
      for (let j = 0; j < M; j++) {
        const d = j < q ? Math.round(340 + 300 * Math.pow(j / Math.max(1, q - 1), 1.7)) : LONG[j - q];
        steps.push({ from: pos(j), to: pos(j + 1), d });
      }
      return { start: pos(0), steps };
    }
    
    // مدد الحلقة كما في buildHalaqa بالنموذج (من السؤال، بالمللي).
    function halaqaTimeline(n, halaqaId, weekStart) {
        const T = {};
        T.question = 0; T.cards = 2000;
        const cardsStart = T.cards + 300, cardGap = 600, cardsEnd = cardsStart + cardGap * (n - 1) + 500;
        T.light = cardsEnd + 400;
        // آخر وقفة من بصمة (معرّف الحلقة + الأسبوع): ثابتة لا عشوائية، وتتغير من أسبوع لآخر، ولا ترتبط بالفائز.
        const stop = n > 1 ? fnv(halaqaId + ':stop:' + weekStart) % n : 0;
        const plan = n > 1 ? lightPlan(n, stop) : null;
        const firstLit = T.light + 400;
        let landAt = T.light + 1500;
        if (plan) landAt = firstLit + plan.steps.reduce((a, s) => a + s.d, 0);
        T.widen = plan ? landAt + (n === 2 ? 600 : 900) : T.light + 2400;
        T.fade = plan ? T.widen + 700 : T.widen;
        T.countdown = T.fade + 300; T.reveal = T.countdown + 3300; T.stand = T.reveal + 4800 + HERO_HOLD;
        return { T, stop, plan, cardsStart, cardGap, firstLit, heroHold: HERO_HOLD };
    }
    const fmtPts = t => (t % 10 === 0 ? String(t / 10) : (t / 10).toFixed(1));
    function daysPhrase(n) {
        if (n === 1) return 'فارس اليوم مرة واحدة هذا الأسبوع';
        if (n === 2) return 'فارس اليوم مرتين هذا الأسبوع';
        if (n <= 10) return 'فارس اليوم ' + n + ' مرات هذا الأسبوع';
        return 'فارس اليوم ' + n + ' مرة هذا الأسبوع';
    }
    // مشاهد الإعلان بالترتيب: الافتتاح، ثم حلقة بعد حلقة، ثم الختام («ترقبوا» شريحة في الدوران، لا مشهد هنا).
    const sceneNames = p => ['opening'].concat((p.halaqas || []).map((_, i) => 'h' + i), ['finale']);
    // متى يُقبل «التالي» (مللي من بداية المشهد): الحلقة عند الوقوف وحده؛ الضغط قبله أثناء الحركة يُتجاهل. الافتتاح والختام في أي لحظة.
    function holdFrom(p, name) {
        if (!/^h\d+$/.test(name)) return 0;
        const h = p.halaqas[Number(name.slice(1))];
        return halaqaTimeline(h.candidates.length, h.halaqaId, p.weekStart).T.stand;
    }
    // م1: المؤقت يضمن والزر يسرّع. الافتتاح ينتقل بعد اكتمال بنائه + 30 ث، والحلقة بعد الوقوف + مدة الوقوف.
    // «مطفأ» (0) = ينتظر «التالي» في الافتتاح والحلقات كما في النموذج؛ الختام لا ينتقل وحده أبداً.
    function autoAfter(p, name) {
        const hold = Number(p.holdSeconds) || 0;
        if (!hold) return null;
        if (name === 'opening') return OPENING_BUILD + OPENING_HOLD;
        if (/^h\d+$/.test(name)) return holdFrom(p, name) + hold * 1000;
        return null;
    }
    return { fnv, lightPlan, halaqaTimeline, fmtPts, daysPhrase, sceneNames, holdFrom, autoAfter, OPENING_BUILD, OPENING_HOLD };
})();

if (typeof module !== 'undefined') module.exports = TvRevealPlan;

if (typeof document !== 'undefined' && typeof window !== 'undefined') window.TvReveal = (function () {
let D = null;   // بيانات المشهد: حمولة الإعلان من صفحة المشرف، أو {stageName, weekLabel} لـ«ترقبوا»
const EASE_OUT = 'cubic-bezier(.22,1,.36,1)', EASE_IN = 'cubic-bezier(.4,0,1,1)', EASE_INOUT = 'cubic-bezier(.65,0,.35,1)', EASE_SOFT = 'cubic-bezier(.33,0,.2,1)';
const S = {
  // الفترة والصوت من رسالة البدء؛ موضع لوحة الجائزة هو المختار في النموذج (row) وحده.
  period: 'asr', sound: false, scene: null, frozen: false, plaque: 'row'
};
const stage = document.getElementById('revealStage');

/* ---------- أدوات ---------- */
function el(tag, cls, parent, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  if (parent) parent.appendChild(n);
  return n;
}
function box(n, x, y, w, h) { if (!n.style.position) n.style.position = 'absolute'; n.style.left = x + 'px'; n.style.top = y + 'px'; if (w != null) n.style.width = w + 'px'; if (h != null) n.style.height = h + 'px'; return n; }
// م2: النجمة الثمانية الرسمية (منسوخة كما هي من shapes، لا يُعاد رسمها ولا يُغيَّر لونها)
function star8(parent, color, size) {
  const n = el('img', 'star8', parent); n.src = 'assets/shapes/star8-' + color + '.svg'; n.alt = '';
  n.style.width = n.style.height = size + 'px';
  return n;
}
const fmtPts = TvRevealPlan.fmtPts, daysPhrase = TvRevealPlan.daysPhrase;
// كلمات الاسم: «عبد X» تبقى وحدة واحدة لا تنكسر.
function units(text) {
  const parts = text.trim().split(/\s+/), out = [];
  for (let i = 0; i < parts.length; i++) {
    if (parts[i] === 'عبد' && i + 1 < parts.length) { out.push(parts[i] + ' ' + parts[i + 1]); i++; } else out.push(parts[i]);
  }
  return out;
}
function setWords(node, text) {
  node.textContent = '';
  const ws = units(text), spans = [];
  ws.forEach((w, i) => { if (i) node.appendChild(document.createTextNode(' ')); spans.push(el('span', 'w', node, w)); });
  return spans;
}
const mLine = document.getElementById('revealMeasure'), mBlock = document.getElementById('revealMeasureBlock');
function lineWidth(text, size, weight) { mLine.style.fontSize = size + 'px'; mLine.style.fontWeight = weight || 700; mLine.textContent = text; return mLine.offsetWidth; }
/* تصغير آلي: سطر واحد من max إلى min1، ثم أسطر متعددة من max2 إلى min. لا قطع ولا خروج. */
function fit(text, o) {
  const weight = o.weight || 700, lh = o.lh || 1.3;
  for (let s = o.max; s >= o.min1; s -= 2) if (lineWidth(text, s, weight) <= o.width) return { size: s, lines: 1 };
  const ws = units(text);
  for (let L = 2; L <= (o.lines || 2); L++) {
    for (let s = o.max2; s >= o.min; s -= 2) {
      if (ws.some(w => lineWidth(w, s, weight) > o.width)) continue;
      mBlock.style.width = o.width + 'px'; mBlock.style.fontSize = s + 'px'; mBlock.style.fontWeight = weight; mBlock.style.lineHeight = lh;
      mBlock.textContent = ''; ws.forEach((w, i) => { if (i) mBlock.appendChild(document.createTextNode(' ')); el('span', 'w', mBlock, w); });
      const lines = Math.round(mBlock.offsetHeight / (s * lh));
      let hh = lines * s * lh;
      if (o.realH) { const rg = document.createRange(); rg.selectNodeContents(mBlock); hh = Math.max(hh, rg.getBoundingClientRect().height / (stage.getBoundingClientRect().width / 1920)); }   // ج1: ارتفاع الحروف الفعلي
      if (lines <= L && (!o.maxH || hh <= o.maxH + 1)) return { size: s, lines };
    }
  }
  return { size: o.min, lines: o.lines || 2, overflow: true };
}
function fitted(node, text, o) {
  const f = fit(text, o);
  node.style.fontSize = f.size + 'px';
  if (o.lh) node.style.lineHeight = o.lh;
  if (f.lines > 1) { node.style.width = o.width + 'px'; node.style.whiteSpace = 'normal'; }
  node.dataset.fit = f.size + 'px×' + f.lines + (f.overflow ? ' OVERFLOW' : '');
  return { spans: setWords(node, text), fit: f };
}

/* ---------- محرّك الزمن: كل مشهد خط زمني واحد قابل للتجميد عند أي لحظة ---------- */
function newScene(kind, extra) {
  const root = el('div', 'scene', stage);
  root.dataset.kind = kind;
  const clock = root.animate([{ opacity: 1 }, { opacity: 1 }], { duration: 1e9 });
  return Object.assign({ kind, root, clock, anims: [clock], tickers: [], sounds: [], phases: {}, holdFrom: 0 }, extra || {});
}
// مسار واحد لكل عنصر: مفاتيح {t, o, x, y, s, e} على زمن المشهد كله.
function track(sc, node, keys) {
  keys = keys.slice().sort((a, b) => a.t - b.t);
  if (keys[0].t > 0) keys.unshift(Object.assign({}, keys[0], { t: 0 }));
  const T = Math.max(1, keys[keys.length - 1].t);
  const frames = keys.map(k => ({ offset: k.t / T, opacity: k.o == null ? 1 : k.o,
    transform: 'translate(' + (k.x || 0) + 'px,' + (k.y || 0) + 'px) scale(' + (k.sx != null ? k.sx : k.s == null ? 1 : k.s) + ',' + (k.sy != null ? k.sy : k.s == null ? 1 : k.s) + ')', easing: k.e || 'linear' }));
  for (let i = 1; i < frames.length; i++) if (frames[i].offset < frames[i - 1].offset) frames[i].offset = frames[i - 1].offset;
  sc.anims.push(node.animate(frames, { duration: T, fill: 'both' }));
}
function loop(sc, node, frames, o) { sc.anims.push(node.animate(frames, Object.assign({ iterations: Infinity, fill: 'both' }, o))); }
// ظهور كلمة: 120ms من 92% إلى 100%
function wordsIn(sc, spans, t0, gap) { spans.forEach((s, i) => track(sc, s, [{ t: t0 + i * (gap || 110), o: 0, s: .92 }, { t: t0 + i * (gap || 110) + 120, o: 1, s: 1, }])); }

/* ---------- أدوات ---------- */
function rng(seed) { let r = seed >>> 0; return () => ((r = (Math.imul(r ^ (r >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296); }
// موضع عنصر في إحداثيات اللوحة (قبل أي حركة)
function rel(node) {
  const s = stage.getBoundingClientRect(), r = node.getBoundingClientRect(), k = s.width / 1920;
  return { x: (r.left - s.left) / k, y: (r.top - s.top) / k, w: r.width / k, h: r.height / k, cx: (r.left - s.left + r.width / 2) / k, cy: (r.top - s.top + r.height / 2) / k };
}
// مناطق هادئة ثابتة: حرم الشعار (+24) وسطر التاريخ
const LOGO_ZONE = { x: 1686, y: 30, w: 162, h: 254 }, DATE_ZONE = { x: 72, y: 44, w: 450, h: 76 };
// معامل الظهور قرب منطقة محرّمة: 0 داخلها، ويتدرج إلى 1 على بعد 40px
function zoneFactor(x, y, zones, t) {
  let f = 1;
  for (const z of zones) {
    if (z.from != null && (t < z.from || t > z.to)) continue;
    const dx = Math.max(z.x - x, 0, x - (z.x + z.w)), dy = Math.max(z.y - y, 0, y - (z.y + z.h));
    f = Math.min(f, Math.min(1, Math.hypot(dx, dy) / 40));
  }
  return f;
}

/* ---------- الصوت (م3): لا موسيقى ولا نغمة ولا Oscillator؛ ضجيج مفلتر فقط (whoosh، نقرة، ضربة ناعمة)، مطفأ افتراضاً.
   كل مؤثر مجدول مسبقاً على ساعة AudioContext عند لحظة الأثر المرئي في خط زمن المشهد، ويُلغى عند الإعادة أو القفز أو تغيّر المشهد. ---------- */
const BEZ = { [EASE_OUT]: [.22, 1, .36, 1], [EASE_IN]: [.4, 0, 1, 1], [EASE_INOUT]: [.65, 0, .35, 1], [EASE_SOFT]: [.33, 0, .2, 1], linear: [0, 0, 1, 1] };
// نسبة الزمن التي يبلغ فيها منحنى cubic-bezier نسبةً من التقدّم (حلّ عددي)
function bezierTimeAt(e, frac) {
  const [x1, y1, x2, y2] = BEZ[e || 'linear'], c = (a, b, t) => 3 * a * t * (1 - t) * (1 - t) + 3 * b * t * t * (1 - t) + t * t * t;
  let lo = 0, hi = 1; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (c(y1, y2, m) < frac) lo = m; else hi = m; }
  return c(x1, x2, (lo + hi) / 2);
}
// لحظة الأثر المرئي لمقطع حركة: بلوغ 98% من التغيّر (استقرار)، أو نهاية النزول (ملامسة)
const reach = (from, to, e) => from + (to - from) * bezierTimeAt(e, .98);
let AC = null, NOISE = null;
const SND = { bus: null, nodes: [], log: [], token: 0 };
function audio() { if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); return AC; }
function noiseBuf(ac) {
  if (NOISE && NOISE.sampleRate === ac.sampleRate) return NOISE;
  const n = ac.sampleRate * 2, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0), r = rng(77);
  for (let i = 0; i < n; i++) d[i] = r() * 2 - 1;
  return (NOISE = b);
}
// ضجيج مفلتر بغلاف: يبدأ عند a، ويبلغ ذروته عند when تماماً، ثم يذوب في decay
function burst(ac, out, o) {
  const src = ac.createBufferSource(); src.buffer = noiseBuf(ac); src.loop = true;
  let node = src;
  for (const f of o.filters) {
    const bq = ac.createBiquadFilter(); bq.type = f.type; bq.Q.value = f.q || .7;
    bq.frequency.setValueAtTime(f.f, Math.max(0, o.a)); if (f.to) bq.frequency.exponentialRampToValueAtTime(f.to, o.when);
    node.connect(bq); node = bq;
  }
  const g = ac.createGain(); node.connect(g); g.connect(out);
  g.gain.setValueAtTime(.0001, Math.max(0, o.a));
  if (o.rise === 'exp') g.gain.exponentialRampToValueAtTime(o.peak, o.when); else g.gain.linearRampToValueAtTime(o.peak, o.when);
  g.gain.exponentialRampToValueAtTime(.0001, o.when + o.decay);
  src.start(Math.max(0, o.a), .25); src.stop(o.when + o.decay + .05);   // مقطع ضجيج ثابت: المؤثر نفسه كل مرة، وذروته في الموضع نفسه
  SND.nodes.push(src);
}
const SFX = {
  // نقرة: ضجيج عالٍ قصير جداً
  click(ac, out, w, k) { burst(ac, out, { a: w - .002, when: w, peak: .22 * (k || 1), decay: .04, filters: [{ type: 'highpass', f: 1800 }, { type: 'bandpass', f: 4200, q: 1.1 }] }); },
  // هبوط البطاقة: whoosh خفيف ينتهي بنقرة لحظة الملامسة (مؤثر واحد)
  land(ac, out, w) { burst(ac, out, { a: w - .3, when: w, rise: 'exp', peak: .05, decay: .03, filters: [{ type: 'bandpass', f: 500, to: 1800, q: .9 }] }); SFX.click(ac, out, w, .8); },
  // نبضة العدّ: طرقة منخفضة قصيرة (ضجيج تحت 170 هرتز)
  beat(ac, out, w) { burst(ac, out, { a: w - .003, when: w, peak: 1.6, decay: .26, filters: [{ type: 'lowpass', f: 170, q: .8 }, { type: 'highpass', f: 35 }] }); },
  // البطل: whoosh صاعد مع انتفاخ الضوء، ينتهي بضربة ناعمة لحظة هبوط الاسم (مؤثر واحد)
  hero(ac, out, w, lead) {
    burst(ac, out, { a: w - (lead || 1), when: w, rise: 'exp', peak: .09, decay: .06, filters: [{ type: 'bandpass', f: 300, to: 2600, q: 1 }] });
    burst(ac, out, { a: w - .004, when: w, peak: 1.9, decay: .5, filters: [{ type: 'lowpass', f: 240, q: .7 }] });
    burst(ac, out, { a: w - .004, when: w, peak: .05, decay: .35, filters: [{ type: 'bandpass', f: 1400, q: .8 }] });
  },
  // الختام: نفَس هادئ يبلغ ذروته عند استقرار كل بطاقة
  soft(ac, out, w) { burst(ac, out, { a: w - .22, when: w, peak: .035, decay: .3, filters: [{ type: 'bandpass', f: 900, q: .8 }] }); }
};
// موضع الذروة المسموعة بعد زمن الجدولة (مللي، غلاف RMS كل 2ms، يعيد قياسه shoot-r6.cjs)
const ACCENT_MS = { click: 1, land: 1, beat: 17, hero: 13, soft: 3 };
function cancelSounds() {
  SND.token++;
  for (const n of SND.nodes) { try { n.stop(0); } catch (e) { /* لم يبدأ بعد */ } try { n.disconnect(); } catch (e) { /* */ } }
  SND.nodes = [];
  if (SND.bus) { try { SND.bus.disconnect(); } catch (e) { /* */ } SND.bus = null; }
}
// ربط الساعتين: زوج (زمن الصوت المسموع، زمن الأداء) من getOutputTimestamp؛ وإلا currentTime ناقص زمن الخرج
function clockPair(ac) {
  const o = ac.getOutputTimestamp ? ac.getOutputTimestamp() : null;
  if (o && o.performanceTime > 0 && o.contextTime > 0) return { ctx: o.contextTime, perf: o.performanceTime, src: 'output' };
  return { ctx: ac.currentTime - (ac.outputLatency || ac.baseLatency || 0), perf: performance.now(), src: 'current' };
}
// زمن المشهد (مللي) المقابل للحظة يُسمع فيها زمن الصوت when
const sceneTimeOf = (when, pair, startTime) => pair.perf + (when - pair.ctx) * 1000 - startTime;
function scheduleScene(sc) {
  cancelSounds();
  if (!S.sound || S.frozen || !sc || !sc.sounds || !sc.sounds.length) return;
  const token = SND.token, ac = audio();
  Promise.all([sc.clock.ready, ac.resume()]).then(() => {
    if (token !== SND.token || S.scene !== sc || !S.sound || S.frozen) return;
    const st = sc.clock.startTime; if (st == null) return;
    const pair = clockPair(ac), tNow = performance.now() - st;
    const bus = SND.bus = ac.createGain(); bus.gain.value = .8; bus.connect(ac.destination);
    for (const ev of sc.sounds) {
      if (ev.t < tNow + 30) continue;                       // ما فات لا يُشغَّل متأخراً
      // تعويض موضع الذروة المسموعة داخل المؤثر (مقيس بتصيير دون اتصال) فتقع الذروة نفسها على لحظة الأثر
      const when = pair.ctx + (st + ev.t - pair.perf - ACCENT_MS[ev.kind]) / 1000;
      SFX[ev.kind](ac, bus, when, ev.lead);
      SND.log.push({ scene: sc.name, period: S.period, kind: ev.kind, label: ev.label, t: ev.t, when, startTime: st, pair, idx: sc.sounds.indexOf(ev) });
    }
  });
}
// مؤثر مربوط بحركة عنصر: t لحظة الأثر المرئي، و probe ما يقيسه الفحص الآلي من العنصر المرسوم نفسه
// (mode 'reach': أول لحظة يبلغ فيها 98% من تغيّر المقطع [from,to]؛ mode 'max': لحظة أدنى نقطة في الهبوط داخل [from,to])
function sound(sc, kind, label, t, probe, lead) { sc.sounds.push({ t, kind, label, lead, probe }); }

/* ---------- القصاصات: حتمية، ثلاثة أحجام، ذهبية وخضراء فقط (بلا أبيض)، تحت كل نص ---------- */
function confetti(sc, t0, dur, seed, count, o) {
  o = o || {};
  const cv = el('canvas', 'rv-confetti', sc.root); cv.width = 1920; cv.height = 1080;
  const ctx = cv.getContext('2d'), rnd = rng(seed);
  const COLORS = ['#259046', '#c9b14b', '#d6c36c'];                  // green-600، gold-500، gold-300
  const SIZES = [[6, 10], [10, 16], [15, 24]];                       // صغير، متوسط، كبير
  const sideFrac = o.sideFrac == null ? .6 : o.sideFrac, power = o.power || 1;
  const zones = [LOGO_ZONE, DATE_ZONE].concat(o.zones || []);
  const ps = [];
  for (let i = 0; i < count; i++) {
    const sz = SIZES[i % 3 === 2 && rnd() < .7 ? 2 : rnd() < .5 ? 0 : 1], w = sz[0] + rnd() * (sz[1] - sz[0]) * .5, h = sz[0] * 1.6 + rnd() * sz[1];
    const side = i % 2 ? 1 : -1, fromSide = i < count * sideFrac;
    ps.push(fromSide ? {
      x: side < 0 ? 60 + rnd() * 160 : 1860 - rnd() * 160, y: 1110,
      vx: -side * (300 + rnd() * 700) * power, vy: -(1250 + rnd() * 700) * power, delay: rnd() * 450,
      w, h, rot: rnd() * 6.28, vr: (rnd() - .5) * 9, sway: 14 + rnd() * 30, f: .6 + rnd() * 1.2,
      c: COLORS[(rnd() * COLORS.length) | 0], diamond: rnd() < .3
    } : {
      x: 40 + rnd() * 1840, y: -30 - rnd() * 500, vx: (rnd() - .5) * 60, vy: 60 + rnd() * 120, delay: (o.topDelay == null ? 150 : o.topDelay) + rnd() * (o.topSpread || 1200),
      w, h, rot: rnd() * 6.28, vr: (rnd() - .5) * 6, sway: 20 + rnd() * 44, f: .4 + rnd() * .9,
      c: COLORS[(rnd() * COLORS.length) | 0], diamond: rnd() < .3
    });
  }
  let blank = true;
  sc.tickers.push(t => {
    const lt = t - t0;
    if (lt < 0 || lt > dur) { if (!blank) { ctx.clearRect(0, 0, 1920, 1080); blank = true; } return; }
    ctx.clearRect(0, 0, 1920, 1080); blank = false;
    const fade = Math.min(1, (dur - lt) / 1000);
    for (const p of ps) {
      const tt = (lt - p.delay) / 1000; if (tt <= 0) continue;
      const drag = 1.5, g = o.gravity || 640;
      const k = (1 - Math.exp(-drag * tt)) / drag;
      const x = p.x + p.vx * k + Math.sin(tt * p.f * 6.28) * p.sway;
      const y = p.y + p.vy * k + (g / drag) * (tt - k);
      if (y > 1140 || x < -60 || x > 1980) continue;
      const zf = zoneFactor(x, y, zones, t); if (zf <= 0.01) continue;
      ctx.save(); ctx.globalAlpha = .95 * fade * zf; ctx.translate(x, y); ctx.rotate(p.rot + p.vr * tt);
      ctx.fillStyle = p.c;
      const flip = Math.abs(Math.cos(tt * p.f * 4));
      if (p.diamond) { ctx.beginPath(); ctx.moveTo(0, -p.w * .8); ctx.lineTo(p.w * .8 * flip + 1, 0); ctx.lineTo(0, p.w * .8); ctx.lineTo(-p.w * .8 * flip - 1, 0); ctx.closePath(); ctx.fill(); }
      else ctx.fillRect(-p.w / 2, -p.h * flip / 2, p.w, Math.max(2, p.h * flip));
      ctx.restore();
    }
  });
  return cv;
}

/* ---------- العمق: باترن المعينات، ذرّات ذهبية، بقعة ضوء علوية، مخروط ضوء ---------- */
function patch(sc, x, y, w, h, mask, drift) {
  const p = box(el('div', 'pattern', sc.root), x, y, w, h);
  p.style.webkitMaskImage = p.style.maskImage = mask;
  const inner = el('div', 'pattern-in', p);
  if (drift) loop(sc, inner, [{ transform: 'translate(0,0)' }, { transform: 'translate(240px,-240px)' }], { duration: 70000, easing: 'linear' });
  return p;
}
function sidePatches(sc, top, drift, inset) {
  const W = inset || 230, fadeY = 'linear-gradient(180deg, transparent 0, #000 22%, #000 100%)';
  const l = patch(sc, 0, top, W, 1080 - top, 'linear-gradient(90deg, #000 0, #000 35%, transparent 100%), ' + fadeY, drift);
  const r = patch(sc, 1920 - W, top, W, 1080 - top, 'linear-gradient(270deg, #000 0, #000 35%, transparent 100%), ' + fadeY, drift);
  for (const p of [l, r]) { p.style.maskComposite = 'intersect'; p.style.webkitMaskComposite = 'source-in'; }
  return [l, r];
}
// ذرّات ذهبية بطيئة (دورة تلألؤ 3–7 ث، لا وميض)، ولا تدخل حرم الشعار
function motes(sc, seed, n, fadeAt, fadeDur) {
  const cv = el('canvas', 'motes', sc.root); cv.width = 1920; cv.height = 1080;
  const ctx = cv.getContext('2d'), rnd = rng(seed);
  const ps = Array.from({ length: n }, () => ({ x: rnd() * 1920, y: rnd() * 1180, v: 9 + rnd() * 16, sway: 10 + rnd() * 26, f: .04 + rnd() * .1,
    r: 1.6 + rnd() * 2.6, a: .3 + rnd() * .45, tw: 3 + rnd() * 4, ph: rnd() * 6.28 }));
  let blank = true;
  sc.tickers.push(t => {
    let k = Math.min(1, t / 1500);
    if (fadeAt != null) { if (t >= fadeAt + fadeDur) { if (!blank) { ctx.clearRect(0, 0, 1920, 1080); blank = true; } return; } if (t > fadeAt) k *= 1 - (t - fadeAt) / fadeDur; }
    ctx.clearRect(0, 0, 1920, 1080); blank = false;
    const s = t / 1000;
    for (const p of ps) {
      const y = ((p.y - p.v * s) % 1180 + 1180) % 1180 - 50, x = p.x + Math.sin(s * p.f * 6.28 + p.ph) * p.sway;
      const a = p.a * (.55 + .45 * Math.sin(s * 6.28 / p.tw + p.ph)) * k * zoneFactor(x, y, [LOGO_ZONE], t);
      if (a <= .005) continue;
      ctx.fillStyle = 'rgba(214,195,108,' + (a * .22).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, p.r * 3.2, 0, 6.29); ctx.fill();
      ctx.fillStyle = 'rgba(214,195,108,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.29); ctx.fill();
    }
  });
  return cv;
}
function beam(sc, cx, w, h) { return box(el('div', 'beam', sc.root), cx - w / 2, 0, w, h || 1000); }
// ب3: مخروط ضوء من أعلى منتصف الكادر (960±80) يميل إلى البطاقة؛ واحد لكل موضع، يتبادل مع القفزة.
function cone(sc, left, right, bottom) {
  const w = box(el('div', 'cone-wrap', sc.root), 0, 0, 1920, bottom);
  const c = el('div', 'cone', w);
  c.style.clipPath = 'polygon(880px 0, 1040px 0, ' + right + 'px 100%, ' + left + 'px 100%)';
  return w;
}
// أشعة خلف الاسم: 12 شعاعاً، تدور 4 درجات في الثانية
function calmMask(x0, y0, size) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size;
  const c = cv.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, size, size);
  c.globalCompositeOperation = 'destination-out'; c.filter = 'blur(14px)'; c.fillStyle = '#000';
  const L = LOGO_ZONE, Dz = { x: 96 - 16, y: 58 - 16, w: 400 + 32, h: 47 + 32 };
  c.fillRect(L.x - x0, L.y - y0, L.w, L.h); c.fillRect(Dz.x - x0, Dz.y - y0, Dz.w, Dz.h);
  return 'url(' + cv.toDataURL() + ')';
}
function rays(sc, cx, cy, size, from, to, strength, hole) {
  const w = box(el('div', 'rays', sc.root), cx - size / 2, cy - size / 2, size, size);
  const calm = calmMask(cx - size / 2, cy - size / 2, size);
  if (hole) { // فجوة بيضوية حول النص (hole: {rx, ry, dy})
    const m = 'radial-gradient(ellipse ' + hole.rx + 'px ' + hole.ry + 'px at 50% calc(50% + ' + (hole.dy || 0) + 'px), transparent 0, transparent 78%, #000 100%), radial-gradient(circle closest-side, #000 0, #000 45%, transparent 100%)';
    w.style.webkitMask = w.style.mask = m + ', ' + calm + ' 0 0 / 100% 100%'; w.style.maskComposite = 'intersect'; w.style.webkitMaskComposite = 'source-in';
  } else { w.style.webkitMask = w.style.mask = 'radial-gradient(circle closest-side, transparent 0, #000 14%, #000 45%, transparent 100%), ' + calm + ' 0 0 / 100% 100%'; w.style.maskComposite = 'intersect'; w.style.webkitMaskComposite = 'source-in'; }
  const inner = el('div', 'rays-in', w);
  if (strength) inner.style.opacity = strength;
  track(sc, w, [{ t: from, o: 0 }, { t: from + 450, o: 1, e: EASE_OUT }, { t: to - 300, o: 1, e: EASE_IN }, { t: to, o: 0 }]);
  sc.anims.push(inner.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(' + (4 * (to - from) / 1000).toFixed(2) + 'deg)' }], { duration: to - from, delay: from, fill: 'both' }));
  return w;
}
// موجة حلقة ذهبية واحدة من 0 إلى القطر في 700ms
function wave(sc, cx, cy, d, t0) {
  const w = box(el('div', 'wave', sc.root), cx - d / 2, cy - d / 2, d, d);
  track(sc, w, [{ t: t0, o: 0, s: .04 }, { t: t0 + 30, o: .7, s: .08, e: EASE_OUT }, { t: t0 + 450, o: .45, s: .72, e: EASE_OUT }, { t: t0 + 700, o: 0, s: 1 }]);
  return w;
}

/* ---------- البانر الرسمي ---------- */
function banner(parent, x, y, w, h) {
  const b = box(el('div', 'banner', parent), x, y, w, h);
  const img = el('img', '', b); img.src = 'assets/shapes/banner-green.svg'; img.alt = '';
  return b;
}
// ل5: النص يبدأ بعد 17.7% من يسار البانر (حيث تباين الأبيض على التدرج 4.5 فأكثر) وينتهي قبل الطرف المدبب الأيمن.
function bannerText(b, text, w) {
  const P = Math.round(w * .075), avail = w - 2 * P - 16, safeW = Math.round(w * (1 - 2 * .177));
  const t = el('div', 'btxt', b), line = el('span', '', t);
  t.style.left = P + 'px'; t.style.right = P + 'px';
  // ب1: موسّط دائماً. سطر واحد 72 فأقل؛ إن بلغ النص الطرف الفاتح (17.7% من اليسار) يصغر حتى 64 على الأكثر، وما بقي يُقبل مع الهالة.
  let f = fit(text, { max: 72, min1: 40, max2: 36, min: 36, width: avail, lines: 2, lh: 1.15 });
  if (f.lines === 1) while (f.size > 64 && lineWidth(text, f.size) > safeW) f = { size: f.size - 2, lines: 1 };
  t.style.fontSize = f.size + 'px';
  if (f.lines > 1) { line.style.cssText = 'display:block;white-space:normal;text-wrap:balance;text-align:center;line-height:1.15;width:' + avail + 'px'; }
  return { node: t, spans: setWords(line, text), size: f.size };
}
function ringGleam(sc, ring, w, delay, period) {
  const g = el('div', 'gl', ring);
  loop(sc, g, [{ transform: 'translateX(' + (w + 60) + 'px)', offset: 0, easing: EASE_INOUT }, { transform: 'translateX(-400px)', offset: .26 }, { transform: 'translateX(-400px)', offset: 1 }],
    { duration: period, delay });
}
function heartbeat(keys, from, to, base) {
  base = base || 1;
  for (let t = from; t + 600 <= to; t += 1000) keys.push({ t, s: base, e: EASE_OUT }, { t: t + 110, s: base * 1.014, e: EASE_INOUT }, { t: t + 270, s: base }, { t: t + 380, s: base * 1.008, e: EASE_INOUT }, { t: t + 600, s: base });
}

/* ---------- د1 + د2: الداعمون (من reveal-sponsors.js؛ الصفحة لا تكتب اسم داعم باليد) ---------- */
const LOGO_ASPECT = {};   // نسبة العرض إلى الارتفاع لكل شعار، تُقرأ من الملف نفسه عند التحميل
// تسوية بصرية لكل شعار مشحون (العريض 1، المربّعان 1.13) كما في reveal-sponsors.js بالنموذج.
const LOGO_SCALE = { 'assets/sponsors/luqmat-almanqousha.svg': 1.13, 'assets/sponsors/shawarma-mix.svg': 1.13 };
const sponsorOf = s => s ? { name: s.name, logo: s.logo && LOGO_ASPECT[s.logo] ? s.logo : null, aspect: s.logo ? LOGO_ASPECT[s.logo] : null, scale: LOGO_SCALE[s.logo] || 1 } : null;
function sponsorList() { return (D.sponsors || []).slice(0, 4).map(sponsorOf); }
// ق2: قاعدة المقابلة (داخل الفترة وحدها). الفرسان بنقاط الأسبوع تنازلياً (التساوي: ترتيب الحلقة تصاعدياً)،
// والداعمون بقيمة القسيمة تنازلياً (التساوي أو غياب القيمة: ترتيب القائمة)؛ الأول للأول وهكذا.
// فرسان أكثر من الداعمين: الزائدون بلا لوحة (null). القيمة للمقابلة فقط ولا تُعرض.
function awardSponsor(i) { return sponsorOf(P().halaqas[i].sponsor); }
// ق3: لوحة الجائزة: «الجائزة مقدَّمة من» ثم فاصل ذهبي ثم شعار داعم الفارس وحده (العريض H، المربّعان H×1.13).
// الداعم بلا شعار: اسمه نصاً كبيراً 700. لا قيمة ولا رقم في اللوحة.
const AW_NEED = H => Math.ceil(Math.round(H * 1.13) + 2 * Math.max(14, .12 * H * 1.13) + 4);   // ارتفاع اللوحة اللازم (فراغ رأسي ≥ 14 و≥ 12%)
function awardPlaque(parent, s, o) {
  const p = el('div', 'aw-plaque', parent); p.dataset.sponsor = s.name; p.dataset.mode = o.mode;
  const lab = el('div', 'aw-label' + (s.logo ? '' : ' soft'), p, o.twoLines ? 'الجائزة\nمقدَّمة من' : 'الجائزة مقدَّمة من');
  lab.style.fontSize = o.label + 'px';
  if (o.vertical) { lab.textContent = lab.textContent.replace('\n', ' '); p.style.flexDirection = 'column'; p.style.padding = '14px 33px'; p.style.gap = '10px'; p.dataset.vertical = '1'; }   // ل2 (الجولة 11): لوحة عمودية — العبارة سطراً فوق الشعار، بلا فاصل
  else { p.style.padding = '0 ' + Math.round(o.H * .26) + 'px'; p.style.gap = Math.round(o.H * .2) + 'px';
    const dv = el('div', 'aw-div', p); dv.style.height = Math.round(o.H * .62) + 'px'; }
  let h;
  if (s.logo) { h = Math.round(o.H * s.scale); const im = el('img', 'aw-logo', p); im.src = s.logo; im.alt = s.name; im.dataset.scale = s.scale; im.style.height = h + 'px'; im.style.width = Math.round(h * s.aspect) + 'px'; }
  else { el('div', 'aw-name', p, s.name).style.fontSize = o.text + 'px'; h = o.text * 1.3; }
  p.dataset.logoH = h; p.dataset.base = o.H;
  return { p, H: o.H, logoH: h };
}
// عرض حبر سطر (لا صندوقه): من قياس الحروف الفعلي بخط الصفحة
function inkWidth(text, size, weight) {
  const c = inkWidth.c || (inkWidth.c = document.createElement('canvas').getContext('2d'));
  c.font = (weight || 700) + ' ' + size + 'px ' + getComputedStyle(stage).fontFamily; c.direction = 'rtl';
  const m = c.measureText(text); return Math.abs(m.actualBoundingBoxLeft) + Math.abs(m.actualBoundingBoxRight);
}
// شريط واحد: «برعاية» في الطرف الأيمن، ثم الداعمون من اليمين إلى اليسار، وبينهم فواصل ذهبية رأسية.
// H ارتفاع الشعار الأساسي؛ ت2: كل داعم يُضرب في «تكبير» من القائمة (العريض 1، المربّعان 1.13) للتسوية البصرية.
// اللوحة بارتفاع H + 2×pv (pv = o.pv أو 12.5% من H)؛ حول كل شعار أفقياً 25% من H.
// ring: إطار ذهبي منفصل بفراغ (الافتتاح والختام)؛ وإلا (ت1، الوقوف) حدّ ذهبي 2 على اللوحة نفسها.
// يُثبَّت بأعلاه (top) أو بأسفله (bottom). إن تجاوز maxW صغُر H حتى minH.
function sponsorStrip(R, o) {
  const list = sponsorList(); if (!list.length) return null;
  const row = el('div', 'sp-row', R); row.style.left = '0'; row.style.width = '1920px';
  const wrap = el('div', 'sp-wrap' + (o.ring ? '' : ' flat'), row), bar = el('div', 'sp-bar', wrap);
  const anyText = list.some(s => !s.logo);
  const build = H => {
    bar.textContent = '';
    const pv = o.pv != null ? o.pv : Math.round(H * .125), ph = Math.max(12, Math.round(H * .25));
    bar.style.height = (H + 2 * pv + (o.ring ? 0 : 4)) + 'px'; bar.style.padding = '0 ' + Math.round(H * .3) + 'px';
    const lab = el('span', 'sp-label' + (anyText ? ' soft' : ''), bar, 'برعاية'); lab.style.fontSize = o.label + 'px'; lab.style.paddingInlineEnd = Math.round(H * .22) + 'px';
    list.forEach((s, i) => {
      if (i) { const d = el('span', 'sp-div', bar); d.style.height = Math.round(H * .62) + 'px'; }
      const it = el('span', 'sp-item', bar); it.style.padding = '0 ' + ph + 'px';
      if (s.logo) { const h = Math.round(H * s.scale), im = el('img', 'sp-logo', it); im.src = s.logo; im.alt = s.name; im.dataset.scale = s.scale; im.style.height = h + 'px'; im.style.width = Math.round(h * s.aspect) + 'px'; }
      else { const tx = el('span', 'sp-name', it, s.name); tx.style.fontSize = Math.max(36, Math.min(o.text, Math.round(H * .4))) + 'px'; }   // الاسم النصي يصغر مع الشعار (36 أدنى)
    });
  };
  let H = o.H; build(H);
  while (wrap.offsetWidth > o.maxW && H > o.minH) { H -= 2; build(H); }
  const h = wrap.offsetHeight, top = o.bottom != null ? o.bottom - h : o.top;
  row.style.top = top + 'px';
  row.dataset.where = o.where; row.dataset.logoH = H; row.dataset.n = list.length; row.dataset.maxW = o.maxW;
  return { row, H, h, w: wrap.offsetWidth, top };
}
// المنطقة المحرّمة للقصاصات حول الشريط (+24)
const stripZone = (sp, from, to) => sp ? { x: 960 - sp.w / 2 - 24, y: sp.top - 24, w: sp.w + 48, h: sp.h + 48, from, to } : null;

/* ---------- المشاهد ---------- */
const P = () => D;
const halaqaOf = h => h.halaqaName, teacherOf = h => h.teacherName;
const teacherLine = h => 'معلم الحلقة: الأستاذ ' + teacherOf(h);

/* ر7: الترقّب. ف7: اسم المرحلة كما هو تحت العنوان. */
function buildWaiting() {
  const sc = newScene('waiting'); const R = sc.root;
  sidePatches(sc, 120, true, 420);
  const bm = beam(sc, 960, 1300, 1000);
  motes(sc, 101, 34);
  // م2: النجمة الثمانية الرسمية (خضراء بإطار ذهبي) وفي وسطها «؟» بيضاء تتنفّس بهدوء: «من سيكون؟». الأشكال: النجمة + الباترن.
  const top = 236, SZ = 290, CY = top + 140;
  const halo = box(el('div', 'halo green', R), 960 - 460, CY - 330, 920, 660);
  const badgeG = box(el('div', 'abs', R), 960 - SZ / 2, CY - SZ / 2, SZ, SZ);
  star8(badgeG, 'green', SZ).style.inset = '0';
  const qm = el('div', 'qmark', badgeG, '؟');
  loop(sc, qm, [{ opacity: .8, transform: 'scale(.94)' }, { opacity: 1, transform: 'scale(1.06)' }, { opacity: .8, transform: 'scale(.94)' }], { duration: 3600, delay: 1200, easing: 'ease-in-out' });
  const h = box(el('div', 'headline center', R), 0, top + 334, 1920);
  const hs = setWords(h, 'ترقبوا فرسان الأسبوع');
  const st = box(el('div', 'capgold center', R, P().stageName), 0, top + 468, 1920); st.style.fontSize = '52px';
  const dt = box(el('div', 'sub center num', R, D.weekLabel), 0, top + 548, 1920);
  track(sc, bm, [{ t: 0, o: 0 }, { t: 1400, o: 1, e: EASE_OUT }]);
  track(sc, badgeG, [{ t: 0, o: 0, y: 24, s: .96 }, { t: 400, o: 1, y: 0, s: 1, e: EASE_OUT }]);
  track(sc, halo, [{ t: 0, o: 0 }, { t: 1200, o: 1, e: EASE_OUT }]);
  wordsIn(sc, hs, 350, 120);
  track(sc, st, [{ t: 800, o: 0, y: 12 }, { t: 1200, o: 1, y: 0, e: EASE_OUT }]);
  track(sc, dt, [{ t: 1000, o: 0, y: 12 }, { t: 1400, o: 1, y: 0, e: EASE_OUT }]);
  const breath = box(el('div', 'halo gold', R), 960 - 360, CY - 260, 720, 520); breath.style.zIndex = -1;
  loop(sc, breath, [{ opacity: .15, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1.08)' }, { opacity: .15, transform: 'scale(.9)' }], { duration: 6000, delay: 1200, easing: 'ease-in-out' });
  const inner = el('div', '', badgeG); inner.style.cssText = 'position:absolute;left:' + (SZ / 2 - 120) + 'px;top:' + (SZ / 2 - 120) + 'px;width:240px;height:240px;border-radius:50%;z-index:-1;box-shadow:0 0 70px 10px rgba(201,177,75,.35)';
  loop(sc, inner, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 6000, delay: 1200, easing: 'ease-in-out' });
  sc.chrome = { date: false };
  return sc;
}

/* ر8: الافتتاح 4 ث. ف7: «فرسان الأسبوع — اسم المرحلة». */
function buildOpening() {
  const sc = newScene('opening'); const R = sc.root;
  sidePatches(sc, 120, true, 420);
  const bm = beam(sc, 960, 1200, 1000);
  motes(sc, 202, 30);
  const top = 170;   // د3: الكتلة صعدت 92 ليتسع شريط الداعمين تحت التاريخ (الكتلة كلها من 170 إلى نحو 934)
  // ص1 (الجولة الثامنة): الرمز الأبيض الرسمي (على الأخضر الأبيض؛ الذهبي للطباعة فقط)، وحُذفت الهالة الذهبية الثابتة والمتنفّسة خلفه.
  const symWrap = box(el('div', 'abs', R), 960 - 140, top, 280, 301);
  const sym = el('img', '', symWrap); sym.src = 'assets/brand/afdalkom-symbol-white.png'; sym.alt = ''; sym.style.cssText = 'width:280px;height:301px;display:block';
  const h = box(el('div', 'headline center', R), 0, top + 340, 1920);
  const title = 'فرسان الأسبوع — ' + P().stageName;
  h.style.fontSize = fit(title, { max: 96, min1: 72, max2: 72, min: 72, width: 1600, lines: 1 }).size + 'px';
  const hs = setWords(h, title);
  const dt = box(el('div', 'sub center num', R, D.weekLabel), 0, top + 494, 1920);
  track(sc, bm, [{ t: 0, o: 0 }, { t: 1600, o: 1, e: EASE_OUT }]);
  sc.anims.push(symWrap.animate([{ clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: 2000, easing: 'cubic-bezier(.45,0,.2,1)', fill: 'both' }));
  track(sc, sym, [{ t: 0, o: 0, s: .94 }, { t: 2000, o: 1, s: 1, e: EASE_OUT }]);
  wordsIn(sc, hs, 2000, 160);
  track(sc, dt, [{ t: 2800, o: 0, y: 12 }, { t: 3200, o: 1, y: 0, e: EASE_OUT }]);
  // ص1: شعار الركن يخفت مع خروج المشهد السابق، ويظهر بعد اكتمال بناء الرمز (2000 → 2500)، فلا يجتمع الرمزان أثناء البناء.
  const logoEl = document.getElementById('revealLogo');
  sc.logoAnim = logoEl.animate([{ opacity: 1, offset: 0 }, { opacity: 0, offset: 300 / 2500 }, { opacity: 0, offset: 2000 / 2500 }, { opacity: 1, offset: 1 }], { duration: 2500, fill: 'both' });
  sc.anims.push(sc.logoAnim);
  // ص3: الشريط أخف من العنوان: الشعار العريض 104 و«برعاية» 40، وأسفله عند 934. عرضه لا يتجاوز 86% من عرض حبر العنوان،
  // ويصغر الشعار حتى يتحقق (أدنى 96 لثلاثة داعمين فأقل، و72 لأربعة). يدخل بالشفافية فقط بعد العنوان والتاريخ (3300 → 3700).
  const inkW = inkWidth(title, parseFloat(h.style.fontSize));
  const sp = sponsorStrip(R, { bottom: 934, H: 104, minH: sponsorList().length >= 4 ? 72 : 96, label: 40, text: 40, maxW: Math.floor(inkW * .86), ring: true, where: 'opening' });
  if (sp) sp.row.dataset.titleInk = Math.round(inkW);
  if (sp) track(sc, sp.row, [{ t: 3300, o: 0 }, { t: 3700, o: 1 }]);
  sc.strip = sp;
  sc.phases = { opening: 0, hold: 4000 }; sc.holdFrom = 0;
  sc.chrome = { date: false };
  return sc;
}

function buildHalaqa(i) {
  const h = P().halaqas[i];
  // المرشحون المستوفون بترتيب عرضهم (حسبته صفحة المشرف)، والفارس بموضعه فيهم؛ نقاطه وأيامه من السطر المقفل.
  const cands = h.candidates.map(c => Object.assign({}, c));
  const n = cands.length, k = h.knight, K = Object.assign(cands[k], { dayKnightDays: h.knightDays, weekPointsTenths: h.knightPointsTenths });
  const others = cands.filter((_, j) => j !== k);
  const HN = halaqaOf(h);
  const sc = newScene('halaqa'); const R = sc.root; sc.h = i;

  // ---- الأزمنة ----
  // المدد كلها من TvRevealPlan.halaqaTimeline (نص النموذج نفسه)، فتعرف آلة الحالات لحظة الوقوف دون بناء المشهد.
  const TL = TvRevealPlan.halaqaTimeline(n, h.halaqaId, D.weekStart);
  const T = TL.T, cardsStart = TL.cardsStart, cardGap = TL.cardGap, stop = TL.stop, plan = TL.plan, firstLit = TL.firstLit;
  const RV = T.reveal, B2 = RV + 520, B3 = RV + 2600 + TL.heroHold;
  sc.phases = T; sc.holdFrom = T.stand; sc.stop = stop;

  // ---- التخطيط ----
  const BW = 1080, BH = 120, BX = 960 - BW / 2, BY = 100;
  const cw = n >= 3 ? 500 : n === 2 ? 680 : 820, ch = n >= 3 ? 380 : n === 2 ? 400 : 420, gap = n >= 3 ? 48 : 80, rowW = n * cw + (n - 1) * gap;
  const rowRight = 960 + rowW / 2, rowCY = 663, cy = rowCY - ch / 2;
  const cx = j => rowRight - (j + 1) * cw - j * gap;
  const hasOthers = others.length > 0;
  // د3-2: ليتسع شريط الداعمين أسفل الوقوف: البطاقة 430 بدل 450 (مع المرشحين) و560 بدل 600 (المرشح الواحد، وصعدت إلى 316).
  // ملاءمة اسم الفارس تُحسب على الارتفاع القديم (KH_FIT) فلا يتغير مقاسه ولا سطوره عن الجولة السادسة.
  const KX = 240, KW = 1440, KH_FIT = hasOthers ? 450 : 600;
  let KH = hasOthers ? 430 : 560, KY = hasOthers ? 316 : 334;   // ت1: بطاقة المرشح الواحد نزلت 18 (إطارها من 320)
  const COL = hasOthers ? 400 : 440, starSize = hasOthers ? 330 : 400;
  const nameX = KX + COL + 48, nameW = KX + KW - 56 - nameX;
  const shieldSize = 72;   // ت4: النجمة الذهبية في الوقوف 72 دائماً (كانت 64 مع المرشحين)
  // ملاءمة اسم الفارس على حسابها القديم (64 مع المرشحين) فلا يتغير مقاسه ولا سطوره
  const KOPT = { max: 128, min1: hasOthers ? 96 : 88, max2: hasOthers ? 96 : 110, min: 64, width: nameW - 24, lines: 3, maxH: KH_FIT - 80 - ((hasOthers ? 64 : 72) + 74), lh: 1.25 };
  // ق3: لوحة الجائزة بدل شريط الداعمين. (أ) row: بلاطة في طرف صف المرشحين (المرشحون ثم اللوحة)، وفي حلقة المرشح الواحد لوحة وحدها موسّطة تحت البطاقة.
  // (ب) footer: تذييل مستقل موسّط أسفله 1026 (للمراجع فقط).
  const award = awardSponsor(i), inRow = !!award && S.plaque === 'row' && hasOthers;
  // مرشّحو الأسبوع: يُبنى الصف أولاً ليُقاس ارتفاعه، ثم تُوزَّع المسافات الرأسية ليتسع شريط الداعمين داخل الهامش الآمن
  // ل1 (الجولة العاشرة): صف المرشحَين مع اللوحة داخل هامش الهوية الجانبي (96 إلى 1824، العرض 1728) والفجوة بين بلاطاته 32 بدل 48.
  let othersW = others.length >= 2 ? 680 : 720; const othersGap = inRow && others.length >= 2 ? 32 : 48;
  const orow = box(el('div', 'abs', R), 0, 0, 1920); orow.style.cssText += ';display:flex;justify-content:center;align-items:stretch;gap:' + othersGap + 'px';
  const AW_LABEL = 40, AW_TEXT = 60, AW_ROWMAX = 1728;   // ل1: أقصى امتداد للصف 1728 (من 96 إلى 1824، هامش الهوية 96 من كل جانب)
  const awRow = award && !inRow ? el('div', 'aw-row', R) : null;
  // بلا شريط في الوقوف تعود بطاقة الفارس إلى ارتفاعها قبل الداعمين (الجولة السادسة) فيتوازن الفراغ السفلي:
  // 450 مع المرشحين (في أ أو بلا لوحة)، و600 من 363 للمرشح الواحد بلا لوحة. ملاءمة الاسم على KH_FIT كما هي.
  if (hasOthers && (S.plaque === 'row' || !award)) KH = 450;
  if (!hasOthers && !award) { KY = 363; KH = 600; }
  let AW_H = 120, plq = null, awStep = null;
  // ل2 (الجولة الحادية عشرة): الشعار العريض (نسبته 1.6 فأكثر) مع مرشحَين: لوحة عمودية دائماً، والشعار على أساسه
  const awVertical = inRow && others.length >= 2 && !!award.logo && award.aspect >= 1.6;   // الشعار الأساسي 120 (المربّعان 136)
  const mkPlaque = H => { if (plq) plq.p.remove(); AW_H = H; plq = awardPlaque(inRow ? orow : awRow, award, { H, label: AW_LABEL, text: AW_TEXT, twoLines: S.plaque === 'row', vertical: awVertical, mode: inRow ? 'row' : S.plaque === 'row' ? 'single' : 'footer' }); };
  if (award) mkPlaque(AW_H);
  // ل2 (الجولة الحادية عشرة، بحكم المراجع): الشعار لا يكبر عن أساسه أبداً (120 العريض، 136 المربّع).
  //  العريض مع مرشحَين: لوحة عمودية (أعلاه) بلا خطوتين. غيره بالترتيب: (1) الأساس إن وسع الصف (1728) الأسماء سطراً بمقاس 52؛
  //  (2) وإلا ينزل حتى 100/113 إن كفى ذلك؛ (3) وإلا يبقى على أساسه ويُترك الاسم سطرين. صف المرشح الواحد: الشعار على أساسه دائماً.
  const fitsW = () => Math.floor((AW_ROWMAX - plq.p.offsetWidth - others.length * othersGap) / others.length);
  if (inRow) {
    const baseW = othersW, req = Math.ceil(Math.max(...others.map(o => lineWidth(o.name, 52))) + 56 + 1);
    if (awVertical) awStep = 'v';
    else if (others.length < 2) awStep = 1;
    else if (req <= baseW && fitsW() >= req) awStep = 1;
    else {
      if (req <= baseW) while (fitsW() < req && AW_H > 100) mkPlaque(AW_H - 2);
      if (req <= baseW && fitsW() >= req) awStep = 2;
      else { awStep = 3; if (AW_H !== 120) mkPlaque(120); }
    }
    othersW = Math.min(baseW, fitsW());
  }
  let oItems = [];
  // ص2: العبارة والاسم بموضعين محسوبين من حبر الحروف الفعلي (قياس الخط نفسه)، لا من صندوق السطر:
  // ارتفاع البطاقة كما في الجولة السابعة، والفجوة بين حبر العبارة وحبر الاسم 14، وكتلة الحبر موسّطة رأسياً.
  // حبر العبارة الفعلي نحو 43 (الشدّة والحروف النازلة) وحبر الاسم 70 فأكثر، فلا يتسع ذلك في 144 مع 12 تحت و10 فوق؛
  // لذلك تطول البطاقة بقدر الحاجة فقط (نحو 14)، وتأخذ ذلك من الفجوة بين الصف والشريط (26 → نحو 12). لا يصغر أي مقاس.
  const buildOthers = () => {
    oItems.forEach(it => it.w.remove());
    oItems = others.map((o) => {
      const w = el('div', '', orow); w.style.cssText = 'position:relative;width:' + othersW + 'px;flex:none';
      el('div', 'card-fill', w);
      const inner = el('div', '', w); inner.style.cssText = 'position:absolute;inset:0';
      const lab = el('div', 'olabel', inner, 'مرشّح الأسبوع'); lab.style.cssText += ';position:absolute;left:0;right:0;text-align:center';
      const on = el('div', 'nm', inner);
      const ff = fitted(on, o.name, { max: 56, min1: 52, max2: 52, min: 52, width: othersW - 56, lines: 3 }).fit;   // د3-2: أقصى 56 (الأدنى 52)
      on.style.position = 'absolute'; on.style.left = '28px'; on.style.width = (othersW - 56) + 'px';
      return { o, w, lab, on, ff };
    });
    if (inRow) orow.appendChild(plq.p);   // اللوحة آخر الصف (يسار المرشحين في الاتجاه العربي)
  };
  buildOthers();
  const inkOf = (text, size, weight, L, lines) => {
    const c = inkWidth.c || (inkWidth.c = document.createElement('canvas').getContext('2d'));
    c.font = weight + ' ' + size + 'px ' + getComputedStyle(stage).fontFamily; c.direction = 'rtl';
    const m = c.measureText(text), base = (L - (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent)) / 2 + m.fontBoundingBoxAscent;
    return { top: base - m.actualBoundingBoxAscent, bottom: base + (lines - 1) * L + m.actualBoundingBoxDescent };
  };
  const L1 = 36 * 1.3, labInk = inkOf('مرشّح الأسبوع', 36, 500, L1, 1);
  const inkH = it => { const L2 = it.ff.size * 1.3, nm = inkOf(it.o.name, it.ff.size, 700, L2, it.ff.lines); return nm.bottom - nm.top; };
  // ارتفاع بطاقات المرشحين وحدها (حبر العبارة والاسم)؛ ت2 (الجولة العاشرة): صف فيه لوحة ارتفاعه 173 على الأقل في كل حلقة.
  const candHC = () => Math.ceil(Math.max(0, inRow ? 173 : 0, ...oItems.map(it => Math.max(10 + L1 + 2 + it.ff.lines * it.ff.size * 1.3 + 12, (labInk.bottom - labInk.top) + inkH(it) + 14 + 10 + 12 + 4 + 1))));
  const plaqueNat = inRow ? plq.p.offsetHeight : 0;   // ارتفاع اللوحة الطبيعي (البطاقات بلا ارتفاع بعد)
  const HC = Math.max(candHC(), inRow ? (awVertical ? plaqueNat : AW_NEED(AW_H)) : 0);
  const oCards = oItems.map(it => {
    const L2 = it.ff.size * 1.3, nm = inkOf(it.o.name, it.ff.size, 700, L2, it.ff.lines);
    const labH = labInk.bottom - labInk.top, nmH = nm.bottom - nm.top, inner = HC - 4;
    const gap = 14, rem = inner - labH - nmH - gap, topG = Math.max(10, rem * .47), botG = rem - topG;
    it.lab.style.top = (2 + topG - labInk.top) + 'px';
    it.on.style.top = (2 + topG + labH + gap - nm.top) + 'px';
    it.w.style.height = HC + 'px';
    it.w.dataset.ink = JSON.stringify({ gap: Math.round(gap), top: Math.round(topG), bottom: Math.round(botG) });
    return it.w;
  });
  // ق3 (الجولة التاسعة): لا شريط في الوقوف. حدّ المحتوى السفلي 1026 (الهامش الآمن 54)، والفجوة إلى اللوحة 14 فأكثر (من إطار البطاقة +14).
  // (أ) مع المرشحين: الصف بما فيه اللوحة آخر ما في اللقطة. المرشح الواحد، و(ب): لوحة مستقلة أسفلها 1026 فوقها فجوة 14.
  // عند الضيق يُضغط بالترتيب كما في الجولة الثامنة: الفجوة بعد البطاقة إلى 8، ثم صعود البطاقة حتى 310، ثم ارتفاعها حتى ما يسع النجمة والاسم،
  // ثم (للوحة المستقلة فقط) الشعار. لا يصغر مقاس اسم ولا نجمة، ولا يتغير حشو صف المرشحين (ص2).
  const solo = !!awRow;
  let PH = solo ? AW_NEED(AW_H) : 0;
  const bottomLimit = () => solo ? 1026 - PH - 14 : 1026;
  let g1 = hasOthers && S.plaque === 'row' ? 24 : 14, oH = others.length ? orow.offsetHeight : 0; const squeeze = [];
  const kf0 = fit(K.name, KOPT), KH_MIN = Math.max(starSize + 6 + 47 + 16, shieldSize + 20 + kf0.lines * kf0.size * 1.25 + 52 + 24);
  const freeOf = () => bottomLimit() - (KY + KH + 14 + (hasOthers ? g1 + oH : 0));
  // المرشح الواحد مع لوحة: البطاقة من 316 (إطارها من 302 كبطاقة حلقات المرشحين) وتطول حتى تبقى فجوة 14 فوق اللوحة (560 أقصى)
  if (solo && !hasOthers) { KY = 316; KH = Math.min(560, bottomLimit() - 14 - KY); }
  let over = -freeOf();
  if (over > 0 && hasOthers) { const d = Math.min(over, g1 - 8); g1 -= d; over -= d; squeeze.push('gap-' + d); }
  if (over > 0) { const d = Math.min(over, KY - 310); KY -= d; over -= d; squeeze.push('KY-' + d); }
  if (over > 0) { const d = Math.min(over, KH - KH_MIN); KH -= d; over -= d; squeeze.push('KH-' + Math.round(d)); }
  if (over > 0 && solo) { const AW_MIN = S.plaque === 'row' ? 100 : 72; while (over > 0 && AW_H > AW_MIN) { mkPlaque(AW_H - 2); PH = AW_NEED(AW_H); over = -freeOf(); } squeeze.push('logo' + AW_H); }
  const OY = KY + KH + 14 + g1; orow.style.top = OY + 'px';
  if (awRow) { awRow.style.top = (1026 - PH) + 'px'; plq.p.style.height = PH + 'px'; }
  const starCX = KX + COL / 2, starTop = KY + (KH - (starSize + 6 + 47)) / 2;

  // ---- طبقات المسرح ----
  const pats = sidePatches(sc, 300, false, 200);
  for (const p of pats) track(sc, p, [{ t: 0, o: 0 }, { t: 800, o: 1 }, { t: T.fade, o: 1 }, { t: T.fade + 400, o: 0 }]);
  const bm = beam(sc, 960, 1100, 1000);
  motes(sc, 303 + i * 7, 30, B3, 1600);
  const dim = el('div', 'dimmer', R);
  const halo = box(el('div', 'halo gold', R), 960 - 900, KY + KH / 2 - 520, 1800, 1040);
  const cones = cands.map((_, j) => cone(sc, cx(j) - 10, cx(j) + cw + 10, cy - 24));
  const puffs = el('canvas', 'motes', R); puffs.width = 1920; puffs.height = 1080;

  // ---- بطاقات المرشحين (ف8: إطار 10، هالة 48، تكبير 12%، تصغير البقية 6%) ----
  const cardsLayer = el('div', 'abs', R); cardsLayer.style.inset = '0'; cardsLayer.style.transformOrigin = '960px ' + rowCY + 'px';
  const cards = cands.map((c, j) => {
    const w = box(el('div', 'abs', cardsLayer), cx(j), cy, cw, ch);
    const glow = el('div', 'lit-glow', w);
    el('div', 'card-fill', w);
    const lit = el('div', 'lit-fill', w);
    const mat = el('div', 'card-mat', w); el('div', 'card-frame', mat); const gleam = el('div', 'card-gleam', mat);
    const ring = el('div', 'ring heavy', w);
    const cl = el('div', 'clabel', w, 'مرشّح');
    const clW = el('div', 'clabel white', w, 'مرشّح');           // ج3: أبيض كامل عند الإضاءة
    const IN_TOP = 22 + 47 + 16, IN_BOTTOM = 12 + 24, IN_SIDE = 12 + 24;
    const nm = el('div', 'cname', w); nm.style.cssText += ';top:' + IN_TOP + 'px;bottom:' + IN_BOTTOM + 'px;left:' + IN_SIDE + 'px;right:' + IN_SIDE + 'px;padding:0';
    const inner = el('div', 'cand-name', nm);
    const CO = { max: 80, min1: 64, max2: 72, min: 52, width: cw - 2 * IN_SIDE, lines: 3, maxH: ch - IN_TOP - IN_BOTTOM, realH: true };
    // ج1: إن لم يتسع في ثلاثة أسطر بمقاس 52، فأربعة أسطر بتباعد أضيق (1.15)
    fitted(inner, c.name, fit(c.name, CO).overflow ? Object.assign({}, CO, { lines: 4, lh: 1.15, max2: 60 }) : CO);
    w.classList.add('cand'); w.dataset.inner = JSON.stringify({ top: IN_TOP, bottom: IN_BOTTOM, side: IN_SIDE });
    return { w, glow, lit, ring, cl, clW, gleam };
  });
  const ON = { o: 1, s: 1.12, y: -18 }, OFF = { o: .55, s: .94, y: 0 }, NORMAL = { o: 1, s: 1, y: 0 }, WIDE = { o: 1, s: .98, y: -6 };
  const W = cards.map(() => []), L = cards.map(() => [{ t: 0, o: 0 }]);
  // هبوط بارتداد خفيف، ونفحة ذرّات ذهبية عند الملامسة
  const landings = [];
  cards.forEach((_, j) => { const t0 = cardsStart + j * cardGap;
    W[j].push({ t: t0, o: 0, y: -90, s: .96, e: 'cubic-bezier(.5,0,.75,.4)' }, { t: t0 + 120, o: 1, y: -40, s: .98, e: EASE_IN }, { t: t0 + 320, o: 1, y: 10, s: 1.0, e: EASE_OUT }, { t: t0 + 460, o: 1, y: -4, s: 1, e: EASE_INOUT }, Object.assign({ t: t0 + 580 }, NORMAL));
    landings.push({ t: t0 + 320, x0: cx(j), x1: cx(j) + cw, y: cy + ch + 10 });
    // whoosh الهبوط ينتهي بنقرة لحظة الملامسة (أدنى نقطة +10 عند t0+320، مع نفحة الذرّات)
    sound(sc, 'land', 'card ' + (j + 1), t0 + 320, { node: cards[j].w, prop: 'y', mode: 'max', from: t0, to: t0 + 580 }); });
  { const ctx = puffs.getContext('2d'), rnd = rng(911 + i), parts = [];
    for (const L0 of landings) for (let q2 = 0; q2 < 22; q2++) { const side = q2 % 2 ? 1 : -1; parts.push({ t: L0.t, x: side < 0 ? L0.x0 + rnd() * 90 : L0.x1 - rnd() * 90, y: L0.y - rnd() * 8, vx: side * (60 + rnd() * 220), vy: -(60 + rnd() * 180), r: 1.6 + rnd() * 2.4, life: 550 + rnd() * 350 }); }
    let blank = true;
    sc.tickers.push(t => { let any = false; for (const p of parts) if (t >= p.t && t <= p.t + p.life) { any = true; break; }
      if (!any) { if (!blank) { ctx.clearRect(0, 0, 1920, 1080); blank = true; } return; }
      ctx.clearRect(0, 0, 1920, 1080); blank = false;
      for (const p of parts) { const lt = (t - p.t) / 1000; if (lt < 0 || lt * 1000 > p.life) continue; const a = (1 - lt * 1000 / p.life) * .9;
        const x = p.x + p.vx * lt, y = p.y + p.vy * lt + 260 * lt * lt;
        ctx.fillStyle = 'rgba(214,195,108,' + (a * .25).toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, p.r * 3, 0, 6.29); ctx.fill();
        ctx.fillStyle = 'rgba(214,195,108,' + a.toFixed(3) + ')'; ctx.beginPath(); ctx.arc(x, y, p.r, 0, 6.29); ctx.fill(); } }); }
  const beamKeys = [{ t: 0, o: 0, x: 0 }, { t: 900, o: 1, x: 0, e: EASE_OUT }];
  const CK = cands.map(() => [{ t: 0, o: 0 }]);
  const coneTo = (j, t, o, dur) => { const p = CK[j][CK[j].length - 1]; CK[j].push({ t, o: p.o, e: EASE_OUT }, { t: t + dur, o }); };
  const stageKeys = [{ t: 0, s: 1 }];
  const cardX = j => cx(j) + cw / 2 - 960;
  const lastOf = arr => arr[arr.length - 1];
  const setState = (j, t, st, dur, e) => { const p = lastOf(W[j]); W[j].push(Object.assign({}, p, { t, e: e || EASE_OUT })); W[j].push(Object.assign({ t: t + dur }, st)); };
  const setLit = (j, t, o, dur) => { const p = lastOf(L[j]); L[j].push({ t, o: p.o, e: EASE_OUT }, { t: t + dur, o }); };
  if (plan) {
    cards.forEach((_, j) => setState(j, T.light, OFF, 300, EASE_INOUT));
    let t = firstLit, prev = -1;
    const arrivals = [{ t, p: plan.start }];
    for (const s of plan.steps) { t += s.d; arrivals.push({ t, p: s.to }); }
    coneTo(plan.start, firstLit - 150, 1, 300);
    arrivals.forEach((a, ai) => {
      const gapPrev = ai ? a.t - arrivals[ai - 1].t : 400, tr = Math.min(170, Math.round(gapPrev * .45));
      setState(a.p, a.t, ON, tr); setLit(a.p, a.t, 1, tr);
      if (prev >= 0 && prev !== a.p) { setState(prev, a.t, OFF, tr + 40); setLit(prev, a.t, 0, tr + 40); }
      if (ai && prev !== a.p) { coneTo(prev, a.t, 0, tr + 40); coneTo(a.p, a.t, 1, tr); }
      const bp = lastOf(beamKeys);
      beamKeys.push({ t: a.t - 40, o: 1, x: bp.x, e: EASE_INOUT }, { t: a.t + Math.min(260, Math.round(gapPrev * .6)), o: 1, x: cardX(a.p) });
      // نقرة لحظة بلوغ البطاقة المضاءة أقصى تكبير (98% من مقطع a.t → a.t+tr، منحنى EASE_OUT)
      sound(sc, 'click', 'light ' + (ai + 1), reach(a.t, a.t + tr, EASE_OUT), { node: cards[a.p].w, prop: 'scale', mode: 'reach', from: a.t, to: a.t + tr });
      prev = a.p;
    });
    heartbeat(stageKeys, arrivals[arrivals.length - 4].t, T.fade);
    // الاتساع: الضوء يشمل البطاقات كلها 700ms، فلا يُعرف الفائز قبل لقطة البطل.
    cards.forEach((_, j) => { setState(j, T.widen, WIDE, 260, EASE_OUT); setLit(j, T.widen, 1, 260); });
    cards.forEach((_, j) => coneTo(j, T.widen, 0, 260));
    const bp = lastOf(beamKeys); beamKeys.push({ t: T.widen, o: 1, x: bp.x, e: EASE_OUT }, { t: T.widen + 300, o: 1, x: 0 });
  } else {
    setState(0, T.light, ON, 1500, EASE_SOFT); setLit(0, T.light, 1, 1500);
    coneTo(0, T.light, 1, 1500); coneTo(0, T.fade, 0, 260);
    heartbeat(stageKeys, T.light + 1300, T.fade);
  }
  // ف1: قبل العدّ تتلاشى البطاقات كلها (الاسم والإطار) إلى 0 مع تصغير إلى 94%.
  cards.forEach((_, j) => {
    const p = lastOf(W[j]);
    W[j].push(Object.assign({}, p, { t: T.fade, e: EASE_IN }), { t: T.fade + 400, o: 0, s: p.s * .94, y: p.y });
    setLit(j, T.fade, 0, 400);
    track(sc, cards[j].w, W[j]);
    for (const part of [cards[j].glow, cards[j].lit, cards[j].ring, cards[j].clW]) track(sc, part, L[j]);
    // ج3: العبارة الذهبية واللمعة تخفتان عند الإضاءة (فلا تفتح اللمعة التعبئة فوق #228742)
    const inv = L[j].map(k => Object.assign({}, k, { o: 1 - k.o }));
    track(sc, cards[j].cl, inv); track(sc, cards[j].gleam, inv);
  });
  cones.forEach((c, j) => track(sc, c, CK[j]));
  beamKeys.push({ t: T.fade, o: 1, x: lastOf(beamKeys).x, e: EASE_INOUT }, { t: T.fade + 400, o: 1, x: 0 }, { t: RV, o: 1, x: 0, e: EASE_INOUT }, { t: RV + 400, o: .5, x: 0 }, { t: B3, o: .5, x: 0, e: EASE_INOUT }, { t: B3 + 700, o: 1, x: 0 });
  // البقعة العلوية تميل قليلاً فقط نحو المضاءة (30%) فلا تقترب من حرم الشعار؛ المخروط هو الذي يتأرجح.
  track(sc, bm, beamKeys.map(k => Object.assign({}, k, { x: (k.x || 0) * .3 })));
  track(sc, cardsLayer, stageKeys);

  // ---- بانر السؤال/الجواب وسطر المعلم (ل2) — يُبنى هنا للقياس، ويُلحق فوق القصاصات لاحقاً ----
  const q = box(el('div', 'abs', R), 0, 0, 1920, 320);
  const b = banner(q, BX, BY, BW, BH);
  const bq = bannerText(b, 'من فارس حلقة ' + HN + '؟', BW);
  const ba = bannerText(b, 'فارس حلقة ' + HN, BW);
  const tl = box(el('div', 'teacher center', q, teacherLine(h)), 0, BY + BH + 12, 1920);
  tl.style.fontSize = fit(tl.textContent, { max: 40, min1: 36, max2: 36, min: 36, weight: 500, width: 1500, lines: 1 }).size + 'px';
  const tlw = lineWidth(tl.textContent, parseFloat(tl.style.fontSize), 500);

  // ---- العدّ: النجمة وحدها في الوسط (960×660، 380) مع حلقة ضوء ونبضة ----
  const SZ = 380;
  const cd = box(el('div', 'star', R), 960 - SZ / 2, 660 - SZ / 2, SZ, SZ);
  const rings = [0, 1, 2].map(() => box(el('div', 'cd-ring', cd), 0, 0, SZ, SZ));
  const cdImg = el('img', '', cd); cdImg.src = 'assets/shapes/star8-green.svg'; cdImg.alt = '';
  track(sc, cd, [{ t: T.countdown, o: 0, s: .9 }, { t: T.countdown + 400, o: 1, s: 1, e: EASE_OUT }, { t: RV, o: 1, s: 1, e: EASE_IN }, { t: RV + 260, o: 1, s: 1.25, e: EASE_IN }, { t: RV + 500, o: 0, s: 1.5 }]);
  const beatKeys = [{ t: 0, s: 1 }];
  ['3', '2', '1'].forEach((d, j) => {
    const tj = T.countdown + 300 + j * 1000;
    const nn = el('div', 'cdn num', cd, d); nn.style.fontSize = '190px';
    if (j < 2) track(sc, nn, [{ t: tj, o: 0, s: .92 }, { t: tj + 120, o: 1, s: 1, e: EASE_OUT }, { t: tj + 700, o: 1, s: 1, e: EASE_IN }, { t: tj + 980, o: 0, s: 1.05 }]);
    else track(sc, nn, [{ t: tj, o: 0, s: .92 }, { t: tj + 120, o: 1, s: 1, e: EASE_OUT }, { t: RV + 60, o: 1, s: 1, e: EASE_IN }, { t: RV + 420, o: 0, s: 1.2 }]);
    track(sc, rings[j], [{ t: tj, o: 0, s: .8 }, { t: tj + 80, o: .9, s: .84, e: EASE_OUT }, { t: tj + 950, o: 0, s: 1.75 }]);
    beatKeys.push({ t: tj, s: 1, e: EASE_OUT }, { t: tj + 140, s: 1.07, e: EASE_INOUT }, { t: tj + 600, s: 1 });
    // نبضة واحدة لحظة نبضة تكبير النجمة (98% من مقطع tj → tj+140 إلى 1.07)
    sound(sc, 'beat', 'count ' + d, reach(tj, tj + 140, EASE_OUT), { node: cdImg, prop: 'scale', mode: 'reach', from: tj, to: tj + 140 });
  });
  track(sc, cdImg, beatKeys.map(x => Object.assign({ o: 1 }, x)));
  // ف3: انتفاخ ذهبي حقيقي (gold-300 بشفافية 0.88 في المركز، يتلاشى عند نصف قطر 700)
  const bloom = box(el('div', 'bloom', R), 960 - 700, 660 - 700, 1400, 1400);
  track(sc, bloom, [{ t: RV, o: 0, s: .35 }, { t: RV + 550, o: 1, s: 1, e: EASE_OUT }, { t: RV + 1700, o: 0, s: 1.15, e: EASE_SOFT }]);
  track(sc, dim, [{ t: RV, o: 0 }, { t: RV + 350, o: 1, e: EASE_OUT }, { t: B3, o: 1, e: EASE_INOUT }, { t: B3 + 700, o: 0 }]);
  track(sc, halo, [{ t: B3 + 400, o: 0, s: .85 }, { t: B3 + 1400, o: 1, s: 1, e: EASE_OUT }]);

  // ---- بطاقة الفارس (تُبنى قبل البطل للقياس) ----
  const ring = box(el('div', 'ring', R), KX - 14, KY - 14, KW + 28, KH + 28);
  const kc = box(el('div', 'abs', R), KX, KY, KW, KH);
  el('div', 'card-fill', kc);
  const divider = box(el('div', 'abs', kc), COL, 64, 2, KH - 128); divider.style.background = 'var(--line)';
  const nameBlock = box(el('div', 'abs', kc), nameX - KX, 0, nameW, KH);
  nameBlock.style.cssText += ';display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px';
  const titleRow = el('div', '', nameBlock); titleRow.style.cssText = 'display:flex;align-items:center;gap:16px;flex:none';
  // م2: نجمة ثمانية ذهبية صغيرة رسمية بجانب «فارس الأسبوع» (64 مع صف المرشحين، 72 للمرشح الواحد)
  const kShield = star8(titleRow, 'gold', shieldSize); kShield.style.position = 'relative'; kShield.style.flex = 'none';
  const kLabel = el('div', 'klabel', titleRow, 'فارس الأسبوع');
  const kn = el('div', 'nm big', nameBlock);
  const kf = fitted(kn, K.name, KOPT);
  const kd = el('div', 'kdays num', nameBlock, daysPhrase(K.dayKnightDays));
  const medal = box(el('div', 'star', R), starCX - starSize / 2, starTop, starSize, starSize);
  const mImg = el('img', '', medal); mImg.src = 'assets/shapes/star8-green.svg'; mImg.alt = '';
  const val = el('div', 'val num', medal);
  const finalTxt = fmtPts(K.weekPointsTenths);
  const vf = fit(finalTxt, { max: hasOthers ? 66 : 76, min1: 44, max2: 44, min: 44, width: Math.round(starSize * .53), lines: 1 });
  val.style.fontSize = vf.size + 'px';
  const pl = box(el('div', 'plabel center', R, 'نقاط الأسبوع'), starCX - 180, starTop + starSize + 6, 360);
  // ق3: لا شريط داعمين في الوقوف؛ لوحة الجائزة (plq) بُنيت مع التخطيط. مناطقها المحرّمة للقصاصات من مواضعها الفعلية.
  const kids = [...orow.children];
  const rowZone = kids.length ? (() => { const x0 = Math.min(...kids.map(c => c.offsetLeft)), x1 = Math.max(...kids.map(c => c.offsetLeft + c.offsetWidth)); return { x: x0 - 20, y: OY - 20, w: x1 - x0 + 40, h: Math.max(260, orow.offsetHeight + 40), from: B3 + 1300, to: T.stand }; })() : null;
  const awZone = awRow ? { x: plq.p.offsetLeft - 24, y: 1026 - PH - 24, w: plq.p.offsetWidth + 48, h: PH + 48, from: B3 + 1000, to: T.stand } : null;

  // ---- البطل (الضربة 2): أول من يسمّي الفائز ----
  const hero = el('div', 'abs', R); hero.style.inset = '0';
  // ل4: سطر واحد بمقاس 160 متى اتسع؛ وإلا سطران 110 (بعرض يطابق كسر سطور البطاقة إن كانت سطرين).
  // مع صف مرشحين: سطور البطل = سطور البطاقة (انتقال بلا تغيّر في كسر السطر). المرشح الواحد (ل4): سطر 160 متى اتسع.
  let hf = (hasOthers && kf.fit.lines > 1) ? { overflow: true } : fit(K.name, { max: 160, min1: 120, max2: 110, min: 80, width: 1600, lines: 1 });
  if (!hasOthers && kf.fit.lines > 1 && !hf.overflow && hf.lines === 1 && hf.size / 110 < 1.3) hf = { overflow: true };
  let HW = 1600;
  if (hf.overflow || hf.lines > 1) {
    HW = kf.fit.lines > 1 ? Math.min(1600, Math.round((nameW - 24) * 110 / kf.fit.size)) : 1600;
    hf = fit(K.name, { max: 110, min1: 999, max2: 110, min: 80, width: HW, lines: 3, lh: 1.22 });
  }
  const nameH = hf.lines * hf.size * 1.22, subH = 68;
  const groupH = 120 + 12 + 97 + 6 + nameH + 40 + subH, gTop = 540 - groupH / 2;
  const nameTop = gTop + 120 + 12 + 97 + 6, nameCY = nameTop + nameH / 2;
  const heroRays = rays(sc, 960, nameCY, 2000, RV + 600, B3 + 100, 1, { rx: 860, ry: Math.round(groupH / 2 + 40), dy: Math.round(540 - nameCY) });
  heroRays.firstChild.classList.add('gold');
  const hWave = wave(sc, 960, nameCY, 1400, B2 + 280);
  // القصاصات: تحت كل نص، ومناطق محرّمة حول اسم البطل والبانر وسطر المعلم والبطاقات
  const heroTextW = hf.lines === 1 ? lineWidth(K.name, hf.size) : HW;
  // م4: القصاصات تمتد لتغطي الضربة الممدودة (5600 بدل 4000): الدفعة الجانبية كما هي، والمطر العلوي يتوزع على 3.4 ث بلا دفعة ثانية، ثم تذوب قبل الوقوف (RV+6250 < RV+6800).
  confetti(sc, RV + 650, 5600, 7919 + i * 101 + (S.period === 'maghrib' ? 13 : 0), 300, { sideFrac: .45, topSpread: 3400, zones: [
    { x: 960 - heroTextW / 2 - 32, y: nameCY - Math.max(nameH, kf.fit.lines * 110 * 1.22) / 2 - 32, w: heroTextW + 64, h: Math.max(nameH, kf.fit.lines * 110 * 1.22) + 64, from: RV, to: B3 + 600 },
    { x: 960 - 230 - 24, y: gTop + 132 - 24, w: 460 + 48, h: 97 + 48, from: RV, to: B3 + 400 },
    { x: 960 - lineWidth('فارس حلقة ' + HN, 52, 500) / 2 - 24, y: nameTop + nameH + 40 - 24, w: lineWidth('فارس حلقة ' + HN, 52, 500) + 48, h: 68 + 48, from: RV, to: B3 + 400 },
    { x: BX, y: BY - 6, w: BW, h: BH + 12, from: RV, to: T.stand },
    { x: 960 - tlw / 2 - 16, y: BY + BH + 8, w: tlw + 32, h: 60, from: RV, to: T.stand },
    { x: KX - 30, y: KY - 30, w: KW + 60, h: KH + 60, from: B3 + 300, to: T.stand },
    rowZone, awZone].filter(Boolean) });
  // البانر وسطر المعلم والبطاقة والصف واللوحة والبطل فوق لوحة القصاصات والأشعة والموجة
  for (const node of [q, ring, kc, medal, pl, orow].concat(awRow ? [awRow] : [], [hero])) R.appendChild(node);
  // ق3: اللوحة تدخل مع الصف السفلي (بحركة بطاقاته نفسها، في موضع البلاطة التالية) ثم تسكن؛ لا تبدأ قبل B3+1700 (موعد الشريط السابق)
  // فلا تظهر في لحظات التشويق ولا لقطة البطل. تكتمل عند الوقوف أو قبله.
  if (plq) { const t0 = Math.max(B3 + 1400 + others.length * 200, B3 + 1700); track(sc, plq.p, [{ t: t0, o: 0, y: 20 }, { t: t0 + 400, o: 1, y: 0, e: EASE_SOFT }]); }
  sc.strip = null; sc.plaque = plq ? plq.p : null;
  const hShield = box(star8(hero, 'gold', 120), 960 - 60, gTop, 120, 120);   // م2: نجمة ذهبية رسمية 120 فوق «فارس الأسبوع»
  const hLabel = box(el('div', 'hlabel center', hero, 'فارس الأسبوع'), 0, gTop + 132, 1920);
  const hName = box(el('div', 'nm hero center', hero), 960 - HW / 2, nameTop, HW);
  hName.style.fontSize = hf.size + 'px'; hName.style.lineHeight = 1.22; setWords(hName, K.name);
  if (hf.lines === 1) hName.style.whiteSpace = 'nowrap';
  hName.dataset.fit = hf.size + 'px×' + hf.lines;
  const hSub = box(el('div', 'hsub center', hero, 'فارس حلقة ' + HN), 0, nameTop + nameH + 40, 1920);
  hSub.style.fontSize = fit(hSub.textContent, { max: 52, min1: 40, max2: 40, min: 40, weight: 500, width: 1500, lines: 1 }).size + 'px';

  // ب2: إن اختلفت السطور، يُبنى بطل ثانٍ بسطور البطاقة (بمقاس 110) ويُبدَّل معه في موضع البطل (2350→2600) قبل الانتقال.
  const same = hf.lines === kf.fit.lines;
  let flyer = hName, flySize = hf.size;
  if (!same) {
    const HW2 = Math.min(1600, Math.round((nameW - 24) * 110 / kf.fit.size));
    const hn2 = box(el('div', 'nm hero center', hero), 960 - HW2 / 2, 0, HW2);
    hn2.style.fontSize = '110px'; hn2.style.lineHeight = 1.22; hn2.style.whiteSpace = 'normal'; setWords(hn2, K.name);
    const h2 = kf.fit.lines * 110 * 1.22; hn2.style.top = (nameCY - h2 / 2) + 'px';
    track(sc, hName, [{ t: B2 + 120, o: 0, s: 1.12, e: EASE_OUT }, { t: B2 + 280, o: 1, s: 1.03, e: EASE_OUT }, { t: B2 + 400, o: 1, s: .975, e: EASE_INOUT }, { t: B2 + 540, o: 1, s: 1 }, { t: B3 - 250, o: 1, e: EASE_INOUT }, { t: B3, o: 0 }]);
    flyer = hn2; flySize = 110; sc.probe2 = hn2;
  }
  // ف4: انتقال الاسم وحده إلى مكانه (350ms) ثم تظهر البطاقة حوله بالشفافية فقط.
  const a = rel(flyer), z = rel(kn);
  const sFly = kf.fit.size / flySize;
  const fx = z.cx - a.cx, fy = z.cy - a.cy, LAND = B3 + 350;
  const OUT0 = same ? B3 : B3 - 450;   // ب2: مع تبديل السطور تخرج العبارة والدرع والسطر السفلي أولاً
  track(sc, hShield, [{ t: B2, o: 0, s: .7 }, { t: B2 + 300, o: 1, s: 1, e: EASE_OUT }, { t: OUT0, o: 1, s: 1, e: EASE_IN }, { t: OUT0 + 220, o: 0, s: .9, y: -20 }]);
  track(sc, hLabel, [{ t: B2 + 80, o: 0, y: 14 }, { t: B2 + 380, o: 1, y: 0, e: EASE_OUT }, { t: OUT0, o: 1, y: 0, e: EASE_IN }, { t: OUT0 + 220, o: 0, y: -14 }]);
  track(sc, hSub, [{ t: RV + 1200, o: 0, y: 12 }, { t: RV + 1600, o: 1, y: 0, e: EASE_OUT }, { t: OUT0, o: 1, y: 0, e: EASE_IN }, { t: OUT0 + 200, o: 0, y: 14 }]);
  const nameKeys = same ? [{ t: B2 + 120, o: 0, s: 1.12, e: EASE_OUT }, { t: B2 + 280, o: 1, s: 1.03, e: EASE_OUT }, { t: B2 + 400, o: 1, s: .975, e: EASE_INOUT }, { t: B2 + 540, o: 1, s: 1 },
    { t: B3, o: 1, s: 1, e: EASE_INOUT }, { t: LAND, o: 1, x: fx, y: fy, s: sFly }]
    : [{ t: B3 - 250, o: 0, s: 1, e: EASE_INOUT }, { t: B3, o: 1, s: 1, e: EASE_INOUT }, { t: LAND, o: 1, x: fx, y: fy, s: sFly }];
  // الاسم الطائر يبقى فوق البطاقة حتى تكتمل عتمتها (B3+650)، ثم يُسلَّم لاسم البطاقة في الموضع نفسه.
  const SWAP = B3 + 650;
  nameKeys.push({ t: SWAP, o: 1, x: fx, y: fy, s: sFly }, { t: SWAP + 1, o: 0, x: fx, y: fy, s: sFly }); track(sc, kn, [{ t: SWAP, o: 0 }, { t: SWAP + 1, o: 1 }]);
  track(sc, flyer, nameKeys);
  for (const node of [kShield, kLabel]) track(sc, node, [{ t: B3 + 600, o: 0, y: 10 }, { t: B3 + 900, o: 1, y: 0, e: EASE_OUT }]);
  track(sc, kc, [{ t: LAND, o: 0 }, { t: B3 + 650, o: 1, e: EASE_OUT }]);
  track(sc, divider, [{ t: B3 + 700, o: 0 }, { t: B3 + 1000, o: 1 }]);
  track(sc, ring, [{ t: B3 + 500, o: 0, s: 1.02 }, { t: B3 + 800, o: 1, s: 1, e: EASE_OUT }]);
  track(sc, medal, [{ t: B3 + 700, o: 0, s: .8 }, { t: B3 + 1050, o: 1, s: 1, e: EASE_OUT }]);
  track(sc, pl, [{ t: B3 + 1000, o: 0, y: 12 }, { t: B3 + 1300, o: 1, y: 0, e: EASE_OUT }]);
  track(sc, kd, [{ t: B3 + 1100, o: 0, y: 14 }, { t: B3 + 1400, o: 1, y: 0, e: EASE_OUT }]);
  oCards.forEach((w, j) => track(sc, w, [{ t: B3 + 1400 + j * 200, o: 0, y: 20 }, { t: B3 + 1800 + j * 200, o: 1, y: 0, e: EASE_SOFT }]));
  ringGleam(sc, ring, KW + 28, T.stand + 1200, 8000);
  // whoosh صاعد من بداية انتفاخ الضوء (RV) ينتهي بضربة ناعمة لحظة هبوط الاسم (نهاية الارتداد: 98% من مقطع B2+400 → B2+540)
  { const tHit = reach(B2 + 400, B2 + 540, EASE_INOUT);
    sound(sc, 'hero', 'hero name', tHit, { node: hName, prop: 'scale', mode: 'reach', from: B2 + 400, to: B2 + 540 }, (tHit - RV) / 1000); }
  // ل17: العدّاد يعدّ بأعداد صحيحة ثم يثبت على الكسر في آخر إطار
  const c0 = B3 + 750, c1 = B3 + 2000, target = K.weekPointsTenths / 10;
  sc.tickers.push(t => {
    const p = Math.max(0, Math.min(1, (t - c0) / (c1 - c0))), e = 1 - Math.pow(1 - p, 3);
    const txt = p >= 1 ? finalTxt : String(Math.floor(target * e));
    if (val.textContent !== txt) val.textContent = txt;
  });

  // البانر: يعتم في الضربة 1، يتبدّل نصه وهو معتم، ويعود بالجواب.
  // ع1: السؤال يدخل وسط الكادر بمقاس headline (البانر كله مكبّر 96/مقاس النص)، كلمة كلمة، ثم يصعد العنصر نفسه.
  const qDown = 540 - (BY + BH / 2), QS = Math.min(1.4, 96 / bq.size);
  track(sc, q, [{ t: 0, o: 0, y: qDown, s: QS * .96 }, { t: 300, o: 1, y: qDown, s: QS, e: EASE_OUT }, { t: T.cards, o: 1, y: qDown, s: QS, e: EASE_INOUT }, { t: T.cards + 700, o: 1, y: 0, s: 1 },
    { t: RV, o: 1, y: 0, s: 1, e: EASE_OUT }, { t: RV + 300, o: 0, y: 0, s: 1 }, { t: B3 + 200, o: 0, y: 0, s: 1, e: EASE_OUT }, { t: B3 + 600, o: 1, y: 0, s: 1 }]);
  wordsIn(sc, bq.spans, 250, 120);
  track(sc, bq.node, [{ t: RV + 380, o: 1 }, { t: RV + 400, o: 0 }]);
  track(sc, ba.node, [{ t: RV + 380, o: 0 }, { t: RV + 400, o: 1 }]);
  track(sc, tl, [{ t: T.cards + 700, o: 0, y: 12 }, { t: T.cards + 1000, o: 1, y: 0, e: EASE_OUT }]);

  sc.layoutCheck = { award: award ? award.name : null, plaqueMode: plq ? plq.p.dataset.mode : null, plaqueBase: plq ? AW_H : null, plaqueStep: awStep, plaqueLogoH: plq ? plq.logoH : null, othersW: hasOthers ? othersW : null, standSqueeze: squeeze.join(' ') || null, standOver: Math.max(0, Math.round(over)), knightFit: kn.dataset.fit, heroFit: hName.dataset.fit, sameLines: same, stop, knightIndex: k, points: finalTxt, pointsFont: vf.size };
  sc.probe = { hName, kn, kc, divider }; if (sc.probe2) sc.probe.hName2 = sc.probe2;
  sc.chrome = { date: true };
  return sc;
}

/* ر6 + ل1: الختام — مقاس واحد للأسماء، دخول واحداً واحداً، ثم لحظة ختام (موجة وأشعة وقصاصات)، ثم سكون. سطر المعلم مكان النقاط. */
function buildFinale() {
  const sc = newScene('finale'); const R = sc.root;
  const hs = P().halaqas, n = hs.length;
  // د3-3: البطاقات صعدت من 350 إلى 300 ليتسع شريط الداعمين أسفلها (المقاسات كما هي؛ الإطار يبقى تحت حرم الشعار 284)
  // ت3: البطاقات أقصر 16 من أسفلها (544 بدل 560) لتصير الفجوة عن الشريط 32
  const W = n >= 3 ? 500 : 600, G = 56, H = 544, Y = 300, rowW = n * W + (n - 1) * G, right = 960 + rowW / 2;
  // م2: بعد أن صارت النجمة مكان الدرع في البطاقات، حُذف باترن المعينات من الختام ليبقى في اللقطة شكلان فقط (البانر والنجمة).
  const bm = beam(sc, 960, 1700, 1000);
  track(sc, bm, [{ t: 0, o: 0 }, { t: 1200, o: 1, e: EASE_OUT }]);
  const t0s = hs.map((_, j) => 900 + j * 650), lastIn = t0s[n - 1] + 600, MOMENT = lastIn + 200;
  const settle = MOMENT + 4200;
  motes(sc, 404, 26, settle - 1400, 1200);
  const halo = box(el('div', 'halo gold', R), 60, Y + H / 2 - 560, 1800, 1120);
  track(sc, halo, [{ t: 600, o: 0 }, { t: 2200, o: .9, e: EASE_OUT }]);
  rays(sc, 960, Y + H / 2, 2200, MOMENT, settle - 300, .7);
  wave(sc, 960, Y + H / 2, 1900, MOMENT);
  // البطاقات مكتملة الظهور قبل اللحظة وفوق اللوحة، فالقصاصات تمر خلفها؛ والبانر منطقة محرّمة.
  // د3-3: شريط الداعمين أسفل بطاقات الفرسان (شعار 90)، يدخل بالشفافية بعد آخر بطاقة؛ يُبنى هنا ويُرفع فوق القصاصات والأشعة والموجة.
  const strip = sponsorStrip(R, { top: Y + H + 14 + 32, H: 90, pv: 13, ring: true, minH: 90, label: 40, text: 40, maxW: Math.max(rowW, 1440), where: 'finale' });
  confetti(sc, MOMENT + 50, 4000, 4242 + (S.period === 'maghrib' ? 7 : 0), 240, { sideFrac: .6, power: 1.05, topDelay: 100, zones: [{ x: 420, y: 94, w: 1080, h: 132 }, stripZone(strip, 0, 1e9)].filter(Boolean) });
  const b = banner(R, 420, 100, 1080, 120);
  const bt = bannerText(b, 'فرسان الأسبوع — ' + P().stageName, 1080);
  track(sc, b, [{ t: 200, o: 0, y: 20 }, { t: 600, o: 1, y: 0, e: EASE_OUT }]);
  wordsIn(sc, bt.spans, 400, 120);
  // سطر المعلم أسفل البطاقة (36، حتى 3 أسطر)، والأسماء بمقاس واحد في المساحة بين سطر الحلقة وسطر المعلم.
  const NW = W - 64;
  const linesAt = (txt, sz, wt) => { if (units(txt).some(u => lineWidth(u, sz, wt) > NW)) return 99; mBlock.style.width = NW + 'px'; mBlock.style.fontSize = sz + 'px'; mBlock.style.fontWeight = wt || 700; mBlock.style.lineHeight = 1.3;
    mBlock.textContent = ''; units(txt).forEach((u, i) => { if (i) mBlock.appendChild(document.createTextNode(' ')); el('span', 'w', mBlock, u); }); return Math.round(mBlock.offsetHeight / (sz * 1.3)); };
  const tLines = Math.max(...hs.map(h => linesAt(teacherLine(h), 36, 500)));
  const teacherH = tLines * 36 * 1.3, teacherTop = H - 36 - teacherH;
  const hlLines = Math.max(...hs.map(h => linesAt('حلقة ' + halaqaOf(h), 36, 500) > 1 ? 2 : 1));
  const NAME0 = 124 + hlLines * 36 * 1.3 + (hlLines > 1 ? 40 : 24), AREA = teacherTop - 16 - NAME0;
  const names = hs.map(h => h.candidates[h.knight].name);
  let common = 52, maxLines = 3;
  outer: for (const LMAX of [2, 3]) for (let sz = 72; sz >= 52; sz -= 2) { const ls = names.map(nm => linesAt(nm, sz)); if (Math.max(...ls) <= LMAX && Math.max(...ls) * sz * 1.3 <= AREA) { common = sz; maxLines = Math.max(...ls); break outer; } }
  const nameTop = NAME0 + (AREA - maxLines * common * 1.3) / 2;
  sc.layoutCheck = { finaleNameSize: common, teacherLines: tLines };
  hs.forEach((h, j) => {
    const x = right - (j + 1) * W - j * G;
    const ring = box(el('div', 'ring', R), x - 14, Y - 14, W + 28, H + 28);
    const c = box(el('div', 'abs', R), x, Y, W, H);
    el('div', 'card-fill', c);
    box(star8(c, 'gold', 72), W / 2 - 36, 40, 72, 72);   // م2: نجمة ذهبية رسمية 72 مكان الدرع
    const hl = box(el('div', 'fhal center', c, 'حلقة ' + halaqaOf(h)), 32, 124, W - 64);
    const hlf = fit(hl.textContent, { max: 40, min1: 36, max2: 36, min: 36, weight: 500, width: W - 64, lines: 2 });
    hl.style.fontSize = hlf.size + 'px'; if (hlf.lines > 1) { hl.style.whiteSpace = 'normal'; hl.style.textWrap = 'balance'; }
    const nm = box(el('div', 'nm', c), 32, nameTop, W - 64);
    nm.style.fontSize = common + 'px'; nm.style.whiteSpace = 'normal'; setWords(nm, names[j]); nm.dataset.fit = common + 'px';
    const tch = box(el('div', 'fteacher center', c, teacherLine(h)), 32, teacherTop, W - 64);
    const t0 = t0s[j];
    track(sc, c, [{ t: t0, o: 0, y: 50, s: .94 }, { t: t0 + 600, o: 1, y: 0, s: 1, e: EASE_OUT }]);
    track(sc, ring, [{ t: t0 + 300, o: 0, y: 50, s: 1.02 }, { t: t0 + 800, o: 1, y: 0, s: 1, e: EASE_OUT }]);
    ringGleam(sc, ring, W + 28, settle + 600 + j * 700, 9000);
    // مؤثر هادئ واحد لكل بطاقة: يبلغ ذروته لحظة استقرارها (98% من دخولها t0 → t0+600، والمقطع خطّي)
    sound(sc, 'soft', 'finale card ' + (j + 1), reach(t0, t0 + 600, 'linear'), { node: c, prop: 'y', mode: 'reach', from: t0, to: t0 + 600 });
  });
  if (strip) { R.appendChild(strip.row); track(sc, strip.row, [{ t: lastIn, o: 0 }, { t: lastIn + 400, o: 1 }]); }
  sc.strip = strip;
  sc.phases = { finale: 0, moment: MOMENT, hold: settle }; sc.holdFrom = 0;
  sc.chrome = { date: true };
  return sc;
}
function build(name) {
  if (name === 'waiting') return buildWaiting();
  if (name === 'opening') return buildOpening();
  if (name === 'finale') return buildFinale();
  return buildHalaqa(Number(name.slice(1)));
}

/* ---------- التشغيل في المنتج: tv.js تطلب المشهد، والمحرّك يجهّز الخط والصور ثم يبنيه ويحرّكه ---------- */
const LOGO = document.getElementById('revealLogo'), DATE = document.getElementById('revealWeekDate');
let looping = false, wanted = null, fontsReady = null;
function now() { return S.scene ? S.scene.clock.currentTime : 0; }
function frame() {
  const sc = S.scene;
  if (!sc) { looping = false; return; }
  if (!S.frozen) { const t = now(); sc.tickers.forEach(f => f(t)); }
  requestAnimationFrame(frame);
}
function show(name, at, shown) {
  const old = S.scene;
  if (old && old.logoAnim) old.logoAnim.cancel();   // ص1: حركة شعار الركن خاصة بالافتتاح
  cancelSounds();                                   // م3: الإعادة وتغيّر المشهد تلغي المؤثرات المجدولة
  const sc = build(name);
  sc.name = name; S.scene = sc;
  DATE.textContent = D.weekLabel || '';
  DATE.classList.toggle('on', !!(sc.chrome && sc.chrome.date));
  LOGO.classList.add('on');
  if (old) {
    old.root.style.zIndex = 3;
    const a = old.root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
    a.onfinish = () => old.root.remove();
  }
  // م1: المشهد يبدأ دائماً من ساعة صفر؛ وحين يُرسم أول إطار فعلاً (ready) تُبلَّغ آلة الحالات لحظةَ بدئه الحقيقية،
  // فتعدّ الوقوف منها (تأخر البناء أو أول إطار لا يجعل «التالي» يُقبل قبل الوقوف المرئي).
  if (shown) sc.clock.ready.then(() => { if (S.scene === sc) shown(Date.now() - (sc.clock.currentTime || 0)); });
  scheduleScene(sc);
  if (!looping) { looping = true; requestAnimationFrame(frame); }
  return sc;
}
function hide() {
  wanted = null; cancelSounds();
  const sc = S.scene; S.scene = null;
  if (sc) { if (sc.logoAnim) sc.logoAnim.cancel(); sc.root.remove(); }
  LOGO.classList.remove('on'); DATE.classList.remove('on');
}
// خط الهوية لقسم الإعلان وحده، يُضاف عند أول عرض (لا عند فتح الشاشة).
function fonts() {
  if (!fontsReady) {
    const faces = [['Regular', '400'], ['Medium', '500'], ['Bold', '700']].map(([file, weight]) =>
      new FontFace('Plex Arabic', "url('assets/fonts/IBMPlexSansArabic-" + file + ".ttf') format('truetype')", { weight, display: 'block' }));
    faces.forEach(f => document.fonts.add(f));
    fontsReady = Promise.all(faces.map(f => f.load().catch(() => null)));
  }
  return fontsReady;
}
const SHAPES = ['assets/shapes/star8-green.svg', 'assets/shapes/star8-gold.svg', 'assets/shapes/banner-green.svg',
  'assets/brand/afdalkom-symbol-white.png', 'assets/brand/afdalkom-logo-vertical-white.png'];
function decode(src) { const im = new Image(); im.src = src; return im.decode().then(() => im, () => null); }
// د1: الشعارات تُحمَّل قبل المشهد وتُقرأ نسبتها من الملف نفسه؛ الشعار الذي لا يُحمَّل يُعرض اسم داعمه نصاً.
function prepare(data) {
  const logos = (data.sponsors || []).concat((data.halaqas || []).map(h => h.sponsor)).filter(s => s && s.logo && !(s.logo in LOGO_ASPECT));
  return Promise.all([fonts(), ...SHAPES.map(decode), ...logos.map(s => decode(s.logo).then(im => {
    LOGO_ASPECT[s.logo] = im && im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 0;
  }))]);
}
function request(key, data, name, at, shown) {
  if (wanted && wanted.key === key) return;
  const w = wanted = { key };
  prepare(data).then(() => {
    if (wanted !== w) return;
    D = data; S.period = data.period || S.period; S.sound = !!data.sound;
    show(name, at, shown);
  });
}
return {
  // شريحة «ترقبوا» في الدوران: مشهد الترقّب بالنجمة و«؟» واسم المرحلة وتاريخ الأسبوع، بلا أي اسم.
  teaser(info) { request('teaser|' + info.stageName + '|' + info.weekLabel, { stageName: info.stageName, weekLabel: info.weekLabel, sponsors: [], halaqas: [] }, 'waiting', null); },
  // مشهد من الإعلان (opening، h0…، finale) بدأ عند at بساعة tv.js.
  scene(payload, name, at, shown) { request(payload.id + '|' + name + '|' + at, payload, name, at, shown); },
  hide,
  current: () => S.scene
};
})();
