
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js";

import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    updateProfile
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js";

import {
    getFirestore,
    doc,
    setDoc,
    getDoc,
    addDoc,
    collection,
    query,
    where,
    getDocs,
    updateDoc,
    serverTimestamp,
    orderBy,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js";

import { firebaseConfig } from "./firebase-config.js";

// =====================================
// 1. Firebase Initialization
// =====================================

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

// =====================================
// 2. Global Variables
// =====================================

let currentUser = null;
let currentProfile = null;
let allAdminApps = [];
let stopMessages = null;
let isRegistering = false;

// ضع UID حساب المدير الوحيد من Firebase Authentication هنا
const ADMIN_UID = "GBUAwpvXvHd9b8KsDtsFEYBdPSg1";

function isAdminUser() {
    return !!currentUser &&
        currentUser.uid === ADMIN_UID &&
        currentProfile?.role === "admin";
}

// =====================================
// 3. Countries
// =====================================

const countries = [
    "السودان", "مصر", "السعودية", "الإمارات",
    "قطر", "الكويت", "البحرين", "عُمان",
    "الأردن", "العراق", "تركيا", "أذربيجان",
    "المغرب", "الجزائر", "تونس", "ليبيا",
    "جنوب السودان", "إثيوبيا", "كينيا", "أوغندا",
    "نيجيريا", "المملكة المتحدة",
    "الولايات المتحدة", "كندا", "ألمانيا",
    "فرنسا", "أخرى"
];

// =====================================
// 4. Jobs
// =====================================

const jobs = {

    "الإدارة والأعمال": [
        "مدير إداري",
        "مساعد إداري",
        "مدير موارد بشرية",
        "موظف استقبال",
        "محاسب",
        "مدير مشاريع"
    ],

    "تقنية المعلومات": [
        "مطور مواقع",
        "مطور تطبيقات",
        "مهندس شبكات",
        "مسؤول قواعد بيانات",
        "دعم فني",
        "محلل نظم"
    ],

    "الهندسة": [
        "مهندس مدني",
        "مهندس كهرباء",
        "مهندس ميكانيكا",
        "مهندس معماري"
    ],

    "التعليم والتدريب": [
        "معلم",
        "محاضر",
        "مدرب",
        "مشرف أكاديمي"
    ],

    "الصحة والطب": [
        "طبيب",
        "ممرض",
        "صيدلي",
        "فني مختبر",
        "إداري صحي"
    ],

    "المبيعات والتسويق": [
        "مسؤول تسويق",
        "مندوب مبيعات",
        "مدير تسويق رقمي",
        "خدمة عملاء"
    ],

    "المالية والمحاسبة": [
        "محاسب مالي",
        "مراجع داخلي",
        "محلل مالي",
        "أمين خزينة"
    ],

    "الإعلام والتصميم": [
        "مصمم جرافيك",
        "مصمم UI/UX",
        "محرر محتوى",
        "مصور"
    ],

    "الخدمات والعمليات": [
        "سائق",
        "فني صيانة",
        "مسؤول مخازن",
        "عامل خدمات"
    ]

};

// =====================================
// 5. Helper Functions
// =====================================

const statusClass = s =>
    s === "مقبول" ? "accepted" :
    s === "مرفوض" ? "rejected" :
    s === "مطلوب معلومات إضافية" ? "more" :
    "pending";

const esc = s =>
    String(s ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));

function authMsg(t, ok = false) {
    $("authMessage").textContent = t;
    $("authMessage").className =
        "message" + (ok ? " success" : "");
}

function firebaseError(e) {

    const map = {
        "auth/email-already-in-use":
            "البريد الإلكتروني مستخدم مسبقاً",

        "auth/invalid-email":
            "البريد الإلكتروني غير صحيح",

        "auth/weak-password":
            "كلمة المرور ضعيفة؛ استخدم 6 أحرف على الأقل",

        "auth/invalid-credential":
            "البريد الإلكتروني أو كلمة المرور غير صحيحة",

        "auth/user-not-found":
            "المستخدم غير موجود",

        "auth/wrong-password":
            "كلمة المرور غير صحيحة",

        "auth/too-many-requests":
            "محاولات كثيرة، حاول لاحقاً",

        "auth/operation-not-allowed":
            "طريقة تسجيل الدخول غير مفعلة في Firebase",

        "permission-denied":
            "لا توجد صلاحية للوصول إلى قاعدة البيانات",

        "unavailable":
            "تعذر الاتصال بخدمة Firebase"
    };

    return map[e.code] || "حدث خطأ: " + e.message;
}

