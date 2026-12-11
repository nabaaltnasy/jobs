
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js";

import {
  getAuth, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut,
  onAuthStateChanged, sendPasswordResetEmail,
  updateProfile
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js";

import {
  getFirestore, doc, getDoc, setDoc,
  addDoc, collection, query, where,
  onSnapshot, updateDoc, deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js";

import { firebaseConfig, ADMIN_UID } from "./firebase-config.js";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

const $ = id => document.getElementById(id);

const S = {
  user:null, profile:null, admin:false,
  jobs:[], countries:[], apps:[], messages:[],
  unsub:[]
};

function toast(message,type="success"){
  const el=$("toast");
  el.textContent=message;
  el.className="toast "+type;
  setTimeout(()=>el.classList.add("hidden"),3500);
}

function stop(){
  S.unsub.forEach(fn=>fn());
  S.unsub=[];
}

function esc(value=""){
  return String(value).replace(/[&<>"']/g,c=>({
    "&":"&amp;","<":"&lt;",">":"&gt;",
    '"':"&quot;","'":"&#39;"
  })[c]);
}

function showAuth(mode="login"){
  $("authView").classList.remove("hidden");
  $("appView").classList.add("hidden");
  $("loginForm").classList.toggle("hidden",mode!=="login");
  $("registerForm").classList.toggle("hidden",mode!=="register");
}

function go(id){
  const adminPages=[
    "adminDashboardPage","manageJobsPage",
    "manageCountriesPage","adminApplicationsPage",
    "adminMessagesPage"
  ];

  if(!S.admin && adminPages.includes(id)) id="searchPage";
  if(S.admin && ["searchPage","myApplicationsPage","userMessagesPage","profilePage"].includes(id)){
    id="adminDashboardPage";
  }

  const page=$(id);
  if(!page)return;

  document.querySelectorAll(".page").forEach(p=>p.classList.add("hidden"));
  page.classList.remove("hidden");

  document.querySelectorAll("nav button").forEach(b=>{
    b.classList.toggle("active",b.dataset.page===id);
  });

  const active=document.querySelector(`[data-page="${id}"]`);
  $("pageTitle").textContent=active?active.textContent:page.querySelector("h2")?.textContent||"لوحة التحكم";
}

function showApp(){
  $("authView").classList.add("hidden");
  $("appView").classList.remove("hidden");

  $("userNav").classList.toggle("hidden",S.admin);
  $("adminNav").classList.toggle("hidden",!S.admin);

  $("sideName").textContent=S.profile?.name||S.user.displayName||"مستخدم";
  $("sideEmail").textContent=S.user.email||"";

  $("profileDetails").innerHTML=`
    <div class="data-card">
      <p>الاسم: ${esc(S.profile?.name)}</p>
      <p>البريد: ${esc(S.user.email)}</p>
      <p>الهاتف: ${esc(S.profile?.phone)}</p>
    </div>`;

  go(S.admin?"adminDashboardPage":"searchPage");
}

async function loadProfile(user){
  const ref=doc(db,"users",user.uid);
  const snap=await getDoc(ref);

  if(!snap.exists()){
    const data={
      uid:user.uid,
      name:user.displayName||"",
      email:user.email||"",
      phone:"",
      role:user.uid===ADMIN_UID?"admin":"user",
      createdAt:serverTimestamp()
    };
    await setDoc(ref,data);
    return data;
  }

  const data=snap.data();

  if(user.uid===ADMIN_UID && data.role!=="admin"){
    await updateDoc(ref,{role:"admin"});
    data.role="admin";
  }

  return data;
}

function listen(ref,callback){
  const unsub=onSnapshot(ref,callback,error=>{
    console.error(error);
    toast("تعذر تحميل البيانات. تحقق من صلاحيات قاعدة البيانات.","error");
  });
  S.unsub.push(unsub);
}

function start(){
  stop();

  listen(collection(db,"jobs"),snap=>{
    S.jobs=snap.docs.map(d=>({id:d.id,...d.data()}));
    renderJobs();
    renderAdminJobs();
    stats();
  });

  listen(collection(db,"countries"),snap=>{
    S.countries=snap.docs.map(d=>({id:d.id,...d.data()}));
    renderCountries();
  });

  if(S.admin){
    listen(collection(db,"applications"),snap=>{
      S.apps=snap.docs.map(d=>({id:d.id,...d.data()}));
      renderAdminApps();
      stats();
    });

    listen(collection(db,"users"),snap=>{
      renderRecent();
    });
  }else{
    listen(query(collection(db,"applications"),where("userId","==",S.user.uid)),snap=>{
      S.apps=snap.docs.map(d=>({id:d.id,...d.data()}));
      renderMyApplications();
    });

    listen(query(collection(db,"messages"),where("userId","==",S.user.uid)),snap=>{
      S.messages=snap.docs.map(d=>({id:d.id,...d.data()}));
      renderUserMessages();
    });
  }
}

function stats(){
  $("statJobs").textContent=S.jobs.length;
  $("statApplications").textContent=S.apps.length;
  $("statPending").textContent=S.apps.filter(a=>a.status==="pending").length;
  $("statAccepted").textContent=S.apps.filter(a=>a.status==="accepted").length;
}

function renderJobs(){
  $("jobsGrid").innerHTML=S.jobs.length?S.jobs.map(j=>`
    <article class="job-card">
      <h3>${esc(j.title)}</h3>
      <p>القسم: ${esc(j.category)}</p>
      <p>الدولة: ${esc(j.country)}</p>
      <p>${esc(j.description)}</p>
      <button data-apply="${j.id}">التقديم للوظيفة</button>
    </article>`).join(""):"<p>لا توجد وظائف متاحة حالياً.</p>";
}

function renderMyApplications(){
  $("myApplications").innerHTML=S.apps.length?S.apps.map(a=>`
    <div class="data-card">
      <h3>${esc(a.jobTitle)}</h3>
      <p>الدولة: ${esc(a.country)}</p>
      <p>الحالة: ${esc(a.status)}</p>
    </div>`).join(""):"<p>لم تقم بالتقديم لأي وظيفة بعد.</p>";
}

function renderUserMessages(){
  $("userMessages").innerHTML=S.messages.length?S.messages.map(m=>`
    <div class="data-card">
      <p>${esc(m.body)}</p>
    </div>`).join(""):"<p>لا توجد رسائل.</p>";
}

function renderAdminJobs(){
  if(!S.admin)return;
  $("adminJobs").innerHTML=S.jobs.map(j=>`
    <div class="data-card">
      <strong>${esc(j.title)}</strong>
      <p>${esc(j.category)} - ${esc(j.country)}</p>
      <button data-delete-job="${j.id}">حذف</button>
    </div>`).join("");
}

function renderCountries(){
  $("adminCountries").innerHTML=S.countries.map(c=>`
    <div class="data-card">
      ${esc(c.name)}
      <button data-delete-country="${c.id}">حذف</button>
    </div>`).join("");
}

function renderAdminApps(){
  if(!S.admin)return;
  $("adminApplications").innerHTML=S.apps.map(a=>`
    <div class="data-card">
      <h3>${esc(a.applicantName)}</h3>
      <p>${esc(a.email)}</p>
      <p>الوظيفة: ${esc(a.jobTitle)}</p>
      <p>الدولة: ${esc(a.country)}</p>
      <p>الحالة: ${esc(a.status)}</p>
      <button data-status="${a.id}" data-value="accepted">قبول</button>
      <button data-status="${a.id}" data-value="rejected">رفض</button>
      <button data-status="${a.id}" data-value="pending">قيد المراجعة</button>
    </div>`).join("")||"<p>لا توجد طلبات حتى الآن.</p>";
}

function renderRecent(){
  $("recentApplications").innerHTML=S.apps.slice(0,5).map(a=>`
    <div class="data-card">${esc(a.applicantName)} - ${esc(a.jobTitle)}</div>
  `).join("")||"<p>لا توجد طلبات حديثة.</p>";
}

$("showRegister").onclick=()=>showAuth("register");
$("showLogin").onclick=()=>showAuth("login");

$("loginBtn").onclick=async()=>{
  try{
    await signInWithEmailAndPassword(auth,$("loginEmail").value.trim(),$("loginPassword").value);
  }catch(e){toast("تعذر تسجيل الدخول: "+e.message,"error");}
};

$("registerBtn").onclick=async()=>{
  const name=$("regName").value.trim();
  const email=$("regEmail").value.trim();
  const phone=$("regPhone").value.trim();
  const password=$("regPassword").value;

  if(!name||!email||!password){toast("أكمل البيانات المطلوبة","error");return;}

  try{
    const result=await createUserWithEmailAndPassword(auth,email,password);
    await updateProfile(result.user,{displayName:name});
    await setDoc(doc(db,"users",result.user.uid),{
      uid:result.user.uid,name,email,phone,role:"user",
      createdAt:serverTimestamp()
    });
    toast("تم إنشاء الحساب بنجاح");
  }catch(e){toast("تعذر إنشاء الحساب: "+e.message,"error");}
};

$("forgotBtn").onclick=async()=>{
  const email=$("loginEmail").value.trim();
  if(!email){toast("اكتب البريد الإلكتروني أولاً","error");return;}
  try{
    await sendPasswordResetEmail(auth,email);
    toast("تم إرسال رابط استعادة كلمة المرور");
  }catch(e){toast("تعذر إرسال الرابط: "+e.message,"error");}
};

$("logoutBtn").onclick=()=>signOut(auth);

document.querySelectorAll("[data-page]").forEach(b=>{
  b.addEventListener("click",()=>go(b.dataset.page));
});

$("addJobBtn").onclick=async()=>{
  if(!S.admin)return;
  const title=$("jobTitle").value.trim();
  const category=$("jobCategory").value.trim();
  const country=$("jobCountry").value.trim();
  const description=$("jobDescription").value.trim();

  if(!title){toast("أدخل اسم الوظيفة","error");return;}

  try{
    await addDoc(collection(db,"jobs"),{
      title,category,country,description,
      createdAt:serverTimestamp()
    });
    $("jobTitle").value="";
    $("jobCategory").value="";
    $("jobCountry").value="";
    $("jobDescription").value="";
    toast("تمت إضافة الوظيفة");
  }catch(e){toast("تعذرت إضافة الوظيفة: "+e.message,"error");}
};

$("addCountryBtn").onclick=async()=>{
  if(!S.admin)return;
  const name=$("countryName").value.trim();
  if(!name)return toast("أدخل اسم الدولة","error");
  try{
    await addDoc(collection(db,"countries"),{name,createdAt:serverTimestamp()});
    $("countryName").value="";
    toast("تمت إضافة الدولة");
  }catch(e){toast("تعذرت إضافة الدولة: "+e.message,"error");}
};

$("sendMessageBtn").onclick=async()=>{
  if(!S.admin)return;
  const userId=$("messageUserId").value.trim();
  const body=$("messageBody").value.trim();
  if(!userId||!body)return toast("أدخل UID والرسالة","error");
  try{
    await addDoc(collection(db,"messages"),{
      userId,body,createdAt:serverTimestamp()
    });
    $("messageBody").value="";
    toast("تم إرسال الرسالة");
  }catch(e){toast("تعذر إرسال الرسالة: "+e.message,"error");}
};

document.addEventListener("click",async e=>{
  const apply=e.target.closest("[data-apply]");
  const delJob=e.target.closest("[data-delete-job]");
  const delCountry=e.target.closest("[data-delete-country]");
  const status=e.target.closest("[data-status]");

  try{
    if(apply){
      const job=S.jobs.find(j=>j.id===apply.dataset.apply);
      if(!job)return;
      const existing=S.apps.some(a=>a.jobId===job.id);
      if(existing)return toast("سبق لك التقديم لهذه الوظيفة","error");

      if(!S.profile?.name||!S.user?.email){
        return toast("أكمل بيانات حسابك أولاً","error");
      }

      await addDoc(collection(db,"applications"),{
        userId:S.user.uid,
        applicantName:S.profile.name,
        email:S.user.email,
        phone:S.profile.phone||"",
        jobId:job.id,
        jobTitle:job.title||"",
        country:job.country||"",
        status:"pending",
        createdAt:serverTimestamp()
      });
      toast("تم إرسال طلب التوظيف");
    }

    if(delJob&&S.admin){
      await deleteDoc(doc(db,"jobs",delJob.dataset.deleteJob));
      toast("تم حذف الوظيفة");
    }

    if(delCountry&&S.admin){
      await deleteDoc(doc(db,"countries",delCountry.dataset.deleteCountry));
      toast("تم حذف الدولة");
    }

    if(status&&S.admin){
      await updateDoc(doc(db,"applications",status.dataset.status),{
        status:status.dataset.value,
        updatedAt:serverTimestamp()
      });
      toast("تم تحديث حالة الطلب");
    }
  }catch(err){
    console.error(err);
    toast("حدث خطأ أثناء تنفيذ العملية: "+err.message,"error");
  }
});

onAuthStateChanged(auth,async user=>{
  stop();
  S.user=user;
  S.profile=null;
  S.admin=false;
  S.jobs=[];
  S.apps=[];
  S.messages=[];

  if(!user){
    showAuth("login");
    return;
  }

  try{
    S.admin=user.uid===ADMIN_UID;

    console.log("USER UID:",user.uid);
    console.log("ADMIN UID:",ADMIN_UID);
    console.log("IS ADMIN:",S.admin);

    S.profile=await loadProfile(user);
    showApp();
    start();
  }catch(e){
    console.error(e);
    toast("تعذر تحميل الحساب. تحقق من إعدادات Firebase والصلاحيات.","error");
    await signOut(auth);
  }
});
