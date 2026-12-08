
import { auth } from "./firebase.js";

import {
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

const forgotPasswordForm = document.getElementById("forgotPasswordForm");
const emailInput = document.getElementById("email");
const message = document.getElementById("message");

forgotPasswordForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const email = emailInput.value.trim();

  if (!email) {
    message.textContent = "Please enter your email.";
    message.style.color = "red";
    return;
  }

  try {
    await sendPasswordResetEmail(auth, email);

    message.textContent =
      "If an account exists for this email, a password reset link will be sent.";
    message.style.color = "green";

    forgotPasswordForm.reset();

  } catch (error) {
    console.error("Password reset error:", error);

    message.textContent =
      "Unable to send reset email. Please check your email and try again.";
    message.style.color = "red";
  }
});