function dateOf(ts) {
    return ts?.toDate
        ? ts.toDate().toLocaleDateString("ar")
        : "—";
}

// =====================================
// 6. Initialize Page
// =====================================

countries.forEach(c =>
    $("country").add(new Option(c, c))
);

Object.keys(jobs).forEach(c =>
    $("category").add(new Option(c, c))
);

$("year").textContent = new Date().getFullYear();

// =====================================
// 7. Login / Register Tabs
// =====================================

document.querySelectorAll(".tab").forEach(btn => {

    btn.addEventListener("click", () => {

        document.querySelectorAll(".tab").forEach(x =>
            x.classList.toggle("active", x === btn)
        );

        $("loginForm").classList.toggle(
            "hidden",
            btn.dataset.tab !== "login"
        );

        $("registerForm").classList.toggle(
            "hidden",
            btn.dataset.tab !== "register"
        );

        $("authMessage").textContent = "";

    });

});

// =====================================
// 8. Category and Job Selection
// =====================================

$("category").addEventListener("change", () => {

    $("jobTitle").innerHTML =
        '<option value="">اختر الوظيفة</option>';

    (jobs[$("category").value] || []).forEach(j => {
        $("jobTitle").add(new Option(j, j));
    });

    $("jobTitle").disabled = !$("category").value;

});

// =====================================
// 9. Register New User
// =====================================

$("registerForm").addEventListener("submit", async e => {

    e.preventDefault();

    if (isRegistering) return;

    isRegistering = true;

    authMsg("جارٍ إنشاء الحساب وحفظ بيانات المستخدم...");

    let createdUser = null;

    try {

        const name = $("regName").value.trim();

        const email = $("regEmail").value.trim().toLowerCase();

        const phone = $("regPhone").value.trim();

        const password = $("regPassword").value;

        if (!name || !email || !phone || !password) {
            throw new Error("يرجى إدخال جميع البيانات المطلوبة.");
        }

        // Create Firebase Authentication Account

        const cred = await createUserWithEmailAndPassword(
            auth,
            email,
            password
        );

        createdUser = cred.user;

        // Update User Display Name

        await updateProfile(createdUser, {
            displayName: name
        });

        // Create User Profile in Firestore
        // جميع الحسابات الجديدة تكون user فقط

        const profile = {

            uid: createdUser.uid,

            name: name,

            email: email,

            phone: phone,

            role: "user",

            createdAt: serverTimestamp()

        };

        await setDoc(
            doc(db, "users", createdUser.uid),
            profile
        );

        // Verify User Profile

        const snap = await getDoc(
            doc(db, "users", createdUser.uid)
        );

        if (!snap.exists()) {
            throw new Error(
                "لم يتم العثور على ملف المستخدم بعد الحفظ."
            );
        }

        // Load User Data

        currentUser = createdUser;

        currentProfile = snap.data();

        // Registration Successful

        authMsg("تم إنشاء الحساب بنجاح.", true);

        $("registerForm").reset();

        // Open Dashboard

        showApp();

    } catch (err) {

        console.error("Registration Error:", err);

        if (createdUser) {

            try {
                await signOut(auth);
            } catch (signOutError) {
                console.error(signOutError);
            }

            authMsg(
                "تم إنشاء حساب الدخول، لكن تعذر حفظ ملف المستخدم. " +
                firebaseError(err)
            );

        } else {

            authMsg(firebaseError(err));

        }

    } finally {

        isRegistering = false;

    }

});

// =====================================
// 10. Login
// =====================================

