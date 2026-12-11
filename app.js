
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js";

import {
  getAuth,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  updateProfile
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js";

import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  addDoc,
  collection,
  query,
  where,
  onSnapshot,
  updateDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js";

import { firebaseConfig, ADMIN_UID } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

const CATEGORIES = [
  "الإدارة والأعمال",
  "تقنية المعلومات",
  "الهندسة",
  "التعليم والتدريب",
  "الصحة والطب",
  "المبيعات والتسويق",
  "المالية والمحاسبة",
  "الإعلام والتصميم",
  "الخدمات والعمليات"
];

const S = {
  user: null,
  profile: null,
  admin: false,
  jobs: [],
  countries: [],
  apps: [],
  messages: [],
  unsub: [],
  selectedJob: null
};

const ADMIN_PAGES = [
  "adminDashboardPage",
  "manageJobsPage",
  "manageCountriesPage",
  "adminApplicationsPage",
  "adminMessagesPage"
];

const USER_PAGES = [
  "searchPage",
  "myApplicationsPage",
  "userMessagesPage",
  "profilePage"
];

function esc(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[c]);
}

function toast(message, type = "success") {
  const el = $("toast");
  el.textContent = message;
  el.className = "toast " + type;

  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    el.classList.add("hidden");
  }, 4000);
}

function stopListeners() {
  S.unsub.forEach(fn => fn());
  S.unsub = [];
}

function listen(ref, callback) {
  const unsub = onSnapshot(ref, callback, error => {
    console.error("Firestore:", error);
    toast("تعذر تحميل البيانات. تحقق من صلاحيات Firebase.", "error");
  });

  S.unsub.push(unsub);
}

function showAuth(mode = "login") {
  $("authView").classList.remove("hidden");
  $("appView").classList.add("hidden");

  $("loginForm").classList.toggle("hidden", mode !== "login");
  $("registerForm").classList.toggle("hidden", mode !== "register");
}

function go(id) {
  if (!S.admin && ADMIN_PAGES.includes(id)) {
    id = "searchPage";
  }

  if (S.admin && USER_PAGES.includes(id)) {
    id = "adminDashboardPage";
  }

  const page = $(id);
  if (!page) return;

  document.querySelectorAll(".page").forEach(p => {
    p.classList.add("hidden");
  });

  page.classList.remove("hidden");

  document.querySelectorAll(".nav-link").forEach(button => {
    button.classList.toggle("active", button.dataset.page === id);
  });

  const active = document.querySelector(`[data-page="${id}"]`);

  $("pageTitle").textContent =
    active?.textContent.trim() ||
    page.querySelector("h2,h3")?.textContent ||
    "لوحة التحكم";

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function showApp() {
  $("authView").classList.add("hidden");
  $("appView").classList.remove("hidden");

  $("sidebar").classList.remove("hidden");

  $("userNav").classList.toggle("hidden", S.admin);
  $("adminNav").classList.toggle("hidden", !S.admin);

  $("sideName").textContent =
    S.profile?.name || S.user.displayName || "مستخدم";

  $("sideEmail").textContent = S.user.email || "";

  $("accountRole").textContent =
    S.admin ? "مدير المنصة" : "مستخدم";

  $("profileDetails").innerHTML = `
    <div class="data-card">
      <p><strong>الاسم:</strong> ${esc(S.profile?.name)}</p>
      <p><strong>البريد الإلكتروني:</strong> ${esc(S.user.email)}</p>
      <p><strong>الهاتف:</strong> ${esc(S.profile?.phone || "")}</p>
    </div>
  `;

  go(S.admin ? "adminDashboardPage" : "searchPage");
}

async function loadProfile(user) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);

  if (!snap.exists()) {
    const data = {
      uid: user.uid,
      name: user.displayName || "",
      email: user.email || "",
      phone: "",
      role: user.uid === ADMIN_UID ? "admin" : "user",
      createdAt: serverTimestamp()
    };

    await setDoc(ref, data);
    return data;
  }

  const data = snap.data();

  if (user.uid === ADMIN_UID && data.role !== "admin") {
    await updateDoc(ref, { role: "admin" });
    data.role = "admin";
  }

  return data;
}

/* تحميل الوظائف والدول والطلبات */

