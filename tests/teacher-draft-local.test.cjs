// بطاقة «ي» مسودة المعلم — اختبار القبول ق1–ق11، وق15–ق16 (جولة الإصلاح 1)، وق7 المعدَّل وق17–ق20 (جولة الإصلاح 2، البطاقة §8)، 2026-11-29.
// المرجع: D:\المهره\notes\features\accounts\teacher-draft-card.md (§3 المواصفة، §4 أمثلة القبول).
// الطريقة: Playwright فوق tests/helpers/teacher-ui-harness.cjs (index.html + الملفات الثلاثة الحقيقية + فايربيس وهمي) على 390×844.
// المفتاح المحلي كما سمّته البطاقة: almahra_teacher_draft_v1 = { teacherId, seasonId, day, students: { "<id>:<sid>": مسودة } }.
// كل اختبار سلبي (ق5، ق6، ق8) يبدأ بضابط إيجابي (المسودة ظاهرة أولاً) حتى لا يخضرّ بلا ميزة.
// ق9 يقارن نافذة المشرف ببصمة ADMIN_REF نفسها في tests/teacher-r2-accordion-local.test.cjs (الحالتان open-1 وnewonly-1، ADMIN_RUN حرفياً).
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const H = require('./helpers/teacher-ui-harness.cjs');

const TODAY = H.TODAY;
const YESTERDAY = '2026-11-21';
const KEY = 'almahra_teacher_draft_v1';
const S = id => 'programs/general/seasons/s1/students/' + id;
const KINDS = ['new', 'review', 'behavior'];
const SEL = { sec: k => `#generalQuickSection [data-sec="${k}"]`, toggle: '.tch-acc-toggle', confirm: '.tch-confirm', body: '.tch-acc-body', sheet: '.tch-sheet' };
// ألوان العلامة المقبولة للنص (DESIGN.md §1): --green-700/800/900 و--gold-900.
const BRAND_INK = ['rgb(18, 92, 47)', 'rgb(14, 74, 38)', 'rgb(12, 63, 32)', 'rgb(107, 83, 8)'];
let browser;
before(async () => {
    const playwright = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.USERPROFILE,
        '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
    browser = await playwright.chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
});
after(async () => { await browser?.close(); });

// ===== البذرة كما في teacher-r2-accordion (يوم سابق لأحمد، نقاطه 30) =====
const PAST = { '2026-11-19': { attended: true, hijri: 'وهمي', entries: { p1: { kind: 'new', grade: 'excellent', mult: 3, points: 20, spec: { from: [2, 1], to: [2, 5] }, rep: 1, at: 1, by: 'admin-uid', heardBy: 't1' } } } };
function LIST(mods = {}) {
    const l = H.students();
    l[1].history = JSON.parse(JSON.stringify(PAST));
    for (const [id, extra] of Object.entries(mods)) Object.assign(l[id], extra);
    return l;
}

