// بطاقة «ط» (دخول المعلم بالرابط: مؤشر انتظار ورسائل متدرجة وإعادة محاولة) — اختبار القبول الأحمر ق1–ق7، 2026-11-28.
// المرجع: D:\المهره\notes\features\accounts\teacher-login-wait-card.md (§3 المواصفة، §4 ق1–ق7)،
// والتشخيص: D:\المهره\notes\design-v1\verify\teacher-link-hang-2026-11-28\report.md.
// الطريقة: هاركنس tests/helpers/teacher-ui-harness.cjs كما هو (index.html + auth.js الحقيقيان فوق فايربيس وهمي، Playwright على 1280)،
// مع ساعة Playwright موقوفة (page.clock) قبل التحميل، فتُقدَّم الثواني 5 و15 و30 تقديماً حتمياً بـ runFor.
// الأعطال تُحقن بلفّ window.__fb.signInAnonymously / setDoc بعد تثبيت الفايربيس الوهمي (الوحدات تستدعي window.__fb.<دالة> عند الاستدعاء).
// افتراضات فيما لم تسمّه البطاقة (لا معرّفات للصندوق الجديد):
//   • «صندوق الانتظار/الخطأ» = نص ظاهر داخل #loginOverlay (innerText للغطاء الظاهر)؛ «مخفي» = بلا getClientRects أو visibility:hidden.
//   • «زر إعادة المحاولة» = زر ظاهر داخل #loginOverlay نصّه «إعادة المحاولة»؛ يُضغط بـ click() داخل الصفحة (الساعة موقوفة).
//   • «محاولة ثانية» في ق3 = استدعاء ثانٍ لـ setDoc بالرمز نفسه (المحاولة الثانية تبلغ الكتابة سواء أعادت الدخول المجهول أم لا).
//   • ق4/ق5: الرسالة تُفحص عند 31 ث (تسمح بإعادة محاولة تلقائية قبلها كما §3).
//   • الشبكة «الطبيعية» في ق1 وق3 = دخول مجهول يستغرق 300 م.ث (كفايربيس الحقيقي يصل onAuthStateChanged(null) قبله فتظهر شاشة الدخول).
'use strict';
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const H = require('./helpers/teacher-ui-harness.cjs');

const authSrc = H.read('auth.js');
const PENDING_KEY = (/TEACHER_PENDING_CODE\s*=\s*'([^']+)'/.exec(authSrc) || [])[1] || 'almahra-teacher-pending-code';
const CODE = H.TEACHER_CODE;
const T = {
    wait: 'جارٍ الدخول برابطك…',
    slow: 'الاتصال بطيء، ما زلنا نحاول…',
    retrying: 'نعيد المحاولة…',
    conn: 'تعذّر الاتصال؛ تحقّق من الإنترنت ثم اضغط إعادة المحاولة',
    retryBtn: 'إعادة المحاولة',
    server: 'الدخول بالرابط متوقف من إعدادات الخادم؛ أخبر المشرف',
    codeErr: 'الرمز غير صحيح أو أُبطل؛ اطلب الرابط من المشرف'
};

