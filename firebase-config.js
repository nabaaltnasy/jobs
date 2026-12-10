
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-app.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-auth.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/12.5.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDvcuy6c8iMCcohieKZmcMKzjPNoiXqcYA",
    authDomain: "jobs-c5cc1.firebaseapp.com",
    projectId: "jobs-c5cc1",
    storageBucket: "jobs-c5cc1.firebasestorage.app",
    messagingSenderId: "711579145884",
    appId: "1:711579145884:web:95a53355a6cccd66d97f59",
    measurementId: "G-KE46G0M4V4"

};


// ضع UID حساب المدير الحقيقي
const ADMIN_UID = "kZVS7ZAD5bQwjr8nsjVZkoOw6li2";

export { firebaseConfig, ADMIN_UID };
