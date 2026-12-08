
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyARQlBpLhgRyxFU-_gDhS_hIG6O4LWxpK0",
  authDomain: "goalora-fa3a5.firebaseapp.com",
  projectId: "goalora-fa3a5",
  storageBucket: "goalora-fa3a5.firebasestorage.app",
  messagingSenderId: "697889022016",
  appId: "1:697889022016:web:8a58ef5761b3e67ff63fa5"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
