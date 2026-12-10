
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
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
  onSnapshot
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js";

import { firebaseConfig, ADMIN_UID } from "./firebase-config.js";


// =====================================================
// 1. Firebase initialization
// =====================================================

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

const state = {
  user: null,
  isAdmin: false,
  profile: null,
  jobs: [],
  countries: [],
  applications: [],
  users: [],
  messages: [],
  unsubscribers: [],
  currentJob: null,
  lastApplicationId: null
};


// =====================================================
// 2. Status and page titles
// =====================================================

const STATUS = {
  pending: ["قيد المراجعة", "pending"],
  accepted: ["مقبول", "accepted"],
  rejected: ["مرفوض", "rejected"],
  more_info: ["مطلوب معلومات إضافية", "more"]
};

const PAGE_TITLES = {
  searchPage: "البحث عن وظيفة",
  myApplicationsPage: "طلباتي",
  userMessagesPage: "رسائلي",
  profilePage: "حسابي",
  adminDashboardPage: "لوحة التحكم",
  manageJobsPage: "إدارة الوظائف",
  manageCountriesPage: "إدارة الدول",
  adminApplicationsPage: "طلبات التقديم",
  adminMessagesPage: "إرسال رسالة"
};


// =====================================================
// 3. Helper functions
// =====================================================

function toast(message, type = "success") {
  const el = $("toast");

  if (!el) return;

  el.textContent = message;
  el.className = `toast ${type}`;

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    el.classList.add("hidden");
  }, 3800);
}