function startListeners() {
  stopListeners();

  listen(collection(db, "jobs"), snap => {
    S.jobs = snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

    renderJobs();
    renderAdminJobs();
    updateStats();
  });

  listen(collection(db, "countries"), snap => {
    S.countries = snap.docs.map(d => ({
      id: d.id,
      ...d.data()
    }));

    renderCountries();
    renderCountryFilters();
  });

  if (S.admin) {
    listen(collection(db, "applications"), snap => {
      S.apps = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));

      renderAdminApplications();
      renderRecentApplications();
      updateStats();
    });
  } else {
    listen(
      query(
        collection(db, "applications"),
        where("userId", "==", S.user.uid)
      ),
      snap => {
        S.apps = snap.docs.map(d => ({
          id: d.id,
          ...d.data()
        }));

        renderMyApplications();
      }
    );

    listen(
      query(
        collection(db, "messages"),
        where("userId", "==", S.user.uid)
      ),
      snap => {
        S.messages = snap.docs.map(d => ({
          id: d.id,
          ...d.data()
        }));

        renderUserMessages();
      }
    );
  }
}

/* البحث والوظائف */

function renderJobs() {
  const search = $("searchInput").value.trim().toLowerCase();
  const country = $("countryFilter").value;
  const category = $("categoryFilter").value;

  const filtered = S.jobs.filter(job => {
    const title = (job.title || "").toLowerCase();
    const description = (job.description || "").toLowerCase();

    return (
      (!search ||
        title.includes(search) ||
        description.includes(search)) &&
      (!country || job.country === country) &&
      (!category || job.category === category)
    );
  });

  $("jobsCount").textContent = filtered.length + " وظيفة";

  $("jobsGrid").innerHTML = filtered.length
    ? filtered.map(job => `
      <article class="job-card">
        <h3>${esc(job.title)}</h3>
        <p>القسم: ${esc(job.category)}</p>
        <p>الدولة: ${esc(job.country)}</p>
        <p>${esc(job.description)}</p>
        <button class="primary-btn" data-apply="${esc(job.id)}">
          التقديم للوظيفة
        </button>
      </article>
    `).join("")
    : "<div class='data-card'>لا توجد وظائف مطابقة لبحثك.</div>";
}

function renderCountryFilters() {
  const filter = $("countryFilter");
  const jobCountry = $("jobCountry");

  const oldFilter = filter.value;
  const oldJobCountry = jobCountry.value;

  filter.innerHTML =
    '<option value="">جميع الدول</option>' +
    S.countries.map(c =>
      `<option value="${esc(c.name)}">${esc(c.name)}</option>`
    ).join("");

  jobCountry.innerHTML =
    '<option value="">اختر الدولة</option>' +
    S.countries.map(c =>
      `<option value="${esc(c.name)}">${esc(c.name)}</option>`
    ).join("");

  filter.value = oldFilter;
  jobCountry.value = oldJobCountry;

  renderJobs();
}

function renderCountries() {
  $("adminCountries").innerHTML = S.countries.length
    ? S.countries.map(c => `
      <div class="data-card">
        <strong>${esc(c.name)}</strong>
        <button class="secondary-btn"
          data-delete-country="${esc(c.id)}">حذف الدولة</button>
      </div>
    `).join("")
    : "<p>لم تتم إضافة دول حتى الآن.</p>";
}

function renderAdminJobs() {
  if (!S.admin) return;

  $("adminJobs").innerHTML = S.jobs.length
    ? S.jobs.map(job => `
      <div class="data-card">
        <strong>${esc(job.title)}</strong>
        <p>${esc(job.category)} - ${esc(job.country)}</p>
        <p>${esc(job.description)}</p>
        <button class="secondary-btn"
          data-delete-job="${esc(job.id)}">حذف الوظيفة</button>
      </div>
    `).join("")
    : "<p>لا توجد وظائف مضافة.</p>";
}

/* طلبات المستخدم */

function statusText(status) {
  return {
    pending: "قيد المراجعة",
    accepted: "مقبول",
    rejected: "مرفوض",
    additional: "مطلوب معلومات إضافية"
  }[status] || status || "قيد المراجعة";
}

function statusClass(status) {
  if (status === "accepted") return "accepted";
  if (status === "rejected") return "rejected";
  return "";
}

