// 1) أنشئ مشروعاً في Firebase Console ثم أضف تطبيق Web.
// 2) انسخ إعدادات Firebase من Project settings > Your apps.
// 3) ضع UID حساب المدير في ADMIN_UID بعد إنشاء حساب المدير مرة واحدة.
// لا تضع مفاتيح سرية خاصة بخدمات الخادم في هذا الملف.

export const firebaseConfig = {
  apiKey: "AIzaSyDvcuy6c8iMCcohieKZmcMKzjPNoiXqcYA",
    authDomain: "jobs-c5cc1.firebaseapp.com",
    projectId: "jobs-c5cc1",
    storageBucket: "jobs-c5cc1.firebasestorage.app",
    messagingSenderId: "711579145884",
    appId: "1:711579145884:web:95a53355a6cccd66d97f59",
    measurementId: "G-KE46G0M4V4"

};


// ضع UID حساب المدير الفعلي هنا. هذا ليس بديلاً عن Firestore Security Rules.
export const ADMIN_UID = "kZVS7ZAD5bQwjr8nsjVZkoOw6li2";