function showMessage(id, message, type = "error") {
  const el = $(id);

  if (!el) return;

  el.textContent = message;
  el.className = `message ${type}`;
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function cleanText(id) {
  return $(id).value.trim();
}

function money(job) {
  const n = Number(job.salary || 0).toLocaleString("en-US");

  return `${n} ${escapeHTML(job.currency || "USD")} ${escapeHTML(job.salaryPeriod || "شهرياً")}`;
}

function statusHTML(status) {
  const s = STATUS[status] || STATUS.pending;

  return `<span class="status ${s[1]}">${s[0]}</span>`;
}

function dateText(value) {
  if (!value) return "غير محدد";

  const d = value.toDate
    ? value.toDate()
    : new Date(value);

  return isNaN(d.getTime())
    ? "غير محدد"
    : d.toLocaleDateString("ar");
}

function sortedNewest(items) {
  return [...items].sort((a, b) =>
    (b.createdAt?.seconds || 0) -
    (a.createdAt?.seconds || 0)
  );
}


// =====================================================
// 4. Stop Firebase listeners
// =====================================================

function stopListeners() {
  state.unsubscribers.forEach(fn => {
    try {
      fn();
    } catch (err) {
      console.error("Listener unsubscribe error:", err);
    }
  });

  state.unsubscribers = [];
}


// =====================================================
// 5. Real-time Firebase listener
// =====================================================

function listen(path, callback, options = {}) {

  const qref = options.constraints
    ? query(
        collection(db, path),
        ...options.constraints
      )
    : collection(db, path);

  const unsub = onSnapshot(
    qref,

    snap => {

      const items = snap.docs.map(d => ({
        id: d.id,
        ...d.data()
      }));

      callback(items);
    },

    err => {

      console.error(
        "Firebase Listener Error:",
        path,
        err.code,
        err.message
      );

      if (err.code === "permission-denied") {
        toast(
          `لا توجد صلاحية للوصول إلى ${path}. راجع قواعد Firebase.`,
          "error"
        );
      } else {
        toast(
          `تعذر تحديث ${path}: ${err.message}`,
          "error"
        );
      }
    }
  );

  state.unsubscribers.push(unsub);

  return unsub;
}


// =====================================================
// 6. Authentication views
// =====================================================

function showAuth(tab = "login") {

  $("authView").classList.remove("hidden");
  $("appView").classList.add("hidden");
  $("submittedView").classList.add("hidden");

  document.querySelectorAll("[data-auth-tab]").forEach(b => {
    b.classList.toggle(
      "active",
      b.dataset.authTab === tab
    );
  });

  $("loginForm").classList.toggle(
    "hidden",
    tab !== "login"
  );

  $("registerForm").classList.toggle(
    "hidden",
    tab !== "register"
  );
}


function showApp() {

  $("authView").classList.add("hidden");
  $("submittedView").classList.add("hidden");
  $("appView").classList.remove("hidden");

  $("profileName").textContent =
    state.profile?.name ||
    state.user.displayName ||
    state.user.email;

  $("profileAvatar").textContent =
    (state.profile?.name || "م").trim().charAt(0);

  $("profileRole").textContent =
    state.isAdmin ? "مدير النظام" : "متقدم";

  $("userNav").classList.toggle(
    "hidden",
    state.isAdmin
  );

  $("adminNav").classList.toggle(
    "hidden",
    !state.isAdmin
  );

  $("profileEditName").value =
    state.profile?.name || "";

  $("profileEditPhone").value =
    state.profile?.phone || "";

  $("profileEditEmail").value =
    state.user.email || "";

  goTo(
    state.isAdmin
      ? "adminDashboardPage"
      : "searchPage"
  );
}


// =====================================================
// 7. Navigation
// =====================================================

function goTo(pageId) {

  if (!PAGE_TITLES[pageId]) return;

  if (
    state.isAdmin &&
    [
      "searchPage",
      "myApplicationsPage",
      "userMessagesPage",
      "profilePage"
    ].includes(pageId)
  ) return;

  if (
    !state.isAdmin &&
    [
      "adminDashboardPage",
      "manageJobsPage",
      "manageCountriesPage",
      "adminApplicationsPage",
      "adminMessagesPage"
    ].includes(pageId)
  ) return;

  document.querySelectorAll(".page").forEach(p => {
    p.classList.toggle("hidden", p.id !== pageId);
  });

  document.querySelectorAll(".nav-link").forEach(b => {
    b.classList.toggle(
      "active",
      b.dataset.page === pageId
    );
  });

  $("pageTitle").textContent = PAGE_TITLES[pageId];

  if (pageId === "adminDashboardPage") renderDashboard();

  if (pageId === "manageJobsPage") renderAdminJobs();

  if (pageId === "manageCountriesPage") renderCountries();

  if (pageId === "adminApplicationsPage") renderAdminApplications();

  if (pageId === "myApplicationsPage") renderMyApplications();

  if (pageId === "userMessagesPage") renderUserMessages();

  if (pageId === "adminMessagesPage") populateMessageRecipients();
}


function showModal(id) {
  $(id).classList.remove("hidden");
}

function closeModal(id) {
  $(id).classList.add("hidden");
}


// =====================================================
// 8. Authentication events
// =====================================================

document.querySelectorAll("[data-auth-tab]").forEach(btn => {
  btn.addEventListener("click", () => {
    showAuth(btn.dataset.authTab);
  });
});


// Login

$("loginForm").addEventListener("submit", async e => {

  e.preventDefault();

  showMessage("loginMessage", "جارٍ تسجيل الدخول...", "success");

  try {

    await signInWithEmailAndPassword(
      auth,
      cleanText("loginEmail"),
      $("loginPassword").value
    );

    showMessage("loginMessage", "");

  } catch (err) {

    showMessage(
      "loginMessage",
      authError(err)
    );
  }
});


// Register

$("registerForm").addEventListener("submit", async e => {

  e.preventDefault();

  showMessage(
    "registerMessage",
    "جارٍ إنشاء الحساب...",
    "success"
  );

  try {

    const name = cleanText("registerName");
    const phone = cleanText("registerPhone");
    const email = cleanText("registerEmail");

    const cred = await createUserWithEmailAndPassword(
      auth,
      email,
      $("registerPassword").value
    );

    await updateProfile(cred.user, {
      displayName: name
    });

    await setDoc(
      doc(db, "users", cred.user.uid),
      {
        uid: cred.user.uid,
        name,
        phone,
        email,
        role: "user",
        createdAt: serverTimestamp()
      }
    );

    toast("تم إنشاء الحساب بنجاح.");

  } catch (err) {

    console.error("Registration error:", err);

    showMessage(
      "registerMessage",
      authError(err)
    );
  }
});


// Password reset

$("forgotPassword").addEventListener("click", async () => {

  const email = cleanText("loginEmail");

  if (!email) {
    toast("أدخل بريدك الإلكتروني أولاً.", "error");
    return;
  }

  try {

    await sendPasswordResetEmail(auth, email);

    toast("تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك.");

  } catch (err) {

    toast(authError(err), "error");
  }
});


// Authentication error messages

function authError(err) {

  const map = {
    "auth/email-already-in-use": "هذا البريد مسجل مسبقاً.",
    "auth/invalid-email": "البريد الإلكتروني غير صحيح.",
    "auth/weak-password": "كلمة المرور يجب أن تكون 6 أحرف على الأقل.",
    "auth/invalid-credential": "البريد الإلكتروني أو كلمة المرور غير صحيحة.",
    "auth/user-not-found": "لا يوجد حساب بهذا البريد.",
    "auth/wrong-password": "كلمة المرور غير صحيحة.",
    "auth/too-many-requests": "محاولات كثيرة. حاول لاحقاً.",
    "permission-denied": "لا توجد صلاحية للوصول إلى قاعدة البيانات."
  };

  return map[err.code] || err.message || "حدث خطأ غير متوقع.";
}


// Logout

$("logoutBtn").addEventListener("click", async () => {

  stopListeners();

  await signOut(auth);

});


// =====================================================
// 9. Authentication state
// =====================================================

onAuthStateChanged(auth, async user => {

  stopListeners();

  state.jobs = [];
  state.countries = [];
  state.applications = [];
  state.users = [];
  state.messages = [];

  if (!user) {

    state.user = null;
    state.profile = null;
    state.isAdmin = false;

    showAuth();

    return;
  }

  state.user = user;

  try {

    const profileSnap = await getDoc(
      doc(db, "users", user.uid)
    );

    state.isAdmin = user.uid === ADMIN_UID;

    if (!profileSnap.exists()) {

      if (state.isAdmin) {

        const adminProfile = {
          uid: user.uid,
          name: user.displayName || "مدير النظام",
          email: user.email,
          phone: "",
          role: "admin",
          createdAt: serverTimestamp()
        };

        await setDoc(
          doc(db, "users", user.uid),
          adminProfile
        );

        state.profile = {
          ...adminProfile,
          role: "admin"
        };

      } else {

        state.profile = {
          uid: user.uid,
          name: user.displayName || "",
          email: user.email,
          phone: "",
          role: "user"
        };

      }

    } else {

      state.profile = profileSnap.data();

    }

    showApp();

    startDataListeners();

  } catch (err) {

    console.error("Authentication profile error:", err);

    toast(
      "تعذر تحميل ملف الحساب. راجع صلاحيات Firestore وUID المدير.",
      "error"
    );

    await signOut(auth);
  }
});


// =====================================================
// 10. START DATA LISTENERS - FIXED
// =====================================================

function startDataListeners() {

  // Jobs: all signed-in users

  listen("jobs", items => {

    state.jobs = items;

    renderJobs();
    renderAdminJobs();
    updateDashboardStats();

  });


  // Countries: all signed-in users

  listen("countries", items => {

    state.countries = items.sort((a, b) =>
      (a.name || "").localeCompare(
        b.name || "",
        "ar"
      )
    );

    renderCountryOptions();
    renderCountries();

  });


  if (state.isAdmin) {

    // Administrator: all applications

    listen("applications", items => {

      state.applications = sortedNewest(items);

      renderAdminApplications();
      renderDashboard();
      updateDashboardStats();

      $("pendingCount").textContent =
        items.filter(x => x.status === "pending").length;

    });


    // Administrator: all users

    listen("users", items => {

      state.users = items;

      populateMessageRecipients();

    });

  } else {

    // User: only his own applications

    listen(
      "applications",

      items => {

        state.applications = sortedNewest(items);

        renderMyApplications();

        $("myAppCount").textContent =
          state.applications.length;

      },

      {
        constraints: [
          where("userId", "==", state.user.uid)
        ]
      }
    );


    // User: only his own messages

    listen(
      "messages",

      items => {

        state.messages = sortedNewest(items);

        renderUserMessages();

      },

      {
        constraints: [
          where("userId", "==", state.user.uid)
        ]
      }
    );

  }
}


// =====================================================
// 11. Jobs search and display
// =====================================================

function renderCountryOptions() {

  const opts = state.countries.map(c =>
    `<option value="${escapeHTML(c.name)}">${escapeHTML(c.name)}</option>`
  ).join("");

  const filter = $("jobCountryFilter");
  const selected = filter.value;

  filter.innerHTML =
    '<option value="">كل الدول</option>' + opts;

  filter.value = selected;

  const jobCountry = $("jobCountry");
  const old = jobCountry.value;

  jobCountry.innerHTML =
    '<option value="">اختر الدولة</option>' + opts;

  jobCountry.value = old;
}


function filteredJobs() {

  const term = cleanText("jobSearchInput").toLowerCase();

  const country = $("jobCountryFilter").value;

  return state.jobs.filter(j =>

    j.status === "open" &&

    (
      !j.deadline ||
      new Date(j.deadline + "T23:59:59") >= new Date()
    ) &&

    (
      !term ||
      (j.title || "").toLowerCase().includes(term) ||
      (j.description || "").toLowerCase().includes(term) ||
      (j.skills || []).join(" ").toLowerCase().includes(term)
    ) &&

    (
      !country ||
      j.country === country
    )

  );
}


function renderJobs() {

  if (!$("jobsGrid")) return;

  const jobs = filteredJobs();

  $("jobsResultCount").textContent =
    `تم العثور على ${jobs.length} وظيفة`;

  $("jobsGrid").innerHTML = jobs.length

    ? jobs.map(j => `

      <article class="job-card">

        <div class="job-meta">
          <span>📍 ${escapeHTML(j.country)}</span>
          <span>◷ ${escapeHTML(j.experience || 0)} سنة خبرة</span>
        </div>

        <h3>${escapeHTML(j.title)}</h3>

        <div class="salary">${money(j)}</div>

        <p>${escapeHTML(j.description || "لا يوجد وصف إضافي.")}</p>

        <div class="job-meta">
          <span>المؤهل: ${escapeHTML(j.qualification || "غير محدد")}</span>
          <span>آخر موعد: ${dateText(j.deadline)}</span>
        </div>

        <button class="btn primary" data-job-details="${j.id}">
          عرض التفاصيل والتقديم
        </button>

      </article>

    `).join("")

    : '<div class="empty panel">لا توجد وظائف مطابقة حالياً.</div>';

}


$("searchJobsBtn").addEventListener("click", renderJobs);

$("jobSearchInput").addEventListener("input", renderJobs);

$("jobCountryFilter").addEventListener("change", renderJobs);


$("jobsGrid").addEventListener("click", e => {

  const btn = e.target.closest("[data-job-details]");

  if (!btn) return;

  const job = state.jobs.find(
    j => j.id === btn.dataset.jobDetails
  );

  if (job) openJobDetails(job);

});


// =====================================================
// 12. Job details
// =====================================================

function openJobDetails(job) {

  state.currentJob = job;

  const requirements = (job.requirements || []).filter(Boolean);

  const skills = (job.skills || []).filter(Boolean);

  $("jobModalContent").innerHTML = `

    <span class="eyebrow">تفاصيل الوظيفة</span>

    <h2>${escapeHTML(job.title)}</h2>

    <div class="job-meta">
      <span>📍 ${escapeHTML(job.country)}</span>
      <span>المؤهل: ${escapeHTML(job.qualification || "غير محدد")}</span>
      <span>الخبرة: ${escapeHTML(job.experience || 0)} سنة</span>
    </div>

    <h2 class="salary">${money(job)}</h2>

    <h3>وصف الوظيفة</h3>

    <p>${escapeHTML(job.description || "لا يوجد وصف.")}</p>

    <h3>المهارات المطلوبة</h3>

    <p>
      ${
        skills.length
          ? skills.map(escapeHTML).join("، ")
          : "لم تحدد مهارات."
      }
    </p>

    <h3>شروط ومتطلبات التقديم</h3>

    <ul>
      ${
        requirements.length
          ? requirements.map(r => `<li>${escapeHTML(r)}</li>`).join("")
          : "<li>لا توجد شروط إضافية.</li>"
      }
    </ul>

    <p>
      <b>آخر موعد للتقديم:</b>
      ${dateText(job.deadline)}
    </p>

    <button id="applyNowBtn" class="btn primary full">
      تقديم الآن
    </button>

  `;

  showModal("jobModal");

  $("applyNowBtn").addEventListener("click", () => {
    applyForJob(job);
  });

}


// =====================================================
// 13. Apply for a job
// =====================================================

async function applyForJob(job) {

  if (!state.user) {
    toast("سجل الدخول أولاً.", "error");
    return;
  }

  try {

    const duplicate = state.applications.some(
      a => a.jobId === job.id
    );

    if (duplicate) {
      toast("سبق أن قدمت طلباً لهذه الوظيفة.", "error");
      return;
    }

    const profileSnap = await getDoc(
      doc(db, "users", state.user.uid)
    );

    const profile = profileSnap.data() || {};

    if (!profileSnap.exists()) {
      toast("تعذر العثور على ملف المستخدم.", "error");
      return;
    }

    const applicantName =
      profile.name || state.user.displayName || "";

    if (!applicantName) {
      toast("يرجى إكمال اسم المستخدم في حسابك.", "error");
      return;
    }

    const ref = await addDoc(
      collection(db, "applications"),
      {
        userId: state.user.uid,

        applicantName,

        email: state.user.email,

        phone: profile.phone || "",

        jobId: job.id,

        jobTitle: job.title,

        country: job.country,

        salary: job.salary || 0,

        currency: job.currency || "USD",

        status: "pending",

        createdAt: serverTimestamp(),

        updatedAt: serverTimestamp()
      }
    );

    state.lastApplicationId = ref.id;

    closeModal("jobModal");

    $("appView").classList.add("hidden");

    $("submittedView").classList.remove("hidden");

  } catch (err) {

    console.error("Application submission error:", err);

    toast(
      "تعذر إرسال الطلب: " + (err.code || err.message),
      "error"
    );

  }
}


$("backAfterSubmit").addEventListener("click", () => {

  $("submittedView").classList.add("hidden");

  $("appView").classList.remove("hidden");

  goTo("myApplicationsPage");

});


// =====================================================
// 14. User applications
// =====================================================

function renderMyApplications() {

  const el = $("myApplicationsList");

  if (!el) return;

  el.innerHTML = state.applications.length

    ? `

      <div class="table-wrap">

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

            ${state.applications.map(a => `

              <tr>

                <td><b>${escapeHTML(a.jobTitle)}</b></td>

                <td>${escapeHTML(a.country)}</td>

                <td>${dateText(a.createdAt)}</td>

                <td>${statusHTML(a.status)}</td>

              </tr>

            `).join("")}

          </tbody>

        </table>

      </div>

    `

    : '<div class="empty">لم تقدم على أي وظيفة حتى الآن.</div>';

}


// =====================================================
// 15. User messages
// =====================================================

function renderUserMessages() {

  const el = $("userMessagesList");

  if (!el) return;

  el.innerHTML = state.messages.length

    ? state.messages.map(m => `

        <article class="message-item">

          <h3>${escapeHTML(m.subject || "رسالة من الإدارة")}</h3>

          <p>${escapeHTML(m.body || "")}</p>

          <small>${dateText(m.createdAt)}</small>

        </article>

      `).join("")

    : '<div class="empty">لا توجد رسائل حالياً.</div>';

}


// =====================================================
// 16. Update profile
// =====================================================

$("profileForm").addEventListener("submit", async e => {

  e.preventDefault();

  try {

    const name = cleanText("profileEditName");

    const phone = cleanText("profileEditPhone");

    if (!name) {
      toast("يرجى إدخال الاسم.", "error");
      return;
    }

    await updateDoc(
      doc(db, "users", state.user.uid),
      {
        name,
        phone,
        updatedAt: serverTimestamp()
      }
    );

    await updateProfile(state.user, {
      displayName: name
    });

    state.profile = {
      ...state.profile,
      name,
      phone
    };

    showApp();

    toast("تم تحديث بيانات الحساب.");

  } catch (err) {

    console.error("Profile update error:", err);

    toast("تعذر حفظ البيانات: " + err.message, "error");

  }

});


// =====================================================
// 17. Admin jobs management
// =====================================================

$("jobForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!state.isAdmin) return;

  const data = {

    title: cleanText("jobTitle"),

    country: $("jobCountry").value,

    salary: Number($("jobSalary").value),

    currency: $("jobCurrency").value,

    salaryPeriod: $("salaryPeriod").value,

    qualification: cleanText("jobQualification"),

    experience: Number($("jobExperience").value || 0),

    deadline: $("jobDeadline").value || "",

    description: cleanText("jobDescription"),

    skills: cleanText("jobSkills")
      .split(",")
      .map(x => x.trim())
      .filter(Boolean),

    requirements: cleanText("jobRequirements")
      .split("\n")
      .map(x => x.trim())
      .filter(Boolean),

    status: $("jobStatus").value,

    updatedAt: serverTimestamp()

  };

  try {

    const id = cleanText("editJobId");

    if (id) {

      await updateDoc(
        doc(db, "jobs", id),
        data
      );

    } else {

      await addDoc(
        collection(db, "jobs"),
        {
          ...data,
          createdAt: serverTimestamp(),
          createdBy: state.user.uid
        }
      );

    }

    resetJobForm();

    toast(id ? "تم تحديث الوظيفة." : "تمت إضافة الوظيفة.");

  } catch (err) {

    console.error("Job save error:", err);

    toast("تعذر حفظ الوظيفة: " + err.message, "error");

  }

});