function renderMyApplications() {
  $("myApplications").innerHTML = S.apps.length
    ? S.apps.map(a => `
      <div class="data-card">
        <h3>${esc(a.jobTitle)}</h3>
        <p>الدولة: ${esc(a.country)}</p>
        <p>المؤهل: ${esc(a.qualification)}</p>
        <p>التخصص: ${esc(a.specialty)}</p>
        <p>
          الحالة:
          <span class="status ${statusClass(a.status)}">
            ${esc(statusText(a.status))}
          </span>
        </p>
      </div>
    `).join("")
    : "<div class='data-card'>لم تقم بالتقديم لأي وظيفة بعد.</div>";
}

/* الرسائل */

function renderUserMessages() {
  $("userMessages").innerHTML = S.messages.length
    ? S.messages.map(m => `
      <div class="data-card">
        <p>${esc(m.body)}</p>
      </div>
    `).join("")
    : "<div class='data-card'>لا توجد رسائل حتى الآن.</div>";
}

/* لوحة المدير */

function updateStats() {
  if (!S.admin) return;

  $("statJobs").textContent = S.jobs.length;
  $("statApplications").textContent = S.apps.length;

  $("statPending").textContent =
    S.apps.filter(a => a.status === "pending").length;

  $("statAccepted").textContent =
    S.apps.filter(a => a.status === "accepted").length;
}

function renderRecentApplications() {
  const recent = [...S.apps].slice(0, 5);

  $("recentApplications").innerHTML = recent.length
    ? recent.map(a => `
      <div class="data-card">
        <strong>${esc(a.applicantName)}</strong>
        <p>${esc(a.jobTitle)}</p>
        <span class="status">${esc(statusText(a.status))}</span>
      </div>
    `).join("")
    : "<p>لا توجد طلبات حديثة.</p>";
}

function renderAdminApplications() {
  if (!S.admin) return;

  const search = $("adminSearch").value.trim().toLowerCase();

  const filtered = S.apps.filter(a =>
    (a.applicantName || "").toLowerCase().includes(search) ||
    (a.email || "").toLowerCase().includes(search) ||
    (a.jobTitle || "").toLowerCase().includes(search)
  );

  $("adminApplications").innerHTML = filtered.length
    ? filtered.map(a => `
      <div class="data-card">
        <h3>${esc(a.applicantName)}</h3>
        <p>البريد: ${esc(a.email)}</p>
        <p>الهاتف: ${esc(a.phone)}</p>
        <p>الوظيفة: ${esc(a.jobTitle)}</p>
        <p>الدولة: ${esc(a.country)}</p>
        <p>المؤهل: ${esc(a.qualification)}</p>
        <p>التخصص: ${esc(a.specialty)}</p>
        <p>الخبرة: ${esc(a.experience)}</p>
        <p>المهارات: ${esc(a.skills)}</p>
        <p>الرسالة: ${esc(a.coverLetter)}</p>
        <p>UID: ${esc(a.userId)}</p>

        <p>
          الحالة:
          <span class="status ${statusClass(a.status)}">
            ${esc(statusText(a.status))}
          </span>
        </p>

        <button class="primary-btn"
          data-status="${esc(a.id)}"
          data-value="accepted">قبول</button>

        <button class="secondary-btn"
          data-status="${esc(a.id)}"
          data-value="rejected">رفض</button>

        <button class="secondary-btn"
          data-status="${esc(a.id)}"
          data-value="pending">قيد المراجعة</button>

        <button class="secondary-btn"
          data-message-user="${esc(a.userId)}">إرسال رسالة</button>
      </div>
    `).join("")
    : "<div class='data-card'>لا توجد طلبات مطابقة.</div>";
}

/* التسجيل والدخول */

$("showRegister").onclick = () => showAuth("register");
$("showLogin").onclick = () => showAuth("login");

$("loginBtn").onclick = async () => {
  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  if (!email || !password) {
    return toast("أدخل البريد الإلكتروني وكلمة المرور", "error");
  }

  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch (e) {
    console.error(e);
    toast("تعذر تسجيل الدخول. تحقق من البيانات.", "error");
  }
};