let browser;
before(async () => {
    const playwright = require(process.env.PLAYWRIGHT_MODULE || path.join(process.env.USERPROFILE,
        '.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright'));
    browser = await playwright.chromium.launch({ executablePath: process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
});
after(async () => { await browser?.close(); });

// متصفح ملفوف: كل صفحة يفتحها H.openPage تُثبَّت ساعتها وتُوقف قبل أي تحميل، فلا يمضي وقت إلا بـ advance.
const T0 = new Date('2026-11-22T09:00:00Z').getTime();
const clockedBrowser = () => ({
    newContext: async options => {
        const context = await browser.newContext(options);
        const newPage = context.newPage.bind(context);
        context.newPage = async () => { const page = await newPage(); await page.clock.install({ time: T0 }); await page.clock.pauseAt(T0 + 1000); return page; };
        return context;
    }
});

// حقن الأعطال: يُنفَّذ بعد سكربت الفايربيس الوهمي (ترتيب addInitScript).
function faultScript(f) {
    return `(() => { const fb = window.__fb, F = ${JSON.stringify(f)};
        const q = window.__q = { anon: 0, setDocs: [] };
        const oa = fb.signInAnonymously, os = fb.setDoc;
        const fail = c => Promise.reject(Object.assign(new Error(c), { code: c }));
        fb.signInAnonymously = (...a) => { q.anon++;
            if (F.anonReject) { fb.authLog.push({ op: 'signInAnonymously', rejected: F.anonReject }); return fail(F.anonReject); }
            return F.anonDelay ? new Promise(r => setTimeout(r, F.anonDelay)).then(() => oa(...a)) : oa(...a); };
        fb.setDoc = (ref, data, ...r) => { q.setDocs.push(JSON.parse(JSON.stringify(data)));
            if (F.setHang) return new Promise(() => {});
            if (F.setReject) { fb.log.push({ op: 'setDoc', writes: [{ type: 'set', path: ref.path }], result: F.setReject }); return fail(F.setReject); }
            return os(ref, data, ...r); };
    })()`;
}

async function open(fault, options = {}) {
    const h = await H.openPage(clockedBrowser(), { width: 1280, height: 800, user: null, url: '/?k=' + CODE, initScripts: [faultScript(fault)], ...options });
    h.now = 0;
    return h;
}
// تقديم الساعة الموقوفة إلى اللحظة ms (من بدء التحميل) بخطوات 100 م.ث لتُصرف الوعود بين المؤقتات.
async function advanceTo(h, ms) {
    while (h.now < ms) { const step = Math.min(100, ms - h.now); await h.page.clock.runFor(step); h.now += step; }
}
const state = h => h.page.evaluate(k => {
    const vis = e => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const ov = document.getElementById('loginOverlay');
    const fb = window.__fb;
    return {
        overlay: vis(ov), text: vis(ov) ? ov.innerText.replace(/\s+/g, ' ').trim() : '',
        input: vis(document.getElementById('teacherCodeInput')), codeBtn: vis(document.getElementById('teacherCodeBtn')),
        buttons: ov ? [...ov.querySelectorAll('button')].filter(vis).map(b => b.innerText.replace(/\s+/g, ' ').trim()) : [],
        pending: sessionStorage.getItem(k), anon: window.__q.anon, setDocs: window.__q.setDocs.map(d => d.code),
        signOuts: fb.authLog.filter(l => l.op === 'signOut').length, user: fb.currentUser?.uid || null,
        updates: fb.log.filter(l => l.op === 'updateDoc').map(l => l.result || 'pending'), home: !!document.getElementById('teacherHome')
    };
}, PENDING_KEY);
const show = s => JSON.stringify({ ...s, text: s.text.slice(0, 160) });
const clickRetry = h => h.page.evaluate(label => {
    const vis = e => e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const b = [...document.querySelectorAll('#loginOverlay button')].filter(vis).find(x => x.innerText.replace(/\s+/g, ' ').trim() === label);
    if (!b) return false; b.click(); return true;
}, T.retryBtn);

function assertWaiting(s, text, label) {
    assert.equal(s.overlay, true, `${label}: شاشة الدخول غير ظاهرة ${show(s)}`);
    assert.ok(s.text.includes(text), `${label}: السطر «${text}» غير ظاهر في شاشة الدخول ${show(s)}`);
    assert.equal(s.input, false, `${label}: حقل الرمز ظاهر أثناء الدخول بالرابط ${show(s)}`);
    assert.equal(s.codeBtn, false, `${label}: زر «دخول» ظاهر أثناء الدخول بالرابط ${show(s)}`);
}
function assertConnError(s, label) {
    assert.equal(s.overlay, true, `${label}: شاشة الدخول غير ظاهرة ${show(s)}`);
    assert.ok(s.text.includes(T.conn), `${label}: رسالة الاتصال «${T.conn}» غير ظاهرة ${show(s)}`);
    assert.ok(s.buttons.includes(T.retryBtn), `${label}: لا زر ظاهر «${T.retryBtn}» ${show(s)}`);
    assert.ok(!s.text.includes('الرمز غير صحيح'), `${label}: ظهرت «الرمز غير صحيح» لخطأ اتصال ${show(s)}`);
    assert.equal(s.pending, CODE, `${label}: الرمز المعلّق مُسح من sessionStorage ${show(s)}`);
}

test('ق1 رابط صحيح وشبكة طبيعية: صندوق «جارٍ الدخول برابطك…» فور الفتح وحقل الرمز وزر «دخول» مخفيان، ثم تختفي شاشة الدخول بالنجاح', async () => {
    const h = await open({ anonDelay: 300 });
    try {
        await advanceTo(h, 150);
        assertWaiting(await state(h), T.wait, 'عند 0.15 ث');
        await advanceTo(h, 3000);
        const s = await state(h);
        assert.equal(s.overlay, false, `بعد النجاح: شاشة الدخول باقية ${show(s)}`);
        assert.deepEqual(s.setDocs, [CODE], `مستند المستخدم لم يُكتب مرة واحدة بالرمز ${show(s)}`);
        assert.equal(s.pending, null, `بعد النجاح: الرمز المعلّق باقٍ ${show(s)}`);
    } finally { await h.close(); }
});

test('ق2 شبكة بطيئة (الدخول المجهول 8 ث): عند 5 ث «الاتصال بطيء، ما زلنا نحاول…»، والنجاح عند 8 ث بلا محاولة ثانية', async () => {
    const h = await open({ anonDelay: 8000 });
    try {
        await advanceTo(h, 1000);
        assertWaiting(await state(h), T.wait, 'عند 1 ث');
        await advanceTo(h, 5300);
        assertWaiting(await state(h), T.slow, 'عند 5.3 ث');
        await advanceTo(h, 10000);
        const s = await state(h);
        assert.equal(s.overlay, false, `بعد النجاح عند 8 ث: شاشة الدخول باقية ${show(s)}`);
        assert.equal(s.anon, 1, `دخول مجهول أكثر من مرة قبل المهلة ${show(s)}`);
        assert.deepEqual(s.setDocs, [CODE], show(s));
    } finally { await h.close(); }
});

test('ق3 الكتابة لا تصل (setDoc معلّق): عند 15 ث «نعيد المحاولة…» ومحاولة ثانية؛ عند 30 ث «تعذّر الاتصال…» وزر «إعادة المحاولة» والرمز باقٍ؛ الزر يعيد المحاولة بالرمز نفسه', async () => {
    const h = await open({ setHang: true, anonDelay: 300 });   // 300 م.ث كالشبكة الحقيقية: يصل onAuthStateChanged(null) أولاً فتظهر شاشة الدخول
    try {
        await advanceTo(h, 1000);
        assertWaiting(await state(h), T.wait, 'عند 1 ث');
        await advanceTo(h, 15500);
        let s = await state(h);
        assertWaiting(s, T.retrying, 'عند 15.5 ث');
        assert.ok(s.setDocs.length >= 2 && s.setDocs.every(c => c === CODE), `عند 15.5 ث: لا محاولة ثانية بالرمز نفسه (setDoc) ${show(s)}`);
        await advanceTo(h, 31000);
        s = await state(h);
        assertConnError(s, 'عند 31 ث');
        const before = s.setDocs.length;
        assert.equal(await clickRetry(h), true, 'زر «إعادة المحاولة» غير موجود للضغط');
        await advanceTo(h, 31500);
        s = await state(h);
        assertWaiting(s, T.wait, 'بعد الضغط على «إعادة المحاولة»');
        assert.ok(s.setDocs.length > before && s.setDocs.at(-1) === CODE, `الزر لم يُعد الدخول بالرمز نفسه ${show(s)}`);
        assert.equal(s.pending, CODE, `بعد الضغط: الرمز المعلّق مُسح ${show(s)}`);
    } finally { await h.close(); }
});

test('ق4 الدخول المجهول يُرفض بـ auth/network-request-failed: رسالة الاتصال بالزر (لا «الرمز غير صحيح») والرمز المعلّق باقٍ', async () => {
    const h = await open({ anonReject: 'auth/network-request-failed' });
    try {
        await advanceTo(h, 31000);
        assertConnError(await state(h), 'عند 31 ث');
    } finally { await h.close(); }
});

test('ق5 الدخول المجهول يُرفض بـ auth/admin-restricted-operation: «الدخول بالرابط متوقف من إعدادات الخادم؛ أخبر المشرف» والرمز المعلّق باقٍ', async () => {
    const h = await open({ anonReject: 'auth/admin-restricted-operation' });
    try {
        await advanceTo(h, 31000);
        const s = await state(h);
        assert.equal(s.overlay, true, show(s));
        assert.ok(s.text.includes(T.server), `رسالة إعدادات الخادم غير ظاهرة ${show(s)}`);
        assert.ok(!s.text.includes('الرمز غير صحيح'), `ظهرت «الرمز غير صحيح» لخطأ إعدادات ${show(s)}`);
        assert.equal(s.pending, CODE, `الرمز المعلّق مُسح ${show(s)}`);
    } finally { await h.close(); }
});

test('ق6 رفض صلاحية (setDoc ← permission-denied): «الرمز غير صحيح أو أُبطل؛ اطلب الرابط من المشرف»، الرمز المعلّق يُمسح، وخروج — كما اليوم', async () => {
    const h = await open({ setReject: 'permission-denied' });
    try {
        await advanceTo(h, 2000);
        const s = await state(h);
        assert.equal(s.overlay, true, show(s));
        assert.ok(s.text.includes(T.codeErr), `رسالة الرمز غير ظاهرة ${show(s)}`);
        assert.ok(!s.text.includes('تعذّر الاتصال'), `ظهرت رسالة الاتصال لرفض صلاحية ${show(s)}`);
        assert.equal(s.pending, null, `الرمز المعلّق باقٍ بعد رفض حقيقي ${show(s)}`);
        assert.ok(s.signOuts >= 1 && s.user === null, `لا خروج بعد الرفض ${show(s)}`);
        assert.deepEqual(s.setDocs, [CODE], `محاولة ثانية بعد رفض حقيقي ${show(s)}`);
    } finally { await h.close(); }
});

test('ق7 رابط معلم ثانٍ (t1) في جلسة معلم أول (t2) مجهولة: updateDoc ← permission-denied ← كـق6 بلا تغيير (قرار المالك)', async () => {
    const OTHER = 't2.ZYXWVUTSRQ98';
    const h = await open({}, {
        user: H.TEACHER_USER,
        seed: { extraDocs: {
            'programs/general/teacherKeys/t2': { code: OTHER, halaqaIds: ['m1'], active: true },
            'users/teacher-uid': { role: 'teacher', programId: 'general', teacherId: 't2', code: OTHER } } }
    });
    try {
        await advanceTo(h, 2000);
        const s = await state(h);
        assert.deepEqual(s.updates, ['permission-denied'], `updateDoc لم يُرفض كما اليوم ${show(s)}`);
        assert.equal(s.anon, 0, `دخول مجهول جديد (تغيّر قرار المالك) ${show(s)}`);
        assert.deepEqual(s.setDocs, [], `إنشاء مستند جديد (تغيّر قرار المالك) ${show(s)}`);
        assert.equal(s.overlay, true, show(s));
        assert.ok(s.text.includes(T.codeErr), `رسالة الرمز غير ظاهرة ${show(s)}`);
        assert.equal(s.pending, null, `الرمز المعلّق باقٍ ${show(s)}`);
        assert.ok(s.signOuts >= 1 && s.user === null, `لا خروج بعد الرفض ${show(s)}`);
        assert.equal(s.home, false, show(s));
    } finally { await h.close(); }
});

// جولة الإصلاح 1 (البطاقة §6، المراجعة المستقلة البندان 1 و2): أعطال قابلة للتبديل أثناء الاختبار —
// window.__offline يجعل getDoc/updateDoc ترفض بـ«unavailable»، وwindow.__anonDelay يؤخر الدخول المجهول.
function switchableFaults(offline, anonDelay) {
    return `(() => { const fb = window.__fb; window.__offline = ${offline}; window.__anonDelay = ${anonDelay};
        const q = window.__q = { anon: 0, setDocs: [] };
        const oa = fb.signInAnonymously, og = fb.getDoc, ou = fb.updateDoc, os = fb.setDoc;
        const fail = c => Promise.reject(Object.assign(new Error(c), { code: c }));
        fb.signInAnonymously = (...a) => { q.anon++; const d = window.__anonDelay; return d ? new Promise(r => setTimeout(r, d)).then(() => oa(...a)) : oa(...a); };
        fb.getDoc = (...a) => window.__offline ? fail('unavailable') : og(...a);
        fb.updateDoc = (...a) => window.__offline ? fail('unavailable') : ou(...a);
        fb.setDoc = (ref, data, ...r) => { q.setDocs.push(JSON.parse(JSON.stringify(data))); return window.__offline ? fail('unavailable') : os(ref, data, ...r); };
    })()`;
}
const noRole = 'ليس له صلاحيات';

test('ق12 جلسة مجهولة محفوظة والرابط يُفتح بلا اتصال (القراءة ← unavailable): صندوق الاتصال وزره يبقيان ولا «ليس له صلاحيات»؛ ثم يعود الاتصال والزر يفتح صفحة المعلم', async () => {
    const h = await H.openPage(clockedBrowser(), { width: 1280, height: 800, user: H.TEACHER_USER, url: '/?k=' + CODE, seed: { teacherUser: true }, initScripts: [switchableFaults(true, 0)] });
    h.now = 0;
    try {
        for (const t of [500, 2000, 31000]) {
            await advanceTo(h, t);
            const s = await state(h);
            assertConnError(s, `عند ${t / 1000} ث`);
            assert.ok(!s.text.includes(noRole), `عند ${t / 1000} ث: ظهرت «حسابك ليس له صلاحيات» مكان صندوق الاتصال ${show(s)}`);
            assert.equal(s.input, false, `عند ${t / 1000} ث: عاد حقل الرمز الفارغ ${show(s)}`);
        }
        // ف1: اسم الزر في الرسالة بمسافة غير منكسرة فلا ينقسم بين سطرين.
        assert.ok((await h.page.evaluate(() => document.getElementById('teacherLinkText')?.textContent || '')).includes('إعادة\u00A0المحاولة'), 'لا مسافة غير منكسرة بين «إعادة» و«المحاولة» في رسالة الاتصال');
        await h.page.evaluate(() => { window.__offline = false; });
        assert.equal(await clickRetry(h), true, 'زر «إعادة المحاولة» غير موجود للضغط');
        await advanceTo(h, 34000);
        const s = await state(h);
        assert.equal(s.overlay, false, `بعد عودة الاتصال والضغط: شاشة الدخول باقية ${show(s)}`);
        assert.equal(s.home, true, `صفحة المعلم لم تُفتح ${show(s)}`);
        assert.equal(s.pending, null, `بعد النجاح: الرمز المعلّق باقٍ ${show(s)}`);
    } finally { await h.close(); }
});

test('ق13 المحاولتان تنتهي مهلتهما ثم يصل الدخول المجهول عند 40 ث: لا «ليس له صلاحيات» والصندوق وزره باقيان عند 41 و56 ث؛ والزر بعد عودة الشبكة يفتح صفحة المعلم', async () => {
    const h = await H.openPage(clockedBrowser(), { width: 1280, height: 800, user: null, url: '/?k=' + CODE, initScripts: [switchableFaults(false, 40000)] });
    h.now = 0;
    try {
        for (const t of [31000, 39000, 41000, 56000]) {
            await advanceTo(h, t);
            const s = await state(h);
            assertConnError(s, `عند ${t / 1000} ث`);
            assert.ok(!s.text.includes(noRole), `عند ${t / 1000} ث: ظهرت «حسابك ليس له صلاحيات» مكان صندوق الاتصال ${show(s)}`);
        }
        await h.page.evaluate(() => { window.__anonDelay = 300; });
        assert.equal(await clickRetry(h), true, 'زر «إعادة المحاولة» غير موجود للضغط');
        await advanceTo(h, 59000);
        const s = await state(h);
        assert.equal(s.overlay, false, `بعد الضغط: شاشة الدخول باقية ${show(s)}`);
        assert.equal(s.home, true, `صفحة المعلم لم تُفتح ${show(s)}`);
        assert.ok(!s.text.includes(noRole), show(s));
    } finally { await h.close(); }
});