function resetJobForm() {

  $("jobForm").reset();

  $("editJobId").value = "";

  $("jobExperience").value = 0;

  $("jobFormTitle").textContent = "إضافة وظيفة جديدة";

  $("saveJobBtn").textContent = "حفظ الوظيفة";

  $("cancelJobEdit").classList.add("hidden");

}


$("cancelJobEdit").addEventListener("click", resetJobForm);


function renderAdminJobs() {

  const el = $("adminJobsList");

  if (!el) return;

  el.innerHTML = state.jobs.length

    ? `

      <div class="table-wrap">

        <table>

          <thead>

            <tr>
              <th>الوظيفة</th>
              <th>الدولة</th>
              <th>الراتب</th>
              <th>الحالة</th>
              <th>الإجراءات</th>
            </tr>

          </thead>

          <tbody>

            ${sortedNewest(state.jobs).map(j => `

              <tr>

                <td><b>${escapeHTML(j.title)}</b></td>

                <td>${escapeHTML(j.country)}</td>

                <td>${money(j)}</td>

                <td>
                  ${
                    j.status === "open"
                      ? '<span class="status accepted">متاحة</span>'
                      : '<span class="status rejected">مغلقة</span>'
                  }
                </td>

                <td>

                  <button class="table-action" data-edit-job="${j.id}">
                    تعديل
                  </button>

                  <button class="table-action" data-toggle-job="${j.id}">
                    ${j.status === "open" ? "إغلاق" : "فتح"}
                  </button>

                  <button class="table-action danger" data-delete-job="${j.id}">
                    حذف
                  </button>

                </td>

              </tr>

            `).join("")}

          </tbody>

        </table>

      </div>

    `

    : '<div class="empty">لم تتم إضافة وظائف بعد.</div>';

}