$("loginForm").addEventListener("submit", async e => {

    e.preventDefault();

    authMsg("جارٍ تسجيل الدخول...");

    try {

        const email = $("loginEmail").value.trim().toLowerCase();

        const password = $("loginPassword").value;

        await signInWithEmailAndPassword(
            auth,
            email,
            password
        );

    } catch (err) {

        authMsg(firebaseError(err));

    }

});

// =====================================
// 11. Logout
// =====================================

$("logoutBtn").onclick = async () => {

    try {

        await signOut(auth);

    } catch (err) {

        alert(firebaseError(err));

    }

};

// =====================================
// 12. Authentication State
// =====================================

onAuthStateChanged(auth, async user => {

    currentUser = user;

    if (!user) {

        $("authView").classList.remove("hidden");

        $("appView").classList.add("hidden");

        if (stopMessages) {
            stopMessages();
            stopMessages = null;
        }

        currentProfile = null;

        return;

    }

    // Prevent profile checking during registration

    if (isRegistering) return;

    try {

        const snap = await getDoc(
            doc(db, "users", user.uid)
        );

        if (!snap.exists()) {

            authMsg("تعذر العثور على ملف المستخدم.");

            await signOut(auth);

            return;

        }

        currentProfile = snap.data();

        showApp();

    } catch (err) {

        console.error("Profile Loading Error:", err);

        alert(
            "تعذر تحميل الملف الشخصي: " +
            firebaseError(err)
        );

    }

});

// =====================================
// 13. Show Application Dashboard
// =====================================

function showApp() {

    if (!currentUser || !currentProfile) return;

    $("authView").classList.add("hidden");

    $("appView").classList.remove("hidden");

    // المدير هو UID المحدد فقط
    const admin = isAdminUser();

    const name = currentProfile.name || "مستخدم";

    $("sideName").textContent = name;

    $("topName").textContent = name;

    $("sideRole").textContent = admin
        ? "مدير النظام"
        : "متقدم للوظيفة";

    $("avatarLetter").textContent =
        name.charAt(0);

    $("userNav").classList.toggle("hidden", admin);

    $("adminNav").classList.toggle("hidden", !admin);

    showPage(admin ? "adminPage" : "applyPage");

    if (admin) {

        loadAdminApplications();

    } else {

        loadMyApplications();

    }

    listenMessages(admin);

}

// =====================================
// 14. Navigation
// =====================================

function showPage(id) {

    // منع المتقدم من فتح صفحات المدير
    if (
        ["adminPage", "adminMessagesPage"].includes(id) &&
        !isAdminUser()
    ) {
        id = "applyPage";
    }

    // منع المدير من فتح صفحات المتقدم
    if (
        ["applyPage", "myApplicationsPage", "messagesPage"].includes(id) &&
        isAdminUser()
    ) {
        id = "adminPage";
    }

    document.querySelectorAll(".page").forEach(p => {

        p.classList.toggle(
            "hidden",
            p.id !== id
        );

    });

    document.querySelectorAll(".nav-link").forEach(b => {

        b.classList.toggle(
            "active",
            b.dataset.page === id
        );

    });

    const titles = {

        applyPage: "تقديم طلب وظيفة",

        myApplicationsPage: "طلباتي",

        messagesPage: "الرسائل",

        adminPage: "إدارة طلبات التوظيف",

        adminMessagesPage: "إرسال رسالة"

    };

    $("pageTitle").textContent =
        titles[id] || "لوحة التحكم";

    if (id === "messagesPage") {
        loadUserMessages();
    }

    if (id === "adminMessagesPage") {
        populateMessageUsers();
    }

}

document.querySelectorAll(".nav-link").forEach(b => {

    b.addEventListener("click", () => {

        showPage(b.dataset.page);

    });

});

// =====================================
// 15. Submit Job Application
// =====================================

