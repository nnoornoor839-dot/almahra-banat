// إعدادات مشروع Firebase لمجمع البنات (almahra-banat) — أُنشئ 2026-12-10
// المفاتيح هنا ليست سرّاً (معيار Firebase العلني)
// الأمان الحقيقي يأتي من قواعد Firestore و Authentication

export const firebaseConfig = {
    apiKey: "AIzaSyDQ-4giPB-SBkXZJzITwsdftnguEGqPg1E",
    authDomain: "almahra-banat.firebaseapp.com",
    projectId: "almahra-banat",
    storageBucket: "almahra-banat.firebasestorage.app",
    messagingSenderId: "373654884807",
    appId: "1:373654884807:web:1e8fc5f99af06aa38d09e2"
};

window.ALMAHRA_SITE = { hideTeacherPeriod: true }; // موقع البنات فقط: إخفاء الفترة (العصر/المغرب) بجانب اسم الحلقة في صفحة المعلمة؛ ملف البنين بلا هذا المفتاح فيبقى كما هو