$("adminJobsList").addEventListener("click", async e => {

  const edit = e.target.closest("[data-edit-job]");

  const toggle = e.target.closest("[data-toggle-job]");

  const del = e.target.closest("[data-delete-job]");


  if (edit) {

    const j = state.jobs.find(
      x => x.id === edit.dataset.editJob
    );

    if (!j) return;

    $("editJobId").value = j.id;

    $("jobTitle").value = j.title || "";

    $("jobCountry").value = j.country || "";

    $("jobSalary").value = j.salary || 0;

    $("jobCurrency").value = j.currency || "USD";

    $("salaryPeriod").value = j.salaryPeriod || "شهرياً";

    $("jobQualification").value = j.qualification || "";

    $("jobExperience").value = j.experience || 0;

    $("jobDeadline").value = j.deadline || "";

    $("jobDescription").value = j.description || "";

    $("jobSkills").value = (j.skills || []).join(", ");

    $("jobRequirements").value = (j.requirements || []).join("\n");

    $("jobStatus").value = j.status || "open";

    $("jobFormTitle").textContent = "تعديل الوظيفة";

    $("saveJobBtn").textContent = "حفظ التعديلات";

    $("cancelJobEdit").classList.remove("hidden");

    window.scrollTo({
      top: 0,
      behavior: "smooth"
    });

  }


  if (toggle) {

    const j = state.jobs.find(
      x => x.id === toggle.dataset.toggleJob
    );

    if (!j) return;

    try {

      await updateDoc(
        doc(db, "jobs", j.id),
        {
          status: j.status === "open" ? "closed" : "open",
          updatedAt: serverTimestamp()
        }
      );

      toast("تم تحديث حالة الوظيفة.");

    } catch (err) {

      console.error(err);

      toast("تعذر تحديث الوظيفة: " + err.message, "error");

    }

  }


  if (del) {

    if (!confirm("هل أنت متأكد من حذف الوظيفة؟")) return;

    try {

      await deleteDoc(
        doc(db, "jobs", del.dataset.deleteJob)
      );

      toast("تم حذف الوظيفة.");

    } catch (err) {

      console.error(err);

      toast("تعذر حذف الوظيفة: " + err.message, "error");

    }

  }

});