$("applicationForm").addEventListener("submit", async e => {

    e.preventDefault();

    const msg = $("applicationMessage");

    msg.textContent = "جارٍ إرسال الطلب...";

    msg.className = "message";

    try {

        if (!currentUser || !currentProfile) {
            throw new Error("يجب تسجيل الدخول أولاً.");
        }

        if (isAdminUser()) {
            throw new Error("حساب المدير لا يقدم طلبات توظيف.");
        }

        const data = {

            userId: currentUser.uid,

            applicantName: currentProfile.name,

            email: currentProfile.email,

            phone: currentProfile.phone || "",

            country: $("country").value,

            category: $("category").value,

            jobTitle: $("jobTitle").value,

            qualification: $("qualification").value,

            specialty: $("specialty").value.trim(),

            experience: Number(
                $("experience").value || 0
            ),

            cvUrl: $("cvUrl").value.trim(),

            skills: $("skills").value.trim(),

            coverLetter: $("coverLetter").value.trim(),

            status: "قيد المراجعة",

            createdAt: serverTimestamp(),

            updatedAt: serverTimestamp()

        };

        await addDoc(
            collection(db, "applications"),
            data
        );

        $("applicationForm").reset();

        $("jobTitle").disabled = true;

        msg.textContent =
            "تم إرسال طلبك بنجاح. يمكنك متابعة حالته من صفحة طلباتي.";

        msg.className = "message success";

    } catch (err) {

        msg.textContent =
            "تعذر إرسال الطلب: " + firebaseError(err);

    }

});

// =====================================
// 16. Load My Applications
// =====================================

async function loadMyApplications() {

    try {

        if (!currentUser || isAdminUser()) return;

        const q = query(
            collection(db, "applications"),
            where("userId", "==", currentUser.uid)
        );

        const snap = await getDocs(q);

        const rows = snap.docs.map(d => ({
            id: d.id,
            ...d.data()
        })).sort((a, b) =>
            (b.createdAt?.seconds || 0) -
            (a.createdAt?.seconds || 0)
        );

        $("myApplications").innerHTML = rows.length

            ? `
            <table>
                <thead>
                    <tr>
                        <th>الوظيفة</th>
                        <th>الدولة</th>
                        <th>تاريخ التقديم</th>
                        <th>الحالة</th>
                    </tr>
                </thead>

                <tbody>

                    ${rows.map(a => `

                        <tr>

                            <td>
                                <b>${esc(a.jobTitle)}</b>
                                <br>
                                <small>${esc(a.category)}</small>
                            </td>

                            <td>${esc(a.country)}</td>

                            <td>${dateOf(a.createdAt)}</td>

                            <td>
                                <span class="status ${statusClass(a.status)}">
                                    ${esc(a.status)}
                                </span>
                            </td>

                        </tr>

                    `).join("")}

                </tbody>

            </table>
            `

            : '<div class="empty">لم تقم بإرسال أي طلب حتى الآن.</div>';

    } catch (e) {

        $("myApplications").textContent =
            "تعذر تحميل الطلبات: " + firebaseError(e);

    }

}

// =====================================
// 17. Load Admin Applications
// =====================================

async function loadAdminApplications() {

    try {

        if (!isAdminUser()) {
            throw new Error("غير مصرح بعرض جميع الطلبات.");
        }

        const snap = await getDocs(
            query(
                collection(db, "applications"),
                orderBy("createdAt", "desc")
            )
        );

        allAdminApps = snap.docs.map(d => ({
            id: d.id,
            ...d.data()
        }));

        renderAdminApps();

    } catch (e) {

        $("adminApplications").textContent =
            "تعذر تحميل البيانات. تحقق من قواعد Firestore والفهارس: " +
            firebaseError(e);

    }

}

// =====================================
// 18. Render Admin Applications
// =====================================