// ===== أدوات =====
const norm = s => String(s || '').replace(/\s+/g, ' ').trim();
const bare = s => norm(s).replace(/[\u064B-\u0652\u0670]/g, '');
async function diagnose(h) {
    const st = await h.page.evaluate(() => ({ modal: document.getElementById('smartModal')?.classList.contains('flex'), draft: localStorage.getItem('almahra_teacher_draft_v1') })).catch(e => ({ evalError: e.message }));
    const log = await h.fbLog().catch(() => []);
    return `الحال=${JSON.stringify(st)} أخطاء الصفحة=${JSON.stringify(h.errors.slice(0, 3))} آخر عمليات السحابة=${log.slice(-4).map(l => l.op + ':' + (l.path || (l.writes || []).map(w => w.type + ' ' + w.path).join(',')) + (l.result ? '=' + l.result : '')).join(' | ')}`;
}
async function waitFor(h, selector, what, timeout = 6000) {
    try { await h.page.locator(selector).first().waitFor({ state: 'attached', timeout }); }
    catch { assert.fail(`${what}: العنصر ${selector} غير موجود. ${await diagnose(h)}`); }
}
async function teacherPage({ mods = {} } = {}) {
    let h;
    try { h = await H.openPage(browser, { user: H.TEACHER_USER, seed: { teacherUser: true, list: LIST(mods) } }); }
    catch (_) { h = await H.openPage(browser, { user: H.TEACHER_USER, seed: { teacherUser: true, list: LIST(mods) } }); }
    await waitFor(h, '#teacherHome', 'صفحة المعلم لم تُفتح', 8000);
    await waitFor(h, '.teacher-card[data-id="1"]', 'بطاقة أحمد لم تُرسم', 8000);
    return h;
}
async function reloadTeacher(h) {
    await h.page.reload({ waitUntil: 'load' });
    await waitFor(h, '#teacherHome', 'صفحة المعلم لم تُفتح بعد إعادة التحميل', 8000);
    await waitFor(h, '.teacher-card[data-id="1"]', 'بطاقة أحمد لم تُرسم بعد إعادة التحميل', 8000);
}
async function adminPage(mods = {}) {
    const h = await H.openPage(browser, { user: H.ADMIN_USER, seed: { list: LIST(mods) } });
    await h.page.waitForFunction(() => window.almahraPrograms?.getCurrentProgramId?.() === 'general' && window.almahraData?.isReady?.(), null, { timeout: 8000 });
    await h.page.locator('#loadingOverlay').waitFor({ state: 'hidden' }).catch(() => {});
    return h;
}
async function openAch(h, id) {
    await waitFor(h, `.teacher-card[data-id="${id}"] [data-a=ach]`, `زر «الإنجاز» لبطاقة ${id}`);
    await h.page.locator(`.teacher-card[data-id="${id}"] [data-a=ach]`).click();
    await h.page.locator('#smartModal').waitFor({ state: 'visible' });
    await waitFor(h, SEL.sec('new'), 'أقسام النافذة الثلاثة: قسم الجديد', 3000);
    await h.page.waitForTimeout(80);
}
async function setField(page, id, value) {
    const ok = await page.evaluate(([id, value]) => {
        const el = document.getElementById(id); if (!el) return false;
        el.value = String(value); ['input', 'change'].forEach(t => el.dispatchEvent(new Event(t, { bubbles: true }))); return true;
    }, [id, value]);
    assert.ok(ok, `الحقل #${id} غير موجود`);
}
async function grade(page, kind, name) {
    const b = page.locator(`#quick_${kind}_grades button`).filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) }).first();
    assert.ok(await b.count(), `زر التقدير «${name}» غير موجود في #quick_${kind}_grades`);
    await b.click();
}
async function secState(page) {
    return page.evaluate(KINDS => Object.fromEntries(KINDS.map(k => {
        const s = document.querySelector(`#generalQuickSection [data-sec="${k}"]`);
        if (!s) return [k, null];
        const t = s.querySelector('.tch-acc-toggle'), c = s.querySelector('.tch-confirm'), b = s.querySelector('.tch-acc-body');
        return [k, { expanded: t?.getAttribute('aria-expanded') === 'true', bodyVisible: !!b && b.getClientRects().length > 0,
            confirmed: c?.getAttribute('aria-pressed') === 'true' && (c.innerText || '').replace(/[\u064B-\u0652\u0670]/g, '').trim().startsWith('مؤكد'),
            text: (s.innerText || '').replace(/\s+/g, ' ').trim() }];
    })), KINDS);
}
const openOf = st => KINDS.filter(k => st[k]?.expanded && st[k]?.bodyVisible);
const confirmedOf = st => KINDS.filter(k => st[k]?.confirmed);
async function openSec(page, k) {
    const st = await secState(page);
    if (!st[k].expanded) await page.locator(SEL.sec(k) + ' ' + SEL.toggle).click();
}
async function confirmSec(page, k) { await page.locator(SEL.sec(k) + ' ' + SEL.confirm).click(); await page.waitForTimeout(80); }
async function fillNew(page, toAyah = 10, g = 'ممتاز') { await openSec(page, 'new'); await setField(page, 'quick_new_toAyah', toAyah); if (g) await grade(page, 'new', g); }
async function fillReview(page, g = 'جيد') {
    await openSec(page, 'review');
    for (const [id, v] of [['quick_review_fromSurah', 1], ['quick_review_fromAyah', 1], ['quick_review_toSurah', 1], ['quick_review_toAyah', 7]]) await setField(page, id, v);
    if (g) await grade(page, 'review', g);
}
async function back(h) {
    await h.page.locator('#generalQuickSection button[aria-label="رجوع"]').filter({ visible: true }).first().click();
    await h.page.waitForFunction(() => !document.getElementById('smartModal')?.classList.contains('flex'), null, { timeout: 3000 })
        .catch(async () => assert.fail(`«رجوع» لم يغلق النافذة. ${await diagnose(h)}`));
    await h.page.waitForTimeout(150);
}
async function pressSave(page) { await page.locator('#generalQuickSaveBtn').click(); await page.waitForTimeout(400); }
async function waitToast(h, name) {
    await h.page.locator('#teacherToast').filter({ hasText: 'حُفظ ل' + name }).waitFor({ state: 'visible', timeout: 4000 })
        .catch(async () => assert.fail(`«حُفظ ل${name}» لم تظهر. ${await diagnose(h)}`));
}
async function sheets(page) {
    return page.evaluate(sel => [...document.querySelectorAll(sel)].filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
        .map(e => ({ text: e.innerText.replace(/\s+/g, ' ').trim(), buttons: [...e.querySelectorAll('button')].filter(b => b.getClientRects().length).map(b => b.innerText.replace(/\s+/g, ' ').trim()) })), SEL.sheet);
}
async function sheetButton(page, label) {
    const b = page.locator(SEL.sheet).locator('button').filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }).filter({ visible: true }).first();
    assert.ok(await b.count(), `لا زر «${label}» في ورقة ظاهرة. الأوراق: ${JSON.stringify(await sheets(page))}`);
    await b.click();
}
const store = page => page.evaluate(k => { const v = localStorage.getItem(k); return v === null ? null : JSON.parse(v); }, KEY);
const draftOf = async (page, id) => (await store(page))?.students?.[`${id}:sid-${id}`] || null;
const studentWrites = async h => (await h.fbLog()).filter(l => (l.writes || []).some(w => w.path.startsWith('programs/general/seasons/s1/students/')));
const okWrites = async (h, id) => (await h.fbLog()).filter(l => (l.writes || []).some(w => w.path === S(id)) && l.result === 'ok');
const mineToday = async (h, id) => Object.values((await h.doc(S(id)))?.history?.[TODAY]?.entries || {}).filter(e => e.by === 'teacher-uid');
// البطاقات التي فيها عنصر ظاهر نصّه «مسودة» وحده.
const DRAFT_CARDS = `[...document.querySelectorAll('#teacherStudentList .teacher-card[data-id]')].filter(c => [...c.querySelectorAll('*')].some(e => e.getClientRects().length && !e.children.length && e.textContent.trim() === 'مسودة')).map(c => Number(c.dataset.id)).sort((a, b) => a - b)`;
const draftCards = page => page.evaluate(DRAFT_CARDS);
async function waitDraftCards(h, ids, what) {
    const want = JSON.stringify([...ids].sort((a, b) => a - b));
    try { await h.page.waitForFunction(`JSON.stringify(${DRAFT_CARDS}) === '${want}'`, null, { timeout: 2500 }); }
    catch { assert.fail(`${what}: البطاقات بشارة «مسودة» ${JSON.stringify(await draftCards(h.page))}، المتوقع ${want}. ${await diagnose(h)}`); }
}
const badgeText = (page, id) => page.evaluate(id => (document.querySelector(`.teacher-card[data-id="${id}"] .tch-badge`)?.innerText || '').trim(), id);
const newValues = page => page.evaluate(() => ({ toSurah: document.getElementById('quick_new_toSurah')?.value, toAyah: document.getElementById('quick_new_toAyah')?.value,
    grade: [...document.querySelectorAll('#quick_new_grades button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.trim()).join('|') }));
const reviewValues = page => page.evaluate(() => ({ values: ['fromSurah', 'fromAyah', 'toSurah', 'toAyah'].map(f => document.getElementById('quick_review_' + f)?.value),
    grade: [...document.querySelectorAll('#quick_review_grades button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.textContent.trim()).join('|') }));
const checkedCriteria = page => page.evaluate(() => [...document.querySelectorAll('.crit-box')].filter(b => b.checked).map(b => b.dataset.cid).sort());
function normalizePatch(write) {
    const out = {};
    for (const [k, v] of Object.entries(write.data)) {
        const m = /^(history\.[^.]+\.entries\.)(.+)$/.exec(k);
        if (m && v && typeof v === 'object') { const { by, ...rest } = v; out[m[1] + rest.kind] = rest; }
        else out[k] = v;
    }
    return out;
}
// مسودة جديد مؤكَّد لأحمد ثم «رجوع» (الضابط الإيجابي المشترك).
async function draftNew(h, id = 1) {
    await openAch(h, id);
    await fillNew(h.page); await confirmSec(h.page, 'new');
    assert.deepEqual(confirmedOf(await secState(h.page)), ['new'], 'الشرط المسبق: الجديد مؤكَّد');
    await back(h);
}

// ===== جولة الإصلاح 2: نصّا السطرين حرفاً (البطاقة §8 ح3 وح7) =====
const LINE_START = 'تغيّر آخر محفوظ؛ أدخل الجديد من جديد';            // ح3: بداية الجديد تغيّرت والعدد نفسه ← داخل قسم الجديد
const LINE_COUNT = 'سُجّل للطالب بعد مسودتك فأُلغيت؛ أدخل ما بقي';   // ح7: عدد تسجيلات اليوم تغيّر ← أعلى الأقسام قبل قسم الجديد
// العنصر الظاهر الذي نصّه السطر وحده داخل النافذة: لونه وخلفيته، وهل هو داخل قسم الجديد، وهل يسبق قسم الجديد في الصفحة وفي الموضع.
const lineInfo = (page, text) => page.evaluate(want => {
    const strip = s => String(s || '').replace(/\s+/g, ' ').replace(/[ً-ْٰ]/g, '').trim();
    const hit = [...document.querySelectorAll('#generalQuickSection *')].filter(e => e.getClientRects().length && strip(e.innerText) === strip(want)).pop();
    if (!hit) return null;
    const sec = document.querySelector('#generalQuickSection [data-sec="new"]');
    return { color: getComputedStyle(hit).color, background: getComputedStyle(hit).backgroundColor, inNew: !!hit.closest('[data-sec="new"]'), inAnySec: !!hit.closest('[data-sec]'),
        beforeNew: !!sec && !!(hit.compareDocumentPosition(sec) & Node.DOCUMENT_POSITION_FOLLOWING), above: !!sec && hit.getBoundingClientRect().bottom <= sec.getBoundingClientRect().top + 0.5 };
}, text);

// ===== المشرف بلا تغيير: الحالتان ومرجعهما منقولة حرفياً من tests/teacher-r2-accordion-local.test.cjs =====
const ADMIN_STATES = {
    'open-1': { id: 1 },
    'newonly-1': { id: 1, newTo: 10, save: true }
};
const ADMIN_RUN = async st => {
    openSmartModal(st.id);
    await new Promise(r => setTimeout(r, 80));
    const set = (id, v) => { const el = document.getElementById(id); el.value = String(v); ['input', 'change'].forEach(t => el.dispatchEvent(new Event(t, { bubbles: true }))); };
    const grade = (k, name) => [...document.querySelectorAll('#quick_' + k + '_grades button')].find(b => b.textContent.trim() === name).click();
    if (st.newTo) { set('quick_new_toAyah', st.newTo); grade('new', 'ممتاز'); }
    if (st.review) { [['quick_review_fromSurah', 1], ['quick_review_fromAyah', 1], ['quick_review_toSurah', 1], ['quick_review_toAyah', 7]].forEach(([i, v]) => set(i, v)); grade('review', 'جيد'); }
    if (st.fulfill) fulfillGeneralCriteria();
    updateGeneralQuickPreview();
    if (st.save) { document.getElementById('generalQuickSaveBtn').click(); await new Promise(r => setTimeout(r, 300)); }
};
const ADMIN_REF = {
    "open-1": { sha: "09efbfb35fb3497170395b882ee66f517c5f2581be7c307fd1305240b7712ffb", len: 89530 },
    "newonly-1": { sha: "7f9ebd30b144ef25bcf9cbe721b1dd2b07f03ebbcda662eeb830a0788ec6b119", len: 89606 }
};

// =====================================================================================
test('ق1 جديد مؤكَّد ثم «رجوع» بلا حفظ: على بطاقة أحمد «مسودة» وحدها، لا كتابة في السحابة ولا نقاط ولا «سُجّل»؛ إعادة الفتح تعيد الجديد كما أُدخل «مؤكَّداً» والمفتوح المراجعة', async () => {
    const h = await teacherPage();
    try {
        const writes0 = (await studentWrites(h)).length;
        await draftNew(h);
        await waitDraftCards(h, [1], 'ق1 بعد «رجوع»');
        assert.equal((await studentWrites(h)).length, writes0, 'كتابة إلى وثيقة طالب قبل «حفظ»');
        assert.equal((await h.doc(S(1))).history?.[TODAY], undefined, 'سجل اليوم لأحمد كُتب قبل «حفظ»');
        assert.equal(bare(await badgeText(h.page, 1)), bare('لم يُسجَّل'), 'شارة أحمد ليست «لم يُسجَّل»');
        await openAch(h, 1);
        assert.equal(norm(await h.page.locator('#generalQuickWho').innerText()), 'نقاطه: 30', 'النقاط تغيّرت قبل «حفظ»');
        const st = await secState(h.page);
        assert.deepEqual(confirmedOf(st), ['new'], 'إعادة الفتح: الجديد وحده «مؤكَّد»');
        assert.deepEqual(openOf(st), ['review'], 'إعادة الفتح: المفتوح المراجعة');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '10', grade: 'ممتاز' }, 'قيم الجديد المسترجَعة');
        assert.deepEqual(h.errors, [], 'أخطاء صفحة');
    } finally { await h.close(); }
});

test('ق2 تكملة ق1: المراجعة ثم «تأكيد» ثم «حفظ» ← تسجيلان (جديد ومراجعة) بحمولة مطابقة للحفظ بلا مسودة، «حُفظ لأحمد»، الشارة «سُجّل · ممتاز» بلا «مسودة»، والمفتاح بلا أحمد', async () => {
    let withDraft, plain;
    const h = await teacherPage();
    try {
        await draftNew(h);
        await waitDraftCards(h, [1], 'ق2 الشرط المسبق');
        await openAch(h, 1);
        assert.deepEqual(confirmedOf(await secState(h.page)), ['new'], 'الشرط المسبق: الجديد مسترجَع مؤكَّداً');
        await fillReview(h.page); await confirmSec(h.page, 'review');
        await pressSave(h.page);
        await waitToast(h, 'أحمد');
        assert.deepEqual((await mineToday(h, 1)).map(e => e.kind).sort(), ['new', 'review'], 'المحفوظ ليس جديداً ومراجعة');
        const w = (await okWrites(h, 1)).filter(l => l.op === 'updateDoc');
        assert.equal(w.length, 1, 'عدد الكتابات');
        withDraft = w[0].writes[0];
        await waitDraftCards(h, [], 'ق2 بعد الحفظ');
        assert.equal(bare(await badgeText(h.page, 1)), bare('سُجّل · ممتاز'), 'شارة أحمد بعد الحفظ');
        assert.equal(await draftOf(h.page, 1), null, 'المفتاح ما زال يحوي أحمد بعد الحفظ');
    } finally { await h.close(); }
    const p = await teacherPage();
    try {
        await openAch(p, 1);
        await fillNew(p.page); await confirmSec(p.page, 'new');
        await fillReview(p.page); await confirmSec(p.page, 'review');
        await pressSave(p.page);
        await waitToast(p, 'أحمد');
        const w = (await okWrites(p, 1)).filter(l => l.op === 'updateDoc');
        assert.equal(w.length, 1, 'الشرط المسبق: الحفظ بلا مسودة لم يكتب');
        plain = w[0].writes[0];
    } finally { await p.close(); }
    assert.equal(JSON.stringify(normalizePatch(withDraft)), JSON.stringify(normalizePatch(plain)), 'حمولة الحفظ بعد المسودة ليست كحمولة الحفظ بلا مسودة');
});

test('ق3 بعد ق1 إعادة تحميل الصفحة (الجلسة نفسها): «مسودة» باقية على أحمد، والفتح يسترجع الجديد مؤكَّداً', async () => {
    const h = await teacherPage();
    try {
        await draftNew(h);
        await waitDraftCards(h, [1], 'ق3 قبل إعادة التحميل');
        await reloadTeacher(h);
        await waitDraftCards(h, [1], 'ق3 بعد إعادة التحميل');
        await openAch(h, 1);
        const st = await secState(h.page);
        assert.deepEqual([confirmedOf(st), openOf(st)], [['new'], ['review']], 'بعد إعادة التحميل: [المؤكَّد، المفتوح]');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '10', grade: 'ممتاز' }, 'قيم الجديد بعد إعادة التحميل');
    } finally { await h.close(); }
});

test('ق4 طالب آخر بلا مسودة (فهد) بعد مسودة أحمد يفتح نظيفاً كما ج4: الجديد مفتوح وحده، لا قسم مؤكَّد، لا معيار معلَّم ولا زر مضغوط، الجديد فارغ', async () => {
    const h = await teacherPage();
    try {
        await draftNew(h, 1);
        await openAch(h, 5);
        const st = await secState(h.page);
        assert.deepEqual(openOf(st), ['new'], 'فهد: المفتوح الجديد وحده');
        assert.deepEqual(confirmedOf(st), [], 'فهد: قسم مؤكَّد عند الفتح');
        assert.deepEqual(await checkedCriteria(h.page), [], 'فهد: معيار معلَّم');
        assert.deepEqual(await h.page.evaluate(() => [...document.querySelectorAll('[data-sec="behavior"] button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.innerText.trim())), [], 'فهد: زر مضغوط في السلوك');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '', grade: '' }, 'فهد: الجديد ليس فارغاً');
    } finally { await h.close(); }
});

test('ق5 مسودة بتاريخ أمس (المفتاح يُكتب مباشرة بيوم 2026-11-21): لا شارة، الفتح نظيف، والمفتاح مُسح', async () => {
    const h = await teacherPage();
    try {
        await draftNew(h);
        await waitDraftCards(h, [1], 'ق5 الضابط: مسودة اليوم ظاهرة');
        await h.page.evaluate(([k, day]) => { const s = JSON.parse(localStorage.getItem(k)); s.day = day; for (const d of Object.values(s.students)) d.day = day; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, YESTERDAY]);
        await reloadTeacher(h);
        await h.page.waitForTimeout(500);
        assert.deepEqual(await draftCards(h.page), [], 'مسودة الأمس ظاهرة');
        assert.equal(await store(h.page), null, 'مفتاح الأمس لم يُمسح');
        await openAch(h, 1);
        assert.deepEqual(confirmedOf(await secState(h.page)), [], 'مسودة الأمس استُرجعت');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '', grade: '' }, 'الجديد ليس فارغاً');
    } finally { await h.close(); }
});

test('ق6 معلم آخر على الجهاز نفسه (المفتاح مكتوب بـteacherId = t2): لا شارة ولا استرجاع، والمفتاح مُسح', async () => {
    const h = await teacherPage();
    try {
        await draftNew(h);
        await waitDraftCards(h, [1], 'ق6 الضابط: مسودة المعلم نفسه ظاهرة');
        await h.page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.teacherId = 't2'; for (const d of Object.values(s.students)) d.teacherId = 't2'; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
        await reloadTeacher(h);
        await h.page.waitForTimeout(500);
        assert.deepEqual(await draftCards(h.page), [], 'مسودة معلم آخر ظاهرة');
        assert.equal(await store(h.page), null, 'مفتاح معلم آخر لم يُمسح');
        await openAch(h, 1);
        assert.deepEqual(confirmedOf(await secState(h.page)), [], 'مسودة معلم آخر استُرجعت');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '', grade: '' }, 'الجديد ليس فارغاً');
    } finally { await h.close(); }
});

// جولة الإصلاح 2 (البطاقة §8 ح7، تحديث بقرار المدير): تسجيل من جهاز آخر = اختلاف عدد تسجيلات اليوم ← المسودة كلها تُهمَل وتُحذف (لا الجديد وحده كما كان)،
// والسطر الجديد أعلى الأقسام؛ وحالة البداية وحدها بالعدد نفسه انتقلت إلى ق19. الجزء (ب) يثبت السطر للمتوقف أيضاً («للمتوقف وغيره»).
test('ق7 مسودة جديد ومراجعة ثم تسجيل لأحمد من جهاز آخر (عدد تسجيلات اليوم تغيّر): لا يُسترجع الجديد ولا المراجعة، والمسودة تُحذف، ويظهر أعلى الأقسام قبل قسم الجديد «سُجّل للطالب بعد مسودتك فأُلغيت؛ أدخل ما بقي» بلون العلامة؛ وكذلك للمتوقف عن الجديد', async () => {
    const h = await teacherPage();
    try {
        // المراجعة النظيفة لأحمد قبل أي مسودة (الضابط لما يعنيه «لا استرجاع»).
        await openAch(h, 1);
        const cleanReview = await reviewValues(h.page);
        await back(h);
        await openAch(h, 1);
        await fillNew(h.page); await confirmSec(h.page, 'new');
        await fillReview(h.page); await confirmSec(h.page, 'review');
        assert.deepEqual(confirmedOf(await secState(h.page)), ['new', 'review'], 'الشرط المسبق: الجديد والمراجعة مؤكَّدان');
        await back(h);
        await waitDraftCards(h, [1], 'ق7 الضابط');
        await h.page.evaluate(([p, today, other]) => {
            const d = window.__fb.get(p);
            d.history[today] = { attended: true, hijri: 'وهمي', entries: { e_other_9: { kind: 'new', grade: 'good', spec: { from: [2, 6], to: [2, 8] }, rep: 1, points: 3, at: 1, by: other, heardBy: 't1' } } };
            window.__fb.set(p, d);
        }, [S(1), TODAY, H.OTHER_UID]);
        await h.page.waitForFunction(() => (document.querySelector('.teacher-card[data-id="1"]')?.innerText || '').includes('سُجّل'), null, { timeout: 3000 })
            .catch(async () => assert.fail(`الشرط المسبق: لقطة الجهاز الآخر لم تصل. ${await diagnose(h)}`));
        await openAch(h, 1);
        assert.deepEqual(await h.page.evaluate(() => generalQuickEntry.newStart), { surah: 2, ayah: 9 }, 'الشرط المسبق: بداية الجديد تحرّكت إلى البقرة 9');
        const st = await secState(h.page);
        assert.deepEqual(confirmedOf(st), [], 'المؤكَّد بعد تسجيل من جهاز آخر: لا شيء (المسودة كلها مُهمَلة)');
        assert.deepEqual(openOf(st), ['new'], 'المفتوح: الجديد كفتح نظيف');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '', grade: '' }, 'الجديد استُرجع رغم تغيّر عدد تسجيلات اليوم');
        assert.deepEqual(await reviewValues(h.page), cleanReview, 'المراجعة استُرجعت رغم تغيّر عدد تسجيلات اليوم');
        const line = await lineInfo(h.page, LINE_COUNT);
        assert.ok(line, `سطر «${LINE_COUNT}» غير ظاهر في النافذة: ${st.new.text.slice(0, 120)}`);
        assert.deepEqual([line.inAnySec, line.beforeNew, line.above], [false, true, true], `موضع السطر ليس أعلى الأقسام قبل قسم الجديد: ${JSON.stringify(line)}`);
        assert.ok(BRAND_INK.includes(line.color), `لون السطر ${line.color} ليس من ألوان العلامة`);
        assert.equal(await lineInfo(h.page, LINE_START), null, 'سطر «تغيّر آخر محفوظ؛ أدخل الجديد من جديد» ظهر مع اختلاف العدد');
        assert.equal(await draftOf(h.page, 1), null, `المسودة لم تُحذف كلها: ${JSON.stringify(await draftOf(h.page, 1))}`);
        assert.deepEqual(h.errors, [], 'أخطاء صفحة');
        await back(h);
        await waitDraftCards(h, [], 'ق7 بعد «رجوع»: شارة «مسودة» باقية');
        // (ب) المتوقف: مسودة فهد (جديد ومراجعة) ثم يصير متوقفاً ويُسجَّل له من جهاز آخر ← السطر نفسه، ولا قسم مؤكَّد، والمسودة محذوفة.
        await openAch(h, 5);
        await fillNew(h.page); await confirmSec(h.page, 'new');
        await fillReview(h.page); await confirmSec(h.page, 'review');
        await back(h);
        await waitDraftCards(h, [5], 'ق7(ب) الضابط');
        await h.page.evaluate(([p, today, other]) => {
            const d = window.__fb.get(p); d.newPaused = [{ reason: 'exam', from: '2026-11-18' }];
            d.history[today] = { attended: true, hijri: 'وهمي', entries: { e_other_8: { kind: 'review', grade: 'good', spec: { from: [1, 1], to: [1, 7] }, rep: 1, points: 2, at: 1, by: other, heardBy: 't1' } } };
            window.__fb.set(p, d);
        }, [S(5), TODAY, H.OTHER_UID]);
        await h.page.waitForFunction(() => { const t = document.querySelector('.teacher-card[data-id="5"]')?.innerText || ''; return t.includes('متوقف عن الجديد') && t.includes('سُجّل'); }, null, { timeout: 3000 })
            .catch(async () => assert.fail(`الشرط المسبق: لقطة التوقف والتسجيل لفهد لم تصل. ${await diagnose(h)}`));
        await openAch(h, 5);
        const p = await lineInfo(h.page, LINE_COUNT);
        assert.ok(p && !p.inAnySec && p.beforeNew, `سطر «${LINE_COUNT}» غائب للمتوقف أو في غير موضعه: ${JSON.stringify(p)}`);
        assert.deepEqual(confirmedOf(await secState(h.page)), [], 'المتوقف: قسم مؤكَّد من مسودة مُهمَلة');
        assert.equal(await draftOf(h.page, 5), null, 'المتوقف: المسودة لم تُحذف');
        assert.deepEqual(h.errors, [], 'أخطاء صفحة');
    } finally { await h.close(); }
});

test('ق8 إدخال بلا تأكيد ثم «رجوع»: لا مسودة ولا شارة؛ وإلغاء تأكيد القسم الوحيد ثم «رجوع»: المسودة تُحذف والشارة تختفي', async () => {
    const h = await teacherPage();
    try {
        await openAch(h, 1);
        await fillNew(h.page);
        assert.deepEqual(confirmedOf(await secState(h.page)), [], 'الشرط المسبق: لا قسم مؤكَّد');
        await back(h);
        await h.page.waitForTimeout(400);
        assert.deepEqual(await draftCards(h.page), [], 'شارة «مسودة» لإدخال غير مؤكَّد');
        assert.equal(await draftOf(h.page, 1), null, 'مسودة لإدخال غير مؤكَّد');
        await draftNew(h);
        await waitDraftCards(h, [1], 'ق8 الضابط: الجديد المؤكَّد مسودة');
        await openAch(h, 1);
        assert.deepEqual(confirmedOf(await secState(h.page)), ['new'], 'الشرط المسبق: الجديد مسترجَع مؤكَّداً');
        await confirmSec(h.page, 'new');
        assert.deepEqual(confirmedOf(await secState(h.page)), [], 'الضغط على «مؤكَّد» لم يلغِ التأكيد');
        await back(h);
        await waitDraftCards(h, [], 'ق8 بعد إلغاء التأكيد ثم «رجوع»');
        assert.equal(await draftOf(h.page, 1), null, 'المسودة لم تُحذف بعد إلغاء التأكيد');
    } finally { await h.close(); }
});

test('ق9 وضع المشرف: بصمة نافذته (open-1، newonly-1) كما ADMIN_REF، لا «مسودة» في صفحته، والمفتاح لا يُكتب أبداً بعد فتح وحفظ', async () => {
    for (const name of ['open-1', 'newonly-1']) {
        const a = await adminPage();
        try {
            await a.page.evaluate(ADMIN_RUN, ADMIN_STATES[name]);
            await a.page.waitForTimeout(300);
            const html = await a.page.evaluate(() => document.getElementById('smartModal').outerHTML);
            assert.deepEqual({ sha: crypto.createHash('sha256').update(html).digest('hex'), len: html.length }, ADMIN_REF[name], `المشرف تغيّر: HTML نافذته في «${name}»`);
            // newonly-1 يقف عند تذكير «لم تُدخل مراجعة» (كما في المرجع)؛ ضغطة ثانية تحفظ فعلاً بعد مقارنة البصمة.
            if (name === 'newonly-1') {
                await a.page.evaluate(async () => { document.getElementById('generalQuickSaveBtn').click(); await new Promise(r => setTimeout(r, 500)); });
                assert.equal((await okWrites(a, 1)).length, 1, 'الشرط المسبق: المشرف لم يحفظ');
            }
            assert.equal(await store(a.page), null, `المفتاح كُتب في وضع المشرف (${name})`);
            assert.deepEqual(await a.page.evaluate(() => [...document.querySelectorAll('body *')].filter(e => e.getClientRects().length && !e.children.length && e.textContent.trim() === 'مسودة').length), 0, 'شارة «مسودة» عند المشرف');
            assert.deepEqual(a.errors, [], 'أخطاء صفحة عند المشرف');
        } finally { await a.close(); }
    }
});

test('ق10 سلوك مؤكَّد في المسودة (معيار إيجابي + التحضير المنزلي) مع جديد مؤكَّد: بعد إعادة الفتح الخانتان معلَّمتان و«التحضير المنزلي» مضغوط والسلوك «مؤكَّد»', async () => {
    const h = await teacherPage();
    try {
        await openAch(h, 1);
        await fillNew(h.page); await confirmSec(h.page, 'new');
        await openSec(h.page, 'behavior');
        const cid = await h.page.evaluate(() => {
            const cb = [...document.querySelectorAll('#criteriaList .crit-box')].find(b => b.dataset.optin !== 'true' && Number(b.dataset.pts) > 0 && !b.disabled && !b.checked);
            if (!cb) return null; cb.click(); return cb.dataset.cid;
        });
        assert.ok(cid, 'الشرط المسبق: لا معيار إيجابي غير معلَّم');
        assert.ok(await h.page.evaluate(() => !!document.querySelector('.crit-box[data-cid="homeprep"]')), 'الشرط المسبق: لا معيار «التحضير المنزلي»');
        await h.page.locator('#quickDisciplineHome').click();
        await confirmSec(h.page, 'behavior');
        const want = [cid, 'homeprep'].sort();
        assert.deepEqual(await checkedCriteria(h.page), want, 'الشرط المسبق: الخانتان معلَّمتان قبل الإغلاق');
        assert.deepEqual(confirmedOf(await secState(h.page)), ['new', 'behavior'], 'الشرط المسبق: الجديد والسلوك مؤكَّدان');
        await back(h);
        await waitDraftCards(h, [1], 'ق10 بعد «رجوع»');
        await openAch(h, 1);
        assert.deepEqual(await checkedCriteria(h.page), want, 'خانات السلوك لم تُسترجع');
        assert.equal(await h.page.evaluate(() => document.getElementById('quickDisciplineHome')?.getAttribute('aria-pressed')), 'true', '«التحضير المنزلي» غير مضغوط');
        const st = await secState(h.page);
        assert.deepEqual([confirmedOf(st), openOf(st)], [['new', 'behavior'], ['review']], 'بعد الاسترجاع: [المؤكَّد، المفتوح]');
    } finally { await h.close(); }
});

test('ق11 حفظ يفشل (الوهمي يرفض الكتابة): ورقة «لم يُحفظ؛ أعد المحاولة» والمسودة باقية؛ «إعادة المحاولة» بنجاح تحذفها', async () => {
    const h = await teacherPage();
    try {
        await openAch(h, 1);
        await fillNew(h.page); await confirmSec(h.page, 'new');
        await fillReview(h.page); await confirmSec(h.page, 'review');
        await h.page.evaluate(() => { window.__fb.failWrites = { code: 'unavailable' }; });
        await pressSave(h.page);
        await h.page.waitForTimeout(600);
        assert.ok((await h.fbLog()).some(l => l.result === 'failed'), 'الشرط المسبق: لم تُحاول الكتابة');
        assert.ok((await sheets(h.page)).some(s => s.text.includes('لم يُحفظ؛ أعد المحاولة')), 'ورقة الفشل غير ظاهرة');
        const d = await draftOf(h.page, 1);
        assert.ok(d && d.new && d.review && d.confirmed?.new === true && d.confirmed?.review === true, `المسودة ليست باقية بعد الفشل: ${JSON.stringify(d)}`);
        await h.page.evaluate(() => { window.__fb.failWrites = null; });
        await sheetButton(h.page, 'إعادة المحاولة');
        await waitToast(h, 'أحمد');
        assert.deepEqual((await mineToday(h, 1)).map(e => e.kind).sort(), ['new', 'review'], 'إعادة المحاولة لم تحفظ');
        assert.equal(await draftOf(h.page, 1), null, 'المسودة باقية بعد نجاح إعادة المحاولة');
        await waitDraftCards(h, [], 'ق11 بعد النجاح');
    } finally { await h.close(); }
});

// ===== جولة الإصلاح 1 (البطاقة §7: ف1 وف3) =====
test('ق15 مسودة جديد ومراجعة ثم يصير أحمد متوقفاً عن الجديد (لقطة سحابية newPaused بلا to): الفتح بلا سطر «أعد إدخال الجديد»، الجديد معطّل كالمعتاد، المراجعة مسترجَعة مؤكَّدة، والمفتاح بلا جديد لأحمد', async () => {
    const h = await teacherPage();
    try {
        await openAch(h, 1);
        await fillNew(h.page); await confirmSec(h.page, 'new');
        await fillReview(h.page); await confirmSec(h.page, 'review');
        assert.deepEqual(confirmedOf(await secState(h.page)), ['new', 'review'], 'الشرط المسبق: الجديد والمراجعة مؤكَّدان');
        await back(h);
        await waitDraftCards(h, [1], 'ق15 الضابط');
        const before = await draftOf(h.page, 1);
        assert.ok(before?.new && before?.review, `الشرط المسبق: المسودة فيها جديد ومراجعة: ${JSON.stringify(before)}`);
        await h.page.evaluate(p => { const d = window.__fb.get(p); d.newPaused = [{ reason: 'exam', from: '2026-11-18' }]; window.__fb.set(p, d); }, S(1));
        await h.page.waitForFunction(() => (document.querySelector('.teacher-card[data-id="1"]')?.innerText || '').includes('متوقف عن الجديد'), null, { timeout: 3000 })
            .catch(async () => assert.fail(`الشرط المسبق: لقطة التوقف لم تصل. ${await diagnose(h)}`));
        await openAch(h, 1);
        assert.equal(await h.page.locator('#generalQuickSection .tch-draft-line').count(), 0, 'سطر «تغيّر آخر محفوظ للطالب؛ أعد إدخال الجديد» ظهر للمتوقف');
        const st = await secState(h.page);
        const newDisabled = await h.page.evaluate(sel => { const t = document.querySelector(sel + ' .tch-acc-toggle'); return !!t && (t.disabled || t.getAttribute('aria-disabled') === 'true'); }, SEL.sec('new'));
        assert.equal(newDisabled, true, 'قسم الجديد ليس معطّلاً للمتوقف');
        assert.equal(await h.page.locator(SEL.sec('new') + ' ' + SEL.confirm).count(), 0, 'زر «تأكيد» في جديد المتوقف');
        assert.ok(bare(st.new.text).includes(bare('متوقف عن الجديد')), `سطر المتوقف غائب عن قسم الجديد: «${st.new.text}»`);
        assert.deepEqual(confirmedOf(st), ['review'], 'المؤكَّد للمتوقف: المراجعة وحدها');
        assert.deepEqual(await reviewValues(h.page), { values: ['1', '1', '1', '7'], grade: 'جيد' }, 'المراجعة لم تُسترجع');
        const d = await draftOf(h.page, 1);
        assert.ok(d && !('new' in d) && d.review && d.confirmed?.new !== true, `جديد المسودة لم يُحذف للمتوقف: ${JSON.stringify(d)}`);
        assert.deepEqual(h.errors, [], 'أخطاء صفحة');
    } finally { await h.close(); }
});

test('ق16 مسودة مكتوبة يدوياً بقيم فاسدة (قيم الجديد نص لا مصفوفة، والتقدير كائن): الفتح نظيف بلا قسم مؤكَّد، بلا خطأ صفحة، والمفتاح بلا أحمد', async () => {
    const h = await teacherPage();
    try {
        await draftNew(h);
        await waitDraftCards(h, [1], 'ق16 الضابط: مسودة أحمد ظاهرة');
        await h.page.evaluate(([k, sid]) => { const s = JSON.parse(localStorage.getItem(k)); const d = s.students[sid];
            d.new.values = 'نص فاسد'; d.new.grade = { bad: 1 }; d.confirmed = { new: true, review: false, behavior: false }; localStorage.setItem(k, JSON.stringify(s)); }, [KEY, '1:sid-1']);
        assert.equal(typeof (await draftOf(h.page, 1))?.new?.values, 'string', 'الشرط المسبق: المسودة الفاسدة مكتوبة');
        await reloadTeacher(h);
        await openAch(h, 1);
        const st = await secState(h.page);
        assert.deepEqual(confirmedOf(st), [], 'قسم مؤكَّد من مسودة فاسدة');
        assert.deepEqual(openOf(st), ['new'], 'المفتوح بعد مسودة فاسدة: الجديد كفتح نظيف');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '', grade: '' }, 'الجديد ليس فارغاً بعد مسودة فاسدة');
        assert.equal(await h.page.locator('#generalQuickSection .tch-draft-line').count(), 0, 'سطر المسودة ظهر لمسودة فاسدة');
        assert.deepEqual(h.errors, [], 'أخطاء صفحة');
        assert.equal(await draftOf(h.page, 1), null, `المسودة الفاسدة باقية في المفتاح: ${JSON.stringify(await store(h.page))}`);
    } finally { await h.close(); }
});

// ===== جولة الإصلاح 2 (البطاقة §8: ح5 وح6 وح7) =====
// ق17 منسوخ من مسبار المراجع المستقل م1 (review-probe.test.cjs) بأدوات هذا الملف؛ ضابط إيجابي: أخضر على الكود، وأحمر تحت ط5 (الاسترجاع يتجاهل sid).
test('ق17 الرقم الفريد: مسودة لأحمد (1:sid-1) ثم يُحذف ويصير الرقم 1 طالباً آخر (sid-1b): لا شارة، لا استرجاع، والمفتاح بلا المسودة القديمة', async () => {
    const h = await teacherPage();
    try {
        await draftNew(h);
        await waitDraftCards(h, [1], 'ق17 الضابط: الشارة ظاهرة');
        await h.page.evaluate(p => { const d = window.__fb.get(p); d.sid = 'sid-1b'; d.name = 'طالب جديد'; window.__fb.set(p, d); }, S(1));
        await h.page.waitForFunction(() => (document.querySelector('.teacher-card[data-id="1"]')?.innerText || '').includes('طالب جديد'), null, { timeout: 3000 })
            .catch(async () => assert.fail(`الشرط المسبق: لقطة الطالب الجديد لم تصل. ${await diagnose(h)}`));
        await h.page.waitForTimeout(200);
        assert.deepEqual(await draftCards(h.page), [], 'شارة «مسودة» على الطالب الجديد بالرقم نفسه');
        await openAch(h, 1);
        const st = await secState(h.page);
        assert.deepEqual(confirmedOf(st), [], 'مسودة الطالب المحذوف استُرجعت للطالب الجديد');
        assert.deepEqual(openOf(st), ['new'], 'المفتوح: الجديد كفتح نظيف');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '', grade: '' }, 'قيم جديد الطالب المحذوف ظهرت');
        const keys = Object.keys((await store(h.page))?.students || {});
        assert.deepEqual(keys.filter(k => k.startsWith('1:')), [], `المفتاح ما زال يحوي مسودة للرقم 1: ${JSON.stringify(keys)}`);
        assert.deepEqual(h.errors, [], 'أخطاء صفحة');
    } finally { await h.close(); }
});