// =====================================================
// 18. Countries management
// =====================================================

$("countryForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!state.isAdmin) return;

  const name = cleanText("countryName");

  if (!name) return;

  if (
    state.countries.some(c =>
      (c.name || "").toLowerCase() === name.toLowerCase()
    )
  ) {

    toast("هذه الدولة موجودة بالفعل.", "error");

    return;
  }

  try {

    await addDoc(
      collection(db, "countries"),
      {
        name,
        createdAt: serverTimestamp(),
        createdBy: state.user.uid
      }
    );

    $("countryName").value = "";

    toast("تمت إضافة الدولة.");

  } catch (err) {

    console.error(err);

    toast("تعذرت إضافة الدولة: " + err.message, "error");

  }

});


function renderCountries() {

  const el = $("countriesList");

  if (!el) return;

  el.innerHTML = state.countries.length

    ? state.countries.map(c => `

        <span class="country-chip">

          ${escapeHTML(c.name)}

          <button
            title="حذف الدولة"
            data-delete-country="${c.id}">
            ×
          </button>

        </span>

      `).join("")

    : '<div class="empty">لم تتم إضافة دول بعد.</div>';

}


$("countriesList").addEventListener("click", async e => {

  const b = e.target.closest("[data-delete-country]");

  if (!b) return;

  if (!confirm("حذف الدولة؟ لن يؤثر ذلك تلقائياً على الوظائف القديمة.")) {
    return;
  }

  try {

    await deleteDoc(
      doc(db, "countries", b.dataset.deleteCountry)
    );

    toast("تم حذف الدولة.");

  } catch (err) {

    console.error(err);

    toast("تعذر حذف الدولة: " + err.message, "error");

  }

});