$("registerBtn").onclick = async () => {
  const name = $("regName").value.trim();
  const email = $("regEmail").value.trim();
  const phone = $("regPhone").value.trim();
  const password = $("regPassword").value;

  if (!name || !email || !phone || !password) {
    return toast("أكمل جميع البيانات", "error");
  }

  if (password.length < 6) {
    return toast("كلمة المرور يجب ألا تقل عن 6 أحرف", "error");
  }

  try {
    const result = await createUserWithEmailAndPassword(
      auth, email, password
    );

    await updateProfile(result.user, { displayName: name });

    await setDoc(doc(db, "users", result.user.uid), {
      uid: result.user.uid,
      name,
      email,
      phone,
      role: "user",
      createdAt: serverTimestamp()
    });

    toast("تم إنشاء الحساب بنجاح");
  } catch (e) {
    console.error(e);
    toast("تعذر إنشاء الحساب: " + e.message, "error");
  }
};

$("forgotBtn").onclick = async () => {
  const email = $("loginEmail").value.trim();

  if (!email) {
    return toast("أدخل بريدك الإلكتروني أولاً", "error");
  }

  try {
    await sendPasswordResetEmail(auth, email);
    toast("تم إرسال رابط استعادة كلمة المرور");
  } catch (e) {
    console.error(e);
    toast("تعذر إرسال رابط الاستعادة", "error");
  }
};

$("logoutBtn").onclick = async () => {
  try {
    stopListeners();
    await signOut(auth);
  } catch (e) {
    toast("تعذر تسجيل الخروج", "error");
  }
};

/* التنقل */

document.addEventListener("click", e => {
  const nav = e.target.closest("[data-page]");
  if (nav) go(nav.dataset.page);
});

/* البحث */

$("searchBtn").onclick = renderJobs;
$("searchInput").addEventListener("input", renderJobs);
$("countryFilter").addEventListener("change", renderJobs);
$("categoryFilter").addEventListener("change", renderJobs);

$("resetSearch").onclick = () => {
  $("searchInput").value = "";
  $("countryFilter").value = "";
  $("categoryFilter").value = "";
  renderJobs();
};

/* إضافة وظيفة */

$("addJobBtn").onclick = async () => {
  if (!S.admin) return;

  const title = $("jobTitle").value.trim();
  const category = $("jobCategory").value;
  const country = $("jobCountry").value;
  const description = $("jobDescription").value.trim();

  if (!title || !category || !country) {
    return toast("أكمل اسم الوظيفة والقسم والدولة", "error");
  }

  try {
    await addDoc(collection(db, "jobs"), {
      title,
      category,
      country,
      description,
      createdAt: serverTimestamp()
    });

    $("jobTitle").value = "";
    $("jobCategory").value = "";
    $("jobCountry").value = "";
    $("jobDescription").value = "";

    toast("تمت إضافة الوظيفة بنجاح");
  } catch (e) {
    console.error(e);
    toast("تعذرت إضافة الوظيفة: " + e.message, "error");
  }
};

/* إضافة دولة */

$("addCountryBtn").onclick = async () => {
  if (!S.admin) return;

  const name = $("countryName").value.trim();

  if (!name) return toast("اكتب اسم الدولة", "error");

  if (S.countries.some(c => c.name === name)) {
    return toast("هذه الدولة موجودة بالفعل", "error");
  }

  try {
    await addDoc(collection(db, "countries"), {
      name,
      createdAt: serverTimestamp()
    });

    $("countryName").value = "";
    toast("تمت إضافة الدولة");
  } catch (e) {
    console.error(e);
    toast("تعذرت إضافة الدولة", "error");
  }
};

/* فتح نموذج التقديم */

function openApply(jobId) {
  const job = S.jobs.find(j => j.id === jobId);
  if (!job) return;

  S.selectedJob = job;

  $("applyJobName").textContent = job.title;
  $("applyModal").classList.remove("hidden");
}

function closeApply() {
  $("applyModal").classList.add("hidden");
  S.selectedJob = null;
}

$("closeApplyModal").onclick = closeApply;

document.addEventListener("click", e => {
  const apply = e.target.closest("[data-apply]");
  if (apply) openApply(apply.dataset.apply);
});

/* إرسال طلب التوظيف */