function renderAdminApps() {

    if (!isAdminUser()) return;

    const s = $("adminSearch").value.trim().toLowerCase();

    const f = $("statusFilter").value;

    const rows = allAdminApps.filter(a =>

        (!f || a.status === f) &&

        [
            a.applicantName,
            a.email,
            a.jobTitle,
            a.country
        ].some(v =>
            String(v || "").toLowerCase().includes(s)
        )

    );

    $("totalCount").textContent =
        allAdminApps.length;

    $("pendingCount").textContent =
        allAdminApps.filter(
            a => a.status === "قيد المراجعة"
        ).length;

    $("acceptedCount").textContent =
        allAdminApps.filter(
            a => a.status === "مقبول"
        ).length;

    $("rejectedCount").textContent =
        allAdminApps.filter(
            a => a.status === "مرفوض"
        ).length;

    $("adminApplications").innerHTML = rows.length

        ? `
        <table>

            <thead>
                <tr>
                    <th>المتقدم</th>
                    <th>الوظيفة</th>
                    <th>الدولة</th>
                    <th>المؤهل</th>
                    <th>الحالة</th>
                    <th>التفاصيل</th>
                </tr>
            </thead>

            <tbody>

                ${rows.map(a => `

                    <tr>

                        <td>
                            <b>${esc(a.applicantName)}</b>
                            <br>
                            <small>${esc(a.email)}</small>
                        </td>

                        <td>${esc(a.jobTitle)}</td>

                        <td>${esc(a.country)}</td>

                        <td>${esc(a.qualification)}</td>

                        <td>
                            <span class="status ${statusClass(a.status)}">
                                ${esc(a.status)}
                            </span>
                        </td>

                        <td>
                            <button
                                class="table-action"
                                data-detail="${esc(a.id)}">
                                عرض الطلب
                            </button>
                        </td>

                    </tr>

                `).join("")}

            </tbody>

        </table>
        `

        : '<div class="empty">لا توجد طلبات مطابقة.</div>';

    $("adminApplications")
        .querySelectorAll("[data-detail]")
        .forEach(b => {

            b.onclick = () => {

                showApplicationDetail(
                    allAdminApps.find(
                        a => a.id === b.dataset.detail
                    )
                );

            };

        });

}

$("adminSearch").addEventListener(
    "input",
    renderAdminApps
);

$("statusFilter").addEventListener(
    "change",
    renderAdminApps
);

$("refreshAdmin").onclick =
    loadAdminApplications;

// =====================================
// 19. Application Details
// =====================================

function showApplicationDetail(a) {

    if (!isAdminUser() || !a) return;

    const fields = [

        ["الاسم", a.applicantName],

        ["البريد", a.email],

        ["الهاتف", a.phone],

        ["الدولة", a.country],

        ["القسم", a.category],

        ["الوظيفة", a.jobTitle],

        ["المؤهل", a.qualification],

        ["التخصص", a.specialty],

        ["الخبرة", `${a.experience || 0} سنة`],

        ["المهارات", a.skills],

        ["خطاب التقديم", a.coverLetter],

        ["السيرة الذاتية", a.cvUrl]

    ];

    $("modalContent").innerHTML = `

        <h2>تفاصيل طلب التوظيف</h2>

        <div class="detail-grid">

            ${fields.map(([k, v]) => `

                <div class="detail-box">

                    <small>${esc(k)}</small>

                    <b>${esc(v || "—")}</b>

                </div>

            `).join("")}

        </div>

        <div class="form-grid" style="margin-top:18px">

            <label class="span-2">

                تحديث حالة الطلب

                <select id="detailStatus">

                    ${[
                        "قيد المراجعة",
                        "مقبول",
                        "مرفوض",
                        "مطلوب معلومات إضافية"
                    ].map(x => `

                        <option ${a.status === x ? "selected" : ""}>
                            ${x}
                        </option>

                    `).join("")}

                </select>

            </label>

            <div class="span-2 form-actions">

                <button class="btn outline" id="quickMessage">
                    إرسال رسالة للمتقدم
                </button>

                <button class="btn primary" id="saveStatus">
                    حفظ الحالة
                </button>

            </div>

        </div>

        <p id="detailResult" class="message"></p>

    `;

    $("modal").classList.remove("hidden");

    // Update Application Status

    $("saveStatus").onclick = async () => {

        try {

            if (!isAdminUser()) {
                throw new Error("غير مصرح بتعديل الطلب.");
            }

            const status = $("detailStatus").value;

            await updateDoc(
                doc(db, "applications", a.id),
                {
                    status,
                    updatedAt: serverTimestamp()
                }
            );

            $("detailResult").textContent =
                "تم تحديث حالة الطلب.";

            $("detailResult").className =
                "message success";

            await loadAdminApplications();

        } catch (e) {

            $("detailResult").textContent =
                firebaseError(e);

        }

    };

    // Send Message to Applicant

    $("quickMessage").onclick = () => {

        if (!isAdminUser()) return;

        $("modal").classList.add("hidden");

        showPage("adminMessagesPage");

        $("messageUser").value = a.userId;

        $("messageSubject").value =
            "تحديث بخصوص طلب التوظيف";

    };

}