// =====================================================
// 19. Admin applications
// =====================================================

function renderAdminApplications() {

  const el = $("adminApplicationsList");

  if (!el) return;

  const term = ($("applicationSearch")?.value || "").toLowerCase();

  const filter = $("applicationStatusFilter")?.value || "";

  const items = state.applications.filter(a =>

    (!filter || a.status === filter) &&

    (
      !term ||
      [
        a.applicantName,
        a.email,
        a.jobTitle,
        a.country
      ].join(" ").toLowerCase().includes(term)
    )

  );

  el.innerHTML = items.length

    ? `

      <div class="table-wrap">

        <table>

          <thead>

            <tr>
              <th>المتقدم</th>
              <th>الوظيفة</th>
              <th>الدولة</th>
              <th>تاريخ الطلب</th>
              <th>الحالة</th>
              <th>التفاصيل</th>
            </tr>

          </thead>

          <tbody>

            ${items.map(a => `

              <tr>

                <td>
                  <b>${escapeHTML(a.applicantName)}</b>
                  <br>
                  ${escapeHTML(a.email)}
                </td>

                <td>${escapeHTML(a.jobTitle)}</td>

                <td>${escapeHTML(a.country)}</td>

                <td>${dateText(a.createdAt)}</td>

                <td>${statusHTML(a.status)}</td>

                <td>
                  <button
                    class="table-action"
                    data-view-application="${a.id}">
                    مراجعة
                  </button>
                </td>

              </tr>

            `).join("")}

          </tbody>

        </table>

      </div>

    `

    : '<div class="empty">لا توجد طلبات مطابقة.</div>';

}


