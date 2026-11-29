// ================================================================
// بوابة المصادقة والصلاحيات - برنامج المهرة
// ================================================================
// هذا الملف يعمل كطبقة حماية فوق البرنامج الأصلي:
// - يمنع أي دخول قبل التحقق من الهوية
// - يجلب دور المستخدم من Firestore
// - يوفر واجهة عامة (window.almahraAuth) لبقية الكود
// ================================================================

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import {
    getAuth,
    signInAnonymously,
    signInWithEmailAndPassword,
    onAuthStateChanged,
    signOut,
    sendPasswordResetEmail,
    setPersistence,
    browserLocalPersistence
} from "https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc, updateDoc } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

// تهيئة Firebase
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

// حفظ الجلسة محلياً حتى لا يحتاج المستخدم إعادة الدخول كل مرة
setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn("Failed to set persistence:", err);
});

// حالة عامة يمكن لبقية الكود استخدامها
window.almahraAuth = {
    currentUser: null,
    currentRole: null,
    currentUserName: null,
    currentTeacherId: null,
    isAdmin: () => window.almahraAuth.currentRole === 'admin',
    isTeacher: () => window.almahraAuth.currentRole === 'teacher',
    signOut: () => signOut(auth)
};
let teacherSignInPending = null;
const TEACHER_CODE_ERROR = 'الرمز غير صحيح أو أُبطل؛ اطلب الرابط من المشرف';
const TEACHER_DENIED_FLAG = 'almahra-teacher-denied';
const TEACHER_PENDING_CODE = 'almahra-teacher-pending-code';
let teacherDeniedReloaded = false;
// بطاقة «ط»: الدخول بالرابط — صندوق انتظار برسائل متدرجة، مهلة 15 ث لكل محاولة، محاولة ثانية تلقائية، ثم رسالة اتصال بزر.
const TEACHER_LINK_SLOW_MS = 5000;
const TEACHER_LINK_TIMEOUT_MS = 15000;
const TEACHER_LINK_TIMEOUT_CODE = 'teacher-link-timeout';
const TEACHER_LINK_TEXT = {
    wait: 'جارٍ الدخول برابطك…',
    slow: 'الاتصال بطيء، ما زلنا نحاول…',
    retrying: 'نعيد المحاولة…',
    conn: 'تعذّر الاتصال؛ تحقّق من الإنترنت ثم اضغط إعادة\u00A0المحاولة',   // مسافة غير منكسرة: اسم الزر لا ينقسم بين سطرين
    server: 'الدخول بالرابط متوقف من إعدادات الخادم؛ أخبر المشرف'
};
const TEACHER_NETWORK_CODES = ['auth/network-request-failed', 'unavailable', 'deadline-exceeded', TEACHER_LINK_TIMEOUT_CODE];
const TEACHER_SERVER_CODES = ['auth/admin-restricted-operation', 'auth/operation-not-allowed'];
let teacherLinkCode = null;
// مرفوع حين ينتهي الدخول بالرابط بخطأ شبكة أو إعدادات خادم؛ يُخفض عند كل دخول بالرابط (إعادة المحاولة) فيبقى مخفوضاً بالنجاح.
let teacherLinkFailed = false;
// network = شبكة أو مهلة (الرمز يبقى، زر إعادة)؛ server = إعدادات الخادم (الرمز يبقى)؛ rejected = رفض حقيقي كما اليوم.
function teacherErrorKind(err) {
    const code = String(err?.code || '').replace(/^firestore\//, '');
    if (TEACHER_NETWORK_CODES.includes(code)) return 'network';
    if (TEACHER_SERVER_CODES.includes(code)) return 'server';
    return 'rejected';
}
const teacherTimeoutError = () => Object.assign(new Error('timeout'), { code: TEACHER_LINK_TIMEOUT_CODE });

// ق60: هوية مجهولة قائمة (جلسة قديمة على الجوال) ← تحديث رمزها بالهوية نفسها بلا دخول جديد (ق4)؛
// مستخدم بريد (مشرف) ← خروج ثم دخول مجهول؛ لا مستخدم ← دخول مجهول.
// «ط»: attempt.cancelled يوقف محاولة انتهت مهلتها فلا تكتب بعدها، وattempt.createdUid الهوية التي أنشأتها.
async function teacherCodeChain(code, teacherId, attempt = {}) {
    const stop = () => { if (attempt.cancelled) throw teacherTimeoutError(); };
    if (typeof auth.authStateReady === 'function') await auth.authStateReady();
    stop();
    let user = auth.currentUser;
    if (user && !user.isAnonymous) { await signOut(auth); user = null; stop(); }
    if (!user) { user = (await signInAnonymously(auth)).user; attempt.createdUid = user.uid; stop(); }
    const ref = doc(db, 'users', user.uid);
    const existing = await getDoc(ref);
    stop();
    if (existing.exists()) await updateDoc(ref, { code });
    else await setDoc(ref, { role: 'teacher', programId: 'general', teacherId, code });
}

// «ط»: محاولتان بمهلة 15 ث لكلٍّ (Promise.race على السلسلة كلها)؛ خطأ شبكة أو مهلة في الأولى ← خروج من الهوية المجهولة
// التي أنشأتها (لا كتابتان متسابقتان) ثم الثانية بالرمز نفسه؛ الرفض الحقيقي وإعدادات الخادم بلا محاولة ثانية.
async function teacherLinkSignIn(code, teacherId) {
    setTeacherLinkStatus(TEACHER_LINK_TEXT.wait);
    const slow = setTimeout(() => setTeacherLinkStatus(TEACHER_LINK_TEXT.slow), TEACHER_LINK_SLOW_MS);
    try {
        for (let n = 1; ; n++) {
            const attempt = { cancelled: false, createdUid: null };
            const run = teacherCodeChain(code, teacherId, attempt);
            run.catch(() => {});
            let timer = null;
            try {
                await Promise.race([run, new Promise((_, reject) => { timer = setTimeout(() => reject(teacherTimeoutError()), TEACHER_LINK_TIMEOUT_MS); })]);
                return;
            } catch (err) {
                if (teacherErrorKind(err) !== 'network') throw err;
                attempt.cancelled = true;
                if (attempt.createdUid && auth.currentUser?.uid === attempt.createdUid) await signOut(auth).catch(() => {});
                if (n >= 2) throw err;
                clearTimeout(slow);
                setTeacherLinkStatus(TEACHER_LINK_TEXT.retrying);
            } finally {
                clearTimeout(timer);
            }
        }
    } finally {
        clearTimeout(slow);
    }
}

// options.link: الدخول برابط ?k= أو بزر «إعادة المحاولة» (صندوق الانتظار والمحاولة الثانية)؛ بدونه نموذج الرمز اليدوي كما هو.
window.almahraAuth.signInTeacherWithCode = async function(rawCode, options = {}) {
    const viaLink = !!options?.link;
    const raw = String(rawCode || '').replace(/\s+/g, '');
    const dot = raw.lastIndexOf('.');
    const code = dot > 0 ? raw.slice(0, dot + 1) + raw.slice(dot + 1).toUpperCase() : raw;
    if (dot < 1 || !/^[A-Z0-9]{12}$/.test(code.slice(dot + 1))) {
        if (viaLink) try { sessionStorage.removeItem(TEACHER_PENDING_CODE); } catch (_) {}
        showLoginError(TEACHER_CODE_ERROR);
        return { success: false, code: 'TEACHER_CODE_INVALID' };
    }
    const teacherId = code.slice(0, dot);
    if (viaLink) { teacherLinkCode = code; teacherLinkFailed = false; }
    const pending = viaLink ? teacherLinkSignIn(code, teacherId) : teacherCodeChain(code, teacherId);
    teacherSignInPending = pending;
    let keepPendingCode = false;
    try {
        await pending;
        return { success: true };
    } catch (err) {
        const kind = viaLink ? teacherErrorKind(err) : 'rejected';
        if (kind === 'network') {
            keepPendingCode = true; teacherLinkFailed = true;
            setTeacherLinkStatus(TEACHER_LINK_TEXT.conn, { error: true, retry: true });
            return { success: false, code: 'TEACHER_NETWORK' };
        }
        if (kind === 'server') {
            keepPendingCode = true; teacherLinkFailed = true;
            setTeacherLinkStatus(TEACHER_LINK_TEXT.server, { error: true });
            return { success: false, code: 'TEACHER_SERVER_CONFIG' };
        }
        await signOut(auth).catch(() => {});
        showLoginError(TEACHER_CODE_ERROR);
        return { success: false, code: 'TEACHER_CODE_INVALID' };
    } finally {
        if (teacherSignInPending === pending) teacherSignInPending = null;
        if (!keepPendingCode) try { sessionStorage.removeItem(TEACHER_PENDING_CODE); } catch (_) {}
    }
};

// ================================================================
// عناصر الواجهة
// ================================================================
const $ = (id) => document.getElementById(id);

// ================================================================
// دوال العرض والإخفاء
// ================================================================

function showLogin() {
    const overlay = $('loginOverlay');
    const loading = $('loadingOverlay');
    if (loading) loading.classList.add('hidden');
    if (overlay) {
        overlay.classList.remove('hidden');
        overlay.classList.add('flex');
    }
    // إخفاء البرنامج الفعلي
    document.body.classList.add('auth-not-ready');
}

function hideLogin() {
    const overlay = $('loginOverlay');
    if (overlay) {
        overlay.classList.add('hidden');
        overlay.classList.remove('flex');
    }
    // إظهار البرنامج
    document.body.classList.remove('auth-not-ready');
}

// بطاقة «ط»: صندوق حالة الدخول بالرابط داخل #teacherCodeForm؛ النص null يعيد النموذج كما هو.
function setTeacherLinkStatus(text, { error = false, retry = false } = {}) {
    const box = $('teacherLinkStatus');
    if (!box) return;
    const on = text !== null;
    $('teacherCodeForm')?.classList.toggle('tch-link-busy', on);
    box.classList.toggle('hidden', !on);
    box.classList.toggle('is-error', on && error);
    const line = $('teacherLinkText');
    if (line) line.textContent = on ? text : '';
    $('teacherLinkRetry')?.classList.toggle('hidden', !(on && retry));
}

function showLoginError(msg) {
    setTeacherLinkStatus(null);
    const err = $('loginError');
    if (err) {
        err.textContent = msg;
        err.classList.remove('hidden');
    }
}

function clearLoginError() {
    const err = $('loginError');
    if (err) err.classList.add('hidden');
}

// ================================================================
// ترجمة أخطاء Firebase إلى العربية
// ================================================================
function translateAuthError(code) {
    const map = {
        'auth/invalid-email': 'صيغة البريد الإلكتروني غير صحيحة',
        'auth/user-disabled': 'هذا الحساب معطّل، اتصل بالمشرف',
        'auth/user-not-found': 'لا يوجد حساب بهذا البريد',
        'auth/wrong-password': 'كلمة المرور غير صحيحة',
        'auth/invalid-credential': 'البريد أو كلمة المرور غير صحيحة',
        'auth/too-many-requests': 'محاولات كثيرة فاشلة، حاول بعد قليل',
        'auth/network-request-failed': 'لا يوجد اتصال بالإنترنت',
        'auth/missing-password': 'يرجى إدخال كلمة المرور'
    };
    return map[code] || 'حدث خطأ: ' + code;
}

function translateRole(role) {
    const map = {
        'admin': 'مشرف عام',
        'teacher': 'معلم',
        'viewer': 'شاشة عرض'
    };
    return map[role] || role;
}

// ================================================================
// جلب دور المستخدم من Firestore
// ================================================================
async function fetchUserData(uid) {
    try {
        const userDoc = await getDoc(doc(db, 'users', uid));
        if (userDoc.exists()) {
            return userDoc.data();
        }
        return null;
    } catch (err) {
        console.error('❌ خطأ في جلب دور المستخدم:', err);
        return null;
    }
}

// ================================================================
// معالج زر تسجيل الدخول
// ================================================================
async function handleLogin(e) {
    e.preventDefault();
    clearLoginError();

    const email = $('loginEmail').value.trim();
    const password = $('loginPassword').value;

    if (!email || !password) {
        showLoginError('يرجى إدخال البريد وكلمة المرور');
        return;
    }

    const btn = $('loginBtn');
    btn.disabled = true;
    btn.textContent = 'جاري الدخول…';

    try {
        await signInWithEmailAndPassword(auth, email, password);
        // النجاح يُعالَج تلقائياً في onAuthStateChanged
    } catch (err) {
        showLoginError(translateAuthError(err.code));
        btn.disabled = false;
        btn.textContent = 'دخول';
    }
}

// ================================================================
// معالج زر نسيت كلمة المرور
// ================================================================
async function handleForgotPassword() {
    const email = $('loginEmail').value.trim();
    if (!email) {
        showLoginError('أدخل بريدك الإلكتروني أولاً لاسترجاع كلمة المرور');
        return;
    }
    try {
        await sendPasswordResetEmail(auth, email);
        clearLoginError();
        alert('✅ تم إرسال رابط استعادة كلمة المرور إلى بريدك\n\nراجع صندوق الوارد (وربما مجلد الرسائل غير المرغوبة).');
    } catch (err) {
        showLoginError(translateAuthError(err.code));
    }
}

// ================================================================
// معالج زر تسجيل الخروج (يُستدعى من الواجهة)
// ================================================================
window.almahraLogout = async function() {
    if (confirm('هل تريد تسجيل الخروج من البرنامج؟')) {
        try {
            await signOut(auth);
            location.reload();
        } catch (err) {
            alert('فشل تسجيل الخروج: ' + err.message);
        }
    }
};

// ================================================================
// مراقب حالة الدخول (يعمل تلقائياً عند كل تغيير)
// ================================================================
// ق60: رابط ?k= يُعالَج عند تقييم الوحدة، قبل أول معالجة لـonAuthStateChanged:
// يُحفظ الرمز معلّقاً في sessionStorage قبل مسحه من العنوان، ويُضبط teacherSignInPending فينتظره مستمع الدخول.
(() => {
    let linkCode = null;
    try {
        const url = new URL(location.href);
        linkCode = url.searchParams.get('k');
        if (linkCode !== null) {
            try { sessionStorage.setItem(TEACHER_PENDING_CODE, linkCode); } catch (_) {}
            url.searchParams.delete('k');
            history.replaceState(history.state, '', url.pathname + url.search + url.hash);
        }
    } catch (_) { return; }
    if (linkCode === null) return;
    $('teacherCodeForm')?.classList.remove('hidden');
    $('loginForm')?.classList.add('hidden');
    window.almahraAuth.signInTeacherWithCode(linkCode, { link: true });
})();

onAuthStateChanged(auth, async (user) => {
    if (user) {
        // المستخدم مسجّل دخول - نتحقق من دوره
        // ق60: ما دام دخول المعلم بالرمز قائماً (رابط ?k=) يُنتظر أولاً، فلا يُقرأ دور الجلسة القديمة ولا يبدأ boot برمزها المبطَل.
        if (teacherSignInPending) {
            try { await teacherSignInPending; } catch (_) {}
            if (auth.currentUser?.uid !== user.uid) return;   // الجلسة القديمة (مشرف خرج) استُبدلت بالهوية المجهولة
        }
        let userData = await fetchUserData(user.uid);
        if (!userData && teacherSignInPending) {
            try { await teacherSignInPending; } catch (_) {}
            userData = await fetchUserData(user.uid);
        }
        if (auth.currentUser?.uid !== user.uid) return;

        if (!userData || !userData.role) {
            // «ط»: بعد فشل الدخول بالرابط (جلسة قديمة بلا اتصال، أو هوية مجهولة وصلت متأخرة) ← خروج صامت، ويبقى صندوق الاتصال وزره.
            if (teacherLinkFailed) { await signOut(auth).catch(() => {}); return; }
            // لا يوجد دور معتمد لهذا الحساب
            console.warn('⚠️ لا يوجد دور معتمد للمستخدم:', user.email);
            await signOut(auth);
            showLogin();
            showLoginError('حسابك ليس له صلاحيات في البرنامج. اتصل بالمشرف.');
            return;
        }

        // كل شيء صحيح - نحفظ الحالة عالمياً
        window.almahraAuth.currentUser = user;
        window.almahraAuth.currentRole = userData.role;
        window.almahraAuth.currentUserName = userData.name || user.email;
        window.almahraAuth.currentTeacherId = userData.role === 'teacher' ? userData.teacherId : null;

        // تحديث شريط المستخدم في الأعلى
        const userInfo = $('authUserInfo');
        if (userInfo) {
            userInfo.innerHTML = `
                <i class="fas fa-user-circle text-emerald-600"></i>
                <span>${escapeHtml(userData.name || user.email)}</span>
                <span class="text-xs bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full font-bold">${translateRole(userData.role)}</span>
            `;
            userInfo.classList.remove('hidden');
        }

        // إظهار زر الخروج
        const logoutBtn = $('authLogoutBtn');
        if (logoutBtn) logoutBtn.classList.remove('hidden');

        // إخفاء شاشة الدخول
        hideLogin();

        console.log('✅ تم الدخول:', user.email, '| الدور:', userData.role);

        // إشعار البرنامج بجاهزية الحالة (لأي كود ينتظرها)
        window.dispatchEvent(new CustomEvent('almahra-auth-ready', { detail: window.almahraAuth }));

    } else {
        // لا يوجد مستخدم مسجّل
        window.almahraAuth.currentUser = null;
        window.almahraAuth.currentRole = null;
        window.almahraAuth.currentUserName = null;
        window.almahraAuth.currentTeacherId = null;

        const userInfo = $('authUserInfo');
        if (userInfo) userInfo.classList.add('hidden');
        const logoutBtn = $('authLogoutBtn');
        if (logoutBtn) logoutBtn.classList.add('hidden');

        showLogin();
    }
});

// دالة صغيرة لتنظيف النصوص قبل عرضها كـ HTML
function escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// ================================================================
// ربط الأحداث بالنموذج
// ================================================================
document.addEventListener('DOMContentLoaded', () => {
    const form = $('loginForm');
    if (form) form.addEventListener('submit', handleLogin);

    const forgot = $('forgotBtn');
    if (forgot) forgot.addEventListener('click', handleForgotPassword);
    $('loginRoleAdmin')?.addEventListener('click', () => {
        $('loginForm')?.classList.remove('hidden');
        $('teacherCodeForm')?.classList.add('hidden');
        clearLoginError();
    });
    $('loginRoleTeacher')?.addEventListener('click', () => {
        $('teacherCodeForm')?.classList.remove('hidden');
        $('loginForm')?.classList.add('hidden');
        clearLoginError();
    });
    $('teacherCodeForm')?.addEventListener('submit', async e => {
        e.preventDefault(); clearLoginError();
        const btn = $('teacherCodeBtn');
        if (btn) btn.disabled = true;
        await window.almahraAuth.signInTeacherWithCode($('teacherCodeInput')?.value);
        if (btn) btn.disabled = false;
    });
    $('teacherLinkRetry')?.addEventListener('click', () => {
        if (teacherLinkCode) window.almahraAuth.signInTeacherWithCode(teacherLinkCode, { link: true });
    });
    let deniedFlag = null;
    try { deniedFlag = sessionStorage.getItem(TEACHER_DENIED_FLAG); sessionStorage.removeItem(TEACHER_DENIED_FLAG); } catch (_) {}
    if (deniedFlag) { teacherDeniedReloaded = true; showLoginError(TEACHER_CODE_ERROR); }
});

// ق50/ق53: الإبطال = خروج ثم إعادة تحميل (كخروج المشرف)؛ الرسالة تعبر إعادة التحميل بعلامة في sessionStorage
// تُقرأ عند التحميل وتُعرض في #loginError ثم تُمسح. إن رُفض المعلم مرة ثانية في صفحة أُعيد تحميلها بسبب الإبطال
// (أي لم يثبت الخروج) فلا إعادة تحميل أخرى: شاشة الدخول بالرسالة مباشرة، فلا حلقة إعادة تحميل.
window.addEventListener('almahra-teacher-denied', async () => {
    // ق60: رفض يقع أثناء دخول بالرمز (تحديث الرمز لم يكتمل) يُهمل: لا خروج ولا إعادة تحميل؛ بعد اكتماله يقرأ مستمع الدخول الدور ويبدأ boot من جديد.
    if (teacherSignInPending) return;
    if (!window.almahraAuth.isTeacher()) return;
    if (!teacherDeniedReloaded) {
        try { sessionStorage.setItem(TEACHER_DENIED_FLAG, '1'); } catch (_) {}
        await signOut(auth).catch(() => {});
        location.reload();
        return;
    }
    await signOut(auth).catch(() => {});
    showLogin();
    showLoginError(TEACHER_CODE_ERROR);
});