// =====================================
// 20. Close Modal
// =====================================

$("closeModal").onclick = () => {

    $("modal").classList.add("hidden");

};

$("modal").addEventListener("click", e => {

    if (e.target === $("modal")) {

        $("modal").classList.add("hidden");

    }

});

// =====================================
// 21. Populate Admin Message Users
// =====================================

async function populateMessageUsers() {

    try {

        if (!isAdminUser()) {
            throw new Error("غير مصرح بعرض المستخدمين.");
        }

        const snap = await getDocs(
            collection(db, "users")
        );

        const users = snap.docs
            .map(d => ({
                id: d.id,
                ...d.data()
            }))
            .filter(u => u.role !== "admin");

        $("messageUser").innerHTML =

            '<option value="">اختر المتقدم</option>' +

            users.map(u => `

                <option value="${esc(u.id)}">
                    ${esc(u.name)} — ${esc(u.email)}
                </option>

            `).join("");

    } catch (e) {

        $("adminMessageResult").textContent =
            firebaseError(e);

    }

}

// =====================================
// 22. Admin Send Message
// =====================================

$("adminMessageForm").addEventListener("submit", async e => {

    e.preventDefault();

    const out = $("adminMessageResult");

    try {

        if (!isAdminUser()) {

            throw new Error("غير مصرح بإرسال الرسائل.");

        }

        const userId = $("messageUser").value;

        if (!userId) {
            throw new Error("يرجى اختيار المتقدم.");
        }

        await addDoc(
            collection(db, "messages"),
            {

                userId: userId,

                subject: $("messageSubject").value.trim(),

                body: $("messageBody").value.trim(),

                from: "admin",

                createdAt: serverTimestamp(),

                read: false

            }
        );

        out.textContent =
            "تم إرسال الرسالة بنجاح.";

        out.className =
            "message success";

        $("adminMessageForm").reset();

    } catch (err) {

        out.textContent =
            "تعذر إرسال الرسالة: " + firebaseError(err);

        out.className = "message";

    }

});

// =====================================
// 23. Listen to Messages
// =====================================

function listenMessages(admin) {

    if (stopMessages) {

        stopMessages();

        stopMessages = null;

    }

    if (admin || !currentUser) return;

    const q = query(
        collection(db, "messages"),
        where("userId", "==", currentUser.uid)
    );

    stopMessages = onSnapshot(
        q,

        snap => {

            const unread = snap.docs.filter(
                d => !d.data().read
            ).length;

            $("unreadBadge").textContent = unread;

            $("unreadBadge").classList.toggle(
                "hidden",
                !unread
            );

        },

        error => {

            console.error("Messages Listener:", error);

        }
    );

}

// =====================================
// 24. Load User Messages
// =====================================

async function loadUserMessages() {

    try {

        if (!currentUser || isAdminUser()) return;

        const snap = await getDocs(

            query(
                collection(db, "messages"),
                where("userId", "==", currentUser.uid)
            )

        );

        const msgs = snap.docs.map(d => ({
            id: d.id,
            ...d.data()
        })).sort((a, b) =>

            (b.createdAt?.seconds || 0) -
            (a.createdAt?.seconds || 0)

        );

        $("userMessages").innerHTML = msgs.length

            ? msgs.map(m => `

                <article class="message-item">

                    <h3>${esc(m.subject)}</h3>

                    <p>${esc(m.body)}</p>

                    <small>${dateOf(m.createdAt)}</small>

                </article>

            `).join("")

            : '<div class="empty">لا توجد رسائل حالياً.</div>';

        // Mark Messages as Read

        for (const m of msgs.filter(x => !x.read)) {

            await updateDoc(
                doc(db, "messages", m.id),
                {
                    read: true
                }
            );

        }

    } catch (e) {

        $("userMessages").textContent =
            "تعذر تحميل الرسائل: " + firebaseError(e);

    }

}