$("applicationSearch").addEventListener("input", renderAdminApplications);

$("applicationStatusFilter").addEventListener("change", renderAdminApplications);


$("adminApplicationsList").addEventListener("click", e => {

  const b = e.target.closest("[data-view-application]");

  if (!b) return;

  const a = state.applications.find(
    x => x.id === b.dataset.viewApplication
  );

  if (a) openApplicationReview(a);

});


// =====================================================
// 20. Application review
// =====================================================

function openApplicationReview(a) {

  $("applicationModalContent").innerHTML = `

    <span class="eyebrow">مراجعة طلب التقديم</span>

    <h2>${escapeHTML(a.applicantName)}</h2>

    <div class="detail-grid">

      <div class="detail-box">
        <small>البريد الإلكتروني</small>
        <b>${escapeHTML(a.email)}</b>
      </div>

      <div class="detail-box">
        <small>الهاتف</small>
        <b>${escapeHTML(a.phone || "غير مسجل")}</b>
      </div>

      <div class="detail-box">
        <small>الوظيفة</small>
        <b>${escapeHTML(a.jobTitle)}</b>
      </div>

      <div class="detail-box">
        <small>الدولة</small>
        <b>${escapeHTML(a.country)}</b>
      </div>

      <div class="detail-box">
        <small>تاريخ التقديم</small>
        <b>${dateText(a.createdAt)}</b>
      </div>

      <div class="detail-box">
        <small>الحالة الحالية</small>
        <b>${(STATUS[a.status] || STATUS.pending)[0]}</b>
      </div>

    </div>

    <h3>اتخاذ القرار</h3>

    <label>
      سبب القرار / الرسالة

      <textarea
        id="decisionNote"
        rows="4"
        placeholder="اكتب ملاحظاتك للمتقدم...">
      </textarea>

    </label>

    <div class="decision-actions">

      <button
        class="btn success-btn"
        data-decision="accepted"
        data-app-id="${a.id}">
        قبول الطلب
      </button>

      <button
        class="btn danger-btn"
        data-decision="rejected"
        data-app-id="${a.id}">
        رفض الطلب
      </button>

      <button
        class="btn outline"
        data-decision="more_info"
        data-app-id="${a.id}">
        طلب معلومات إضافية
      </button>

    </div>

  `;

  showModal("applicationModal");

}


// =====================================================
// 21. Save administrator decision
// =====================================================

$("applicationModalContent").addEventListener("click", async e => {

  const b = e.target.closest("[data-decision]");

  if (!b) return;

  if (!state.isAdmin) return;

  const id = b.dataset.appId;

  const status = b.dataset.decision;

  const note = $("decisionNote").value.trim();

  const a = state.applications.find(
    x => x.id === id
  );

  if (!a) return;

  const defaults = {

    accepted:
      "تهانينا، تمت الموافقة على طلبك. سنتواصل معك لاستكمال الإجراءات.",

    rejected:
      "نأسف لإبلاغك بأنه لم تتم الموافقة على طلبك لعدم استيفاء الشروط المطلوبة.",

    more_info:
      "يرجى تزويدنا بمعلومات إضافية لاستكمال مراجعة طلبك."

  };

  const body = note || defaults[status];

  const subject = {

    accepted: "تم قبول طلب التوظيف",

    rejected: "نتيجة طلب التوظيف",

    more_info: "مطلوب معلومات إضافية"

  }[status];

  if (!subject) return;

  b.disabled = true;

  try {

    // Update application

    await updateDoc(
      doc(db, "applications", id),
      {
        status,
        decisionNote: body,
        updatedAt: serverTimestamp(),
        reviewedBy: state.user.uid
      }
    );


    // Send in-app message

    await addDoc(
      collection(db, "messages"),
      {
        userId: a.userId,
        applicationId: id,
        subject,
        body,
        type: status,
        createdAt: serverTimestamp(),
        createdBy: state.user.uid
      }
    );


    // Optional email

    await queueEmail(
      a.email,
      subject,
      body
    );


    closeModal("applicationModal");

    toast("تم حفظ القرار وإرسال الرسالة داخل المنصة.");

  } catch (err) {

    console.error("Application decision error:", err);

    toast(
      "تعذر إكمال العملية: " + err.message,
      "error"
    );

  } finally {

    b.disabled = false;

  }

});


