
import { auth, db } from "./firebase.js";

import {
  createUserWithEmailAndPassword,
  updateProfile
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  doc,
  setDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

const signupForm = document.getElementById("signupForm");

signupForm.addEventListener("submit", async function(event) {
  event.preventDefault();

  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const password = document.getElementById("password").value;
  const confirmPassword = document.getElementById("confirmPassword").value;
  const message = document.getElementById("message");

  if (!name || !email || !password || !confirmPassword) {
    message.textContent = "Please fill all fields.";
    message.style.color = "red";
    return;
  }

  if (password.length < 8) {
    message.textContent = "Password must be at least 8 characters.";
    message.style.color = "red";
    return;
  }

  if (password !== confirmPassword) {
    message.textContent = "Passwords do not match!";
    message.style.color = "red";
    return;
  }

  try {
    message.textContent = "Creating your account...";
    message.style.color = "blue";

    const userCredential = await createUserWithEmailAndPassword(
      auth,
      email,
      password
    );

    const user = userCredential.user;

    await updateProfile(user, {
      displayName: name
    });

    await setDoc(doc(db, "users", user.uid), {
      name: name,
      streak: 0
    });

    message.textContent = "Account created successfully!";
    message.style.color = "green";

    signupForm.reset();

    setTimeout(() => {
      window.location.href = "login.html";
    }, 1500);

  } catch (error) {
    console.error("Signup error:", error);

    if (error.code === "auth/email-already-in-use") {
      message.textContent = "This email is already registered.";
    } else if (error.code === "auth/invalid-email") {
      message.textContent = "Please enter a valid email.";
    } else if (error.code === "auth/weak-password") {
      message.textContent = "Please choose a stronger password.";
    } else if (error.code === "permission-denied") {
      message.textContent = "Database permission denied. Check Firestore Rules.";
    } else {
      message.textContent = "Signup failed. Please try again.";
    }

    message.style.color = "red";
  }
});