$("submitApplication").onclick = async () => {
  if (!S.user || !S.selectedJob) return;

  const job = S.selectedJob;

  const qualification = $("qualification").value.trim();
  const specialty = $("specialty").value.trim();
  const experience = Number($("experience").value || 0);
  const skills = $("skills").value.trim();
  const coverLetter = $("coverLetter").value.trim();

  if (!qualification || !specialty) {
    return toast("أدخل المؤهل الأكاديمي والتخصص", "error");
  }

  const alreadyApplied = S.apps.some(a => a.jobId === job.id);

  if (alreadyApplied) {
    return toast("سبق لك التقديم لهذه الوظيفة", "error");
  }

  try {
    await addDoc(collection(db, "applications"), {
      userId: S.user.uid,
      applicantName: S.profile?.name || S.user.displayName || "",
      email: S.user.email || "",
      phone: S.profile?.phone || "",
      jobId: job.id,
      jobTitle: job.title || "",
      country: job.country || "",
      category: job.category || "",
      qualification,
      specialty,
      experience: Math.max(0, experience),
      skills,
      coverLetter,
      status: "pending",
      createdAt: serverTimestamp()
    });

    closeApply();

    [
      "qualification",
      "specialty",
      "experience",
      "skills",
      "coverLetter"
    ].forEach(id => {
      $(id).value = id === "experience" ? "0" : "";
    });

    toast("تم إرسال طلبك بنجاح");
  } catch (e) {
    console.error(e);
    toast("تعذر إرسال الطلب: " + e.message, "error");
  }
};

/* حذف وظيفة أو دولة وتحديث حالة الطلب */

document.addEventListener("click", async e => {
  const deleteJob = e.target.closest("[data-delete-job]");
  const deleteCountry = e.target.closest("[data-delete-country]");
  const status = e.target.closest("[data-status]");
  const messageUser = e.target.closest("[data-message-user]");

  try {
    if (deleteJob && S.admin) {
      await deleteDoc(doc(db, "jobs", deleteJob.dataset.deleteJob));
      toast("تم حذف الوظيفة");
    }

    if (deleteCountry && S.admin) {
      await deleteDoc(
        doc(db, "countries", deleteCountry.dataset.deleteCountry)
      );
      toast("تم حذف الدولة");
    }

    if (status && S.admin) {
      await updateDoc(
        doc(db, "applications", status.dataset.status),
        {
          status: status.dataset.value,
          updatedAt: serverTimestamp()
        }
      );

      toast("تم تحديث حالة الطلب");
    }

    if (messageUser && S.admin) {
      $("messageUserId").value = messageUser.dataset.messageUser;
      go("adminMessagesPage");
    }
  } catch (e) {
    console.error(e);
    toast("تعذر تنفيذ العملية: " + e.message, "error");
  }
});

/* البحث داخل طلبات المدير */

$("adminSearch").addEventListener("input", renderAdminApplications);

/* إرسال رسالة */

$("sendMessageBtn").onclick = async () => {
  if (!S.admin) return;

  const userId = $("messageUserId").value.trim();
  const body = $("messageBody").value.trim();

  if (!userId || !body) {
    return toast("أدخل UID المستخدم ونص الرسالة", "error");
  }

  try {
    await addDoc(collection(db, "messages"), {
      userId,
      body,
      createdAt: serverTimestamp()
    });

    $("messageBody").value = "";
    toast("تم إرسال الرسالة");
  } catch (e) {
    console.error(e);
    toast("تعذر إرسال الرسالة: " + e.message, "error");
  }
};

/* مراقبة تسجيل الدخول */

onAuthStateChanged(auth, async user => {
  stopListeners();

  S.user = user;
  S.profile = null;
  S.admin = false;
  S.jobs = [];
  S.countries = [];
  S.apps = [];
  S.messages = [];

  if (!user) {
    showAuth("login");
    return;
  }

  try {
    S.admin = user.uid === ADMIN_UID;

    console.log("USER UID:", user.uid);
    console.log("ADMIN UID:", ADMIN_UID);
    console.log("IS ADMIN:", S.admin);

    S.profile = await loadProfile(user);

    showApp();
    startListeners();

  } catch (e) {
    console.error("Account loading error:", e);

    toast(
      "تعذر تحميل الحساب. تحقق من إعدادات Firebase وقواعد البيانات.",
      "error"
    );

    await signOut(auth);
  }
});