// ق18 ضابط الموسم (مثل ق6 بموسم مختلف): أخضر على الكود، ويُثبَت أحمر تحت طفرة «القراءة تتجاهل seasonId».
test('ق18 ضابط الموسم: مفتاح مكتوب بموسم آخر (seasonId = s0): لا شارة ولا استرجاع، والمفتاح يُمسح', async () => {
    const h = await teacherPage();
    try {
        await draftNew(h);
        await waitDraftCards(h, [1], 'ق18 الضابط: مسودة الموسم الحالي ظاهرة');
        assert.equal((await store(h.page))?.seasonId, 's1', 'الشرط المسبق: المفتاح مكتوب بالموسم الحالي s1');
        await h.page.evaluate(k => { const s = JSON.parse(localStorage.getItem(k)); s.seasonId = 's0'; for (const d of Object.values(s.students)) d.seasonId = 's0'; localStorage.setItem(k, JSON.stringify(s)); }, KEY);
        await reloadTeacher(h);
        await h.page.waitForTimeout(500);
        assert.deepEqual(await draftCards(h.page), [], 'مسودة موسم آخر ظاهرة');
        assert.equal(await store(h.page), null, 'مفتاح موسم آخر لم يُمسح');
        await openAch(h, 1);
        assert.deepEqual(confirmedOf(await secState(h.page)), [], 'مسودة موسم آخر استُرجعت');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '', grade: '' }, 'الجديد ليس فارغاً');
        assert.deepEqual(h.errors, [], 'أخطاء صفحة');
    } finally { await h.close(); }
});

