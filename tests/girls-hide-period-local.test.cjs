// بطاقة «إخفاء الفترة بجانب اسم الحلقة في صفحة المعلمة — البنات فقط» — 2026-12-10، اختبار القبول ق1–ق4.
// المرجع: D:\المهره\notes\features\girls\hide-period-card.md
// الطريقة: Playwright فوق tests/helpers/teacher-ui-harness.cjs (يستبدل firebase-config.js بملف فارغ)،
// فيُحاكى مفتاح موقع البنات window.ALMAHRA_SITE بسكربت تمهيد قبل تحميل الصفحة.
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const crypto = require('node:crypto');
const H = require('./helpers/teacher-ui-harness.cjs');

const HAFSA = 'حلقة حفصه بنت عمر بن الخطاب';      // a1 (ابتدائي ⇒ العصر)
const KURZ = 'حلقة أم كرز الخزاعية رضي الله عنها'; // m1 (متوسط ⇒ المغرب)
const HALAQAS = [{ id: 'm1', name: KURZ, teacherId: 't1', stageId: 'middle', active: true },
    { id: 'a1', name: HAFSA, teacherId: 't1', stageId: 'primary', active: true },
    { id: 'b1', name: 'حلقة ب', teacherId: 't2', stageId: 'secondary', active: true }];
// نص الأزرار كما يولّده الكود قبل التعديل حرفياً (القالب القديم للسطر 5677).
const OLD_TABS = `<button type="button" data-halaqa="a1" aria-pressed="true"><span>${HAFSA}</span><span class="tch-when">العصر</span></button>`
    + `<button type="button" data-halaqa="m1" aria-pressed="false"><span>${KURZ}</span><span class="tch-when">المغرب</span></button>`;

let browser;
before(async () => {
    const playwright = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.USERPROFILE,
        '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
    browser = await playwright.chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
});
after(async () => { await browser?.close(); });

// site: undefined ⇒ لا مفتاح (البنين)؛ وإلا يُضبط window.ALMAHRA_SITE قبل سكربتات الصفحة.
async function teacherPage(site) {
    const initScripts = site === undefined ? [] : [`window.ALMAHRA_SITE = ${JSON.stringify(site)};`];
    const open = () => H.openPage(browser, { user: H.TEACHER_USER, width: 1280, height: 900, initScripts,
        seed: { teacherUser: true, list: H.students(), settingsExtra: { halaqas: HALAQAS } } });
    let h;
    try { h = await open(); } catch (_) { h = await open(); }
    await h.page.locator('#teacherHalaqaTabs button[data-halaqa]').first().waitFor({ state: 'attached', timeout: 8000 });
    await h.page.waitForTimeout(250);
    return h;
}
const tabs = h => h.page.$$eval('#teacherHalaqaTabs button[data-halaqa]', els => els.map(b => ({
    id: b.dataset.halaqa, text: b.textContent.replace(/\s+/g, ' ').trim(), when: b.querySelectorAll('.tch-when').length })));
const tabsHtml = h => h.page.$eval('#teacherHalaqaTabs', el => el.innerHTML);
// ق4: بصمة بقية صفحة المعلمة (الاسم، التاريخ، العدّادات، الأدوات، القائمة).
const restHash = h => h.page.evaluate(() => ['#teacherTopBar', '#teacherDate', '#teacherStats', '#teacherTools', '#teacherStudentList']
    .map(s => s + '=' + (document.querySelector(s)?.outerHTML ?? 'غائب')).join('\n'))
    .then(s => crypto.createHash('sha256').update(s).digest('hex'));

test('ق1: المفتاح true ⇒ زرّان بالاسم فقط بلا الفترة ولا tch-when', async () => {
    const h = await teacherPage({ hideTeacherPeriod: true });
    try {
        const got = await tabs(h);
        assert.deepEqual(got, [{ id: 'a1', text: HAFSA, when: 0 }, { id: 'm1', text: KURZ, when: 0 }], 'زرّا الحلقتين: الاسم وحده');
        assert.equal(/العصر|المغرب/.test(await h.page.$eval('#teacherHalaqaTabs', el => el.textContent)), false, 'لا «العصر» ولا «المغرب» في الأزرار');
        assert.deepEqual(h.errors, [], 'لا أخطاء في الصفحة');
    } finally { await h.page.context().close(); }
});

test('ق2: بلا المفتاح (البنين) ⇒ الأزرار مطابقة حرفياً لما قبل التعديل', async () => {
    const h = await teacherPage(undefined);
    try {
        assert.equal(await tabsHtml(h), OLD_TABS, 'HTML الأزرار كما قبل');
        assert.deepEqual(h.errors, [], 'لا أخطاء في الصفحة');
    } finally { await h.page.context().close(); }
});

test('ق3: المفتاح false ⇒ كما ق2', async () => {
    const h = await teacherPage({ hideTeacherPeriod: false });
    try {
        assert.equal(await tabsHtml(h), OLD_TABS, 'HTML الأزرار كما قبل');
        assert.deepEqual(h.errors, [], 'لا أخطاء في الصفحة');
    } finally { await h.page.context().close(); }
});

test('ق4: بقية صفحة المعلمة بلا تغيير بين المفتاح true وبلا مفتاح', async () => {
    const on = await teacherPage({ hideTeacherPeriod: true });
    const off = await teacherPage(undefined);
    try {
        const [a, b] = [await restHash(on), await restHash(off)];
        console.log('بصمة بقية الصفحة (true):', a, '\nبصمة بقية الصفحة (بلا مفتاح):', b);
        assert.equal(a, b, 'بصمة الأجزاء الأخرى متطابقة');
        assert.ok(await on.page.$eval('#teacherStats', el => el.textContent.trim().length > 0), 'العدّادات معروضة');
    } finally { await on.page.context().close(); await off.page.context().close(); }
});