// =====================================================
// 22. Email queue
// =====================================================

async function queueEmail(to, subject, body) {

  try {

    await addDoc(
      collection(db, "mail"),
      {
        to: [to],

        message: {
          subject,
          text: body
        }
      }
    );

  } catch (err) {

    console.warn(
      "Email queue unavailable:",
      err
    );

  }

}


// =====================================================
// 23. Administrator messages
// =====================================================

function populateMessageRecipients() {

  const select = $("messageRecipient");

  if (!select) return;

  const current = select.value;

  select.innerHTML =
    '<option value="">اختر المتقدم</option>' +

    state.users
      .filter(u => u.role !== "admin")
      .map(u => `

        <option value="${u.uid}">
          ${escapeHTML(u.name || u.email)}
          — ${escapeHTML(u.email)}
        </option>

      `).join("");

  select.value = current;

}


$("adminMessageForm").addEventListener("submit", async e => {

  e.preventDefault();

  if (!state.isAdmin) return;

  const uid = $("messageRecipient").value;

  const user = state.users.find(
    u => u.uid === uid
  );

  if (!user) {

    toast("اختر متقدماً صحيحاً.", "error");

    return;
  }

  const subject = cleanText("messageSubject");

  const body = cleanText("messageBody");

  const type = $("messageType").value;

  try {

    await addDoc(
      collection(db, "messages"),
      {
        userId: uid,
        subject,
        body,
        type,
        createdAt: serverTimestamp(),
        createdBy: state.user.uid
      }
    );

    if ($("sendEmailCopy").checked) {

      await queueEmail(
        user.email,
        subject,
        body
      );

    }

    $("adminMessageForm").reset();

    toast("تم إرسال الرسالة إلى حساب المستخدم.");

  } catch (err) {

    console.error("Message error:", err);

    toast("تعذر إرسال الرسالة: " + err.message, "error");

  }

});


// =====================================================
// 24. Dashboard
// =====================================================

function updateDashboardStats() {

  if (!state.isAdmin) return;

  $("statJobs").textContent =
    state.jobs.filter(j => j.status === "open").length;

  $("statApplications").textContent =
    state.applications.length;

  $("statPending").textContent =
    state.applications.filter(a => a.status === "pending").length;

  $("statAccepted").textContent =
    state.applications.filter(a => a.status === "accepted").length;

}


function renderDashboard() {

  if (!state.isAdmin) return;

  updateDashboardStats();

  const latest = state.applications.slice(0, 5);

  $("recentApplications").innerHTML = latest.length

    ? `

      <div class="table-wrap">

        <table>

          <thead>

            <tr>
              <th>المتقدم</th>
              <th>الوظيفة</th>
              <th>الحالة</th>
            </tr>

          </thead>

          <tbody>

            ${latest.map(a => `

              <tr>

                <td>${escapeHTML(a.applicantName)}</td>

                <td>${escapeHTML(a.jobTitle)}</td>

                <td>${statusHTML(a.status)}</td>

              </tr>

            `).join("")}

          </tbody>

        </table>

      </div>

    `

    : '<div class="empty">لا توجد طلبات حتى الآن.</div>';

}


// =====================================================
// 25. Navigation and modals
// =====================================================

document.querySelectorAll(".nav-link").forEach(b => {

  b.addEventListener("click", () => {
    goTo(b.dataset.page);
  });

});


document.querySelectorAll("[data-goto]").forEach(b => {

  b.addEventListener("click", () => {
    goTo(b.dataset.goto);
  });

});


document.querySelectorAll("[data-close-modal]").forEach(b => {

  b.addEventListener("click", () => {
    closeModal(b.dataset.closeModal);
  });

});


document.querySelectorAll(".modal").forEach(m => {

  m.addEventListener("click", e => {

    if (e.target === m) {
      m.classList.add("hidden");
    }

  });

});