test('ق19 بداية الجديد تغيّرت بالعدد نفسه (تصحيح موضع من المشرف في اللقطة بلا تسجيل): الجديد يسقط بسطر «تغيّر آخر محفوظ؛ أدخل الجديد من جديد» داخل قسمه، والمراجعة مسترجَعة مؤكَّدة، ولا سطر اختلاف العدد', async () => {
    const h = await teacherPage();
    try {
        await openAch(h, 1);
        await fillNew(h.page); await confirmSec(h.page, 'new');
        await fillReview(h.page); await confirmSec(h.page, 'review');
        assert.deepEqual(confirmedOf(await secState(h.page)), ['new', 'review'], 'الشرط المسبق: الجديد والمراجعة مؤكَّدان');
        await back(h);
        await waitDraftCards(h, [1], 'ق19 الضابط');
        await h.page.evaluate(p => { const d = window.__fb.get(p); d.frontierFix = { surah: 2, ayah: 12, at: 5 }; window.__fb.set(p, d); }, S(1));
        await h.page.waitForFunction(() => (document.querySelector('.teacher-card[data-id="1"]')?.innerText || '').includes('البقرة 12'), null, { timeout: 3000 })
            .catch(async () => assert.fail(`الشرط المسبق: لقطة تصحيح الموضع لم تصل. ${await diagnose(h)}`));
        assert.equal((await h.doc(S(1))).history?.[TODAY], undefined, 'الشرط المسبق: لا تسجيل اليوم (العدد نفسه 0)');
        await openAch(h, 1);
        assert.deepEqual(await h.page.evaluate(() => generalQuickEntry.newStart), { surah: 2, ayah: 13 }, 'الشرط المسبق: بداية الجديد تحرّكت إلى البقرة 13');
        const st = await secState(h.page);
        assert.deepEqual(confirmedOf(st), ['review'], 'المؤكَّد بعد تغيّر البداية بالعدد نفسه: المراجعة وحدها');
        assert.deepEqual(openOf(st), ['new'], 'المفتوح: الجديد (أول غير مؤكَّد)');
        assert.deepEqual(await newValues(h.page), { toSurah: '2', toAyah: '', grade: '' }, 'الجديد استُرجع رغم تغيّر البداية');
        assert.deepEqual(await reviewValues(h.page), { values: ['1', '1', '1', '7'], grade: 'جيد' }, 'المراجعة لم تُسترجع');
        const line = await lineInfo(h.page, LINE_START);
        assert.ok(line, `سطر «${LINE_START}» غير ظاهر: ${st.new.text.slice(0, 200)}`);
        assert.equal(line.inNew, true, 'السطر ليس داخل قسم الجديد');
        assert.ok(BRAND_INK.includes(line.color), `لون السطر ${line.color} ليس من ألوان العلامة`);
        assert.equal(await lineInfo(h.page, LINE_COUNT), null, 'سطر اختلاف العدد ظهر والعدد نفسه');
        const d = await draftOf(h.page, 1);
        assert.ok(d && !d.new && d.review && d.confirmed?.new !== true, `قسم الجديد لم يُحذف من المسودة أو حُذفت المراجعة: ${JSON.stringify(d)}`);
        assert.deepEqual(h.errors, [], 'أخطاء صفحة');
    } finally { await h.close(); }
});

// ق20 من مسبار المراجع م3ب: الكتابة وصلت الخادم ولم يصل ردّها، ثم إعادة تحميل (الفايربيس الوهمي يعود إلى البذرة فتُطبَّق الحمولة يدوياً كما وصلت).
test('ق20 الحفظ وصل الخادم بلا ردّ ثم إعادة تحميل ثم فتح: لا مسودة (لا قسم مؤكَّد)، سطر «سُجّل للطالب بعد مسودتك فأُلغيت؛ أدخل ما بقي»، المفتاح بلا أحمد، و«حفظ» بعدها لا يضاعف التسجيل', async () => {
    const h = await teacherPage();
    try {
        await openAch(h, 1);
        await fillNew(h.page); await confirmSec(h.page, 'new');
        await fillReview(h.page); await confirmSec(h.page, 'review');
        const before = await draftOf(h.page, 1);
        assert.ok(before?.new && before?.review, `الشرط المسبق: المسودة فيها جديد ومراجعة: ${JSON.stringify(before)}`);
        await h.page.evaluate(() => { window.__fb.hold = new Promise(() => {}); });
        await pressSave(h.page);
        await h.page.waitForTimeout(200);
        const patch = await h.page.evaluate(() => window.__fb.log.filter(l => l.op === 'updateDoc').at(-1)?.writes?.[0]?.data);
        assert.ok(patch && Object.keys(patch).some(k => /^history\.[^.]+\.entries\./.test(k)), `الشرط المسبق: لا حمولة معلّقة: ${JSON.stringify(patch)}`);
        await reloadTeacher(h);
        await h.page.evaluate(([p, today, patch]) => {
            const d = window.__fb.get(p); d.history = d.history || {}; d.history[today] = d.history[today] || { attended: true, hijri: 'وهمي', entries: {} };
            for (const [k, v] of Object.entries(patch)) { const m = /^history\.[^.]+\.entries\.(.+)$/.exec(k); if (m) d.history[today].entries[m[1]] = v; }
            window.__fb.set(p, d);
        }, [S(1), TODAY, patch]);
        await h.page.waitForFunction(() => (document.querySelector('.teacher-card[data-id="1"]')?.innerText || '').includes('سُجّل'), null, { timeout: 3000 })
            .catch(async () => assert.fail(`الشرط المسبق: الحمولة الواصلة لم تُرسم. ${await diagnose(h)}`));
        assert.deepEqual((await mineToday(h, 1)).map(e => e.kind).sort(), ['new', 'review'], 'الشرط المسبق: التسجيلان واصلان');
        await openAch(h, 1);
        const st = await secState(h.page);
        assert.deepEqual(confirmedOf(st), [], 'المسودة استُرجعت بعد حفظ واصل (خطر تسجيل مضاعف)');
        const line = await lineInfo(h.page, LINE_COUNT);
        assert.ok(line && !line.inAnySec && line.beforeNew, `سطر «${LINE_COUNT}» غائب أو في غير موضعه: ${JSON.stringify(line)}`);
        assert.equal(await lineInfo(h.page, LINE_START), null, 'سطر تغيّر البداية ظهر مع اختلاف العدد');
        assert.equal(await draftOf(h.page, 1), null, 'المفتاح ما زال يحوي أحمد');
        await h.page.evaluate(() => document.getElementById('generalQuickSaveBtn')?.click());
        await h.page.waitForTimeout(700);
        assert.deepEqual((await mineToday(h, 1)).map(e => e.kind).sort(), ['new', 'review'], '«حفظ» بعد الفتح ضاعف التسجيل');
        assert.deepEqual(h.errors, [], 'أخطاء صفحة');
    } finally { await h.close(); }
});
