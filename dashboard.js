
import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  updateDoc
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// HTML elements
const userName = document.getElementById("userName");
const dailyGoal = document.getElementById("dailyGoal");
const myStreak = document.getElementById("myStreak");
const dailyPercentage = document.getElementById("dailyPercentage");
const dailyProgressBar = document.getElementById("dailyProgressBar");
const progressMessage = document.getElementById("progressMessage");

const subjectForm = document.getElementById("subjectForm");
const subjectName = document.getElementById("subjectName");
const subjectTarget = document.getElementById("subjectTarget");
const subjectsList = document.getElementById("subjectsList");

const timerSubject = document.getElementById("timerSubject");
const timerDisplay = document.getElementById("timerDisplay");
const startTimerBtn = document.getElementById("startTimerBtn");
const pauseTimerBtn = document.getElementById("pauseTimerBtn");
const finishTimerBtn = document.getElementById("finishTimerBtn");
const timerMessage = document.getElementById("timerMessage");

const subjectReport = document.getElementById("subjectReport");
const totalStudyTime = document.getElementById("totalStudyTime");
const historyDate = document.getElementById("historyDate");
const historyDetails = document.getElementById("historyDetails");
const logoutBtn = document.getElementById("logoutBtn");
const themeToggleBtn = document.getElementById("themeToggleBtn");

let currentUser = null;
let privateRef = null;
let publicRef = null;
let subjects = [];
let dailyGoalHours = 2;

let timerInterval = null;
let timerRunning = false;
let timerStartedAt = 0;
let elapsedSeconds = 0;
let selectedSubjectId = null;
let timerSessionRef = null;
let savingTimer = false;

// Date helper
function getDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getYesterday() {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return getDateKey(date);
}

// Time formatting
function formatTime(seconds) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  return [
    String(hours).padStart(2, "0"),
    String(minutes).padStart(2, "0"),
    String(secs).padStart(2, "0")
  ].join(":");
}

function getElapsedSecondsNow() {
  if (!timerRunning) return elapsedSeconds;

  return elapsedSeconds +
    Math.floor((Date.now() - timerStartedAt) / 1000);
}

async function saveTimerSession() {
  await setDoc(privateRef, {
    activeTimer: {
      subjectId: selectedSubjectId,
      elapsedSeconds: getElapsedSecondsNow(),
      isRunning: timerRunning,
      startedAt: timerRunning ? timerStartedAt : null
    }
  }, { merge: true });
}

function showTimerMessage(message, color = "green") {
  timerMessage.textContent = message;
  timerMessage.style.color = color;
}
// Save private data
async function savePrivateData() {
  await setDoc(privateRef, {
    dailyGoal: dailyGoalHours,
    subjects: subjects,
    todayDate: getDateKey()
  }, { merge: true });
}

// Save daily study history
async function saveDailyHistory(date = getDateKey()) {
  if (!privateRef) return;

  const totalSeconds = subjects.reduce(
    (total, subject) =>
      total + Number(subject.todaySeconds || 0),
    0
  );

  const historyRecord = {
    date,
    dailyGoalHours,
    totalSeconds,
    subjects: subjects.map(subject => ({
      name: subject.name,
      targetHours: Number(subject.targetHours || 0),
      studiedSeconds: Number(subject.todaySeconds || 0)
    })),
    completion: dailyGoalHours > 0
      ? Number(((totalSeconds / (dailyGoalHours * 3600)) * 100).toFixed(2))
      : 0
  };

  const snap = await getDoc(privateRef);

  const oldHistory = snap.exists()
    ? snap.data().history || {}
    : {};

  oldHistory[date] = historyRecord;

  await setDoc(privateRef, {
    history: oldHistory
  }, { merge: true });
}

// Display study history
async function displayHistory(date) {
  if (!privateRef || !date) return;

  try {
    const snap = await getDoc(privateRef);

    historyDetails.innerHTML = "";

    if (!snap.exists()) {
      historyDetails.textContent = "No history found.";
      return;
    }

    const history = snap.data().history || {};
    const record = history[date];

    if (!record) {
      historyDetails.textContent = "No study record found for this date.";
      return;
    }

    const heading = document.createElement("h3");
    heading.textContent = `Study Report: ${record.date}`;

    const goal = document.createElement("p");
    goal.textContent = `Daily Goal: ${record.dailyGoalHours} Hours`;

    const total = document.createElement("p");
    total.textContent =
      `Total Study Time: ${formatTime(record.totalSeconds)}`;

    const percentage = document.createElement("p");
    percentage.textContent =
      `Completion: ${Number(record.completion).toFixed(0)}%`;

    historyDetails.append(heading, goal, total, percentage);

    const subjectHeading = document.createElement("h3");
    subjectHeading.textContent = "Subject Details";
    historyDetails.appendChild(subjectHeading);

    (record.subjects || []).forEach(subject => {
      const item = document.createElement("p");
      item.textContent =
        `${subject.name}: ${formatTime(subject.studiedSeconds)}`;
      historyDetails.appendChild(item);
    });

  } catch (error) {
    console.error("History error:", error);
    historyDetails.textContent = "Could not load history.";
  }
}
// Update dashboard
function updateDashboard() {
  subjectsList.innerHTML = "";
  timerSubject.innerHTML = '<option value="">Select a subject</option>';
  subjectReport.innerHTML = "";

  let totalSeconds = 0;

  subjects.forEach(subject => {
    const seconds = Number(subject.todaySeconds || 0);
    totalSeconds += seconds;

    // Subject list
    const item = document.createElement("div");
    item.className = "subject-item";

    const heading = document.createElement("h3");
    heading.textContent = subject.name;

    const target = document.createElement("p");
    target.textContent = `Target: ${subject.targetHours} hours`;

    const studied = document.createElement("p");
    studied.textContent = `Studied: ${formatTime(seconds)}`;

   
    const editBtn = document.createElement("button");
    editBtn.textContent = "Edit";
    editBtn.type = "button";

    editBtn.addEventListener("click", async () => {
      const newName = prompt("Enter subject name:", subject.name);
      if (newName === null) return;

      const cleanName = newName.trim();

      if (!cleanName) {
        alert("Subject name cannot be empty.");
        return;
      }

      const newTarget = prompt(
        "Enter daily target in hours:",
        subject.targetHours
      );

      if (newTarget === null) return;

      const target = Number(newTarget);

      if (!Number.isFinite(target) || target <= 0 || target > 24) {
        alert("Please enter a valid target between 0.5 and 24 hours.");
        return;
      }

      const duplicate = subjects.some(
        s => s.id !== subject.id &&
        s.name.toLowerCase() === cleanName.toLowerCase()
      );

      if (duplicate) {
        alert("This subject already exists.");
        return;
      }

      subject.name = cleanName;
      subject.targetHours = target;

      try {
        await savePrivateData();
        updateDashboard();
      } catch (error) {
        console.error(error);
        alert("Could not update subject.");
      }
    });

    const deleteBtn = document.createElement("button");
    deleteBtn.textContent = "Delete";
    deleteBtn.type = "button";

    deleteBtn.addEventListener("click", async () => {
      if (!confirm(`Delete ${subject.name}?`)) return;

      subjects = subjects.filter(s => s.id !== subject.id);

      if (selectedSubjectId === subject.id) {
        timerRunning = false;
        clearInterval(timerInterval);
        timerInterval = null;
        elapsedSeconds = 0;
        selectedSubjectId = null;
        timerSubject.disabled = false;
        timerDisplay.textContent = "00:00:00";
      }

      try {
        await savePrivateData();
        updateDashboard();
      } catch (error) {
        console.error(error);
        alert("Could not delete subject.");
      }
    });

    item.append(heading, target, studied, editBtn, deleteBtn);
    subjectsList.appendChild(item);


    // Timer subject option
    const option = document.createElement("option");
    option.value = subject.id;
    option.textContent = subject.name;
    timerSubject.appendChild(option);

    // Subject report
    const report = document.createElement("div");
    const reportName = document.createElement("h3");
    reportName.textContent = subject.name;

    const reportTime = document.createElement("p");
    reportTime.textContent =
      `Studied ${formatTime(seconds)} / Target ${subject.targetHours} hours`;

    const percent = subject.targetHours > 0
      ? Math.min(100, (seconds / (subject.targetHours * 3600)) * 100)
      : 0;

    const progress = document.createElement("progress");
    progress.max = 100;
    progress.value = percent;

    report.append(reportName, reportTime, progress);
    subjectReport.appendChild(report);
  });

  const totalHours = totalSeconds / 3600;
  const percentage = dailyGoalHours > 0
    ? (totalHours / dailyGoalHours) * 100
    : 0;

  totalStudyTime.textContent = `${totalHours.toFixed(2)} Hours`;
  dailyPercentage.textContent =
    `Today's completion: ${percentage.toFixed(0)}%`;

    dailyProgressBar.style.width
     = `${Math.min(100, Math.max(0, percentage))}%`;

  updateStreak(percentage);
}


 // Update streak - show today's progress only
async function updateStreak(percentage) {
  try {
    const publicSnap = await getDoc(publicRef);

    if (!publicSnap.exists()) return;

    const streak = Number(publicSnap.data().streak || 0);

    let status = "Hidden";
    let color = "gray";

    if (percentage >= 100) {
      status = "Green";
      color = "green";
    } else if (percentage >= 80) {
      status = "Yellow";
      color = "#CA8A04";
    } else if (percentage >= 33) {
      status = "Red";
      color = "red";
    }

    myStreak.textContent = `🔥 ${streak} Days`;
    progressMessage.textContent = `${status} progress`;
    progressMessage.style.color = color;

  } catch (error) {
    console.error("Streak display error:", error);
  }
}

// Add subject
subjectForm.addEventListener("submit", async event => {
  event.preventDefault();

  const name = subjectName.value.trim();
  const target = Number(subjectTarget.value);

  if (!name || !Number.isFinite(target) || target <= 0 || target > 24) {
    alert("Please enter a valid subject and target.");
    return;
  }

  const alreadyExists = subjects.some(
    subject => subject.name.toLowerCase() === name.toLowerCase()
  );

  if (alreadyExists) {
    alert("This subject already exists.");
    return;
  }

  subjects.push({
    id: crypto.randomUUID(),
    name,
    targetHours: target,
    todaySeconds: 0
  });

  try {
    await savePrivateData();
    subjectForm.reset();
    updateDashboard();
  } catch (error) {
    console.error(error);
    alert("Could not save subject.");
  }
});

// Change daily goal
dailyGoal.addEventListener("change", async () => {
  dailyGoalHours = Number(dailyGoal.value);

  try {
    await savePrivateData();
    updateDashboard();
  } catch (error) {
    console.error(error);
    alert("Could not save daily goal.");
  }
});

// Timer display
function refreshTimerDisplay() {
  let currentSeconds = elapsedSeconds;

  if (timerRunning) {
    currentSeconds += Math.floor((Date.now() - timerStartedAt) / 1000);
  }

  timerDisplay.textContent = formatTime(currentSeconds);
}

// Start timer
startTimerBtn.addEventListener("click", () => {
  if (timerRunning) return;

  const id = timerSubject.value;

  if (!id) {
    showTimerMessage("Please select a subject.", "red");
    return;
  }

  if (selectedSubjectId && selectedSubjectId !== id && elapsedSeconds > 0) {
    showTimerMessage("Finish the current session before changing subject.", "red");
    return;
  }

  selectedSubjectId = id;
  timerStartedAt = Date.now();
  timerRunning = true;

  timerInterval = setInterval(refreshTimerDisplay, 1000);
  timerSubject.disabled = true;

  showTimerMessage("Study timer started!");
});

// Pause timer
pauseTimerBtn.addEventListener("click", () => {
  if (!timerRunning) return;

  elapsedSeconds += Math.floor((Date.now() - timerStartedAt) / 1000);
  timerRunning = false;

  clearInterval(timerInterval);
  timerInterval = null;

  timerSubject.disabled = false;
  refreshTimerDisplay();

  showTimerMessage("Timer paused.");
});

// Finish and save timer
finishTimerBtn.addEventListener("click", async () => {
  if (timerRunning) {
    elapsedSeconds += Math.floor((Date.now() - timerStartedAt) / 1000);
    timerRunning = false;
    clearInterval(timerInterval);
    timerInterval = null;
  }

  if (!selectedSubjectId || elapsedSeconds <= 0) {
    showTimerMessage("Start studying before saving.", "red");
    return;
  }

  const subject = subjects.find(
    item => item.id === selectedSubjectId
  );

  if (!subject) {
    showTimerMessage("Subject not found.", "red");
    return;
  }

  try {
    finishTimerBtn.disabled = true;

    subject.todaySeconds = Number(subject.todaySeconds || 0) + elapsedSeconds;

    await savePrivateData();
    await
    saveDailyHistory(getDateKey());

    elapsedSeconds = 0;
    selectedSubjectId = null;
    timerSubject.disabled = false;
    timerDisplay.textContent = "00:00:00";

    updateDashboard();
    showTimerMessage("Study time saved successfully!");
  } catch (error) {
    console.error(error);
    showTimerMessage("Could not save study time.", "red");
  } finally {
    finishTimerBtn.disabled = false;
  }
});

// Login and load dashboard
onAuthStateChanged(auth, async user => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  currentUser = user;

  privateRef = doc(db, "privateUsers", user.uid);
  publicRef = doc(db, "users", user.uid);

  try {
    const publicSnap = await getDoc(publicRef);

    if (!publicSnap.exists()) {
      userName.textContent = user.displayName || "Student";
      progressMessage.textContent = "Profile not found. Please contact support.";
      return;
    }

    userName.textContent = `Hello, ${publicSnap.data().name}!`;

   
const privateSnap = await getDoc(privateRef);

if (privateSnap.exists()) {
  const data = privateSnap.data();

  dailyGoalHours = Number(data.dailyGoal || 2);
  subjects = Array.isArray(data.subjects) ? data.subjects : [];

  const today = getDateKey();
  const yesterday = getYesterday();

  // Process the previous day when date changes
  if (data.todayDate !== today) {
    await saveDailyHistory(data.todayDate);
    const previousDate = data.todayDate;
    let streak = Number(publicSnap.data().streak || 0);

    if (previousDate === yesterday) {
      const previousTotalSeconds = subjects.reduce(
        (total, subject) =>
          total + Number(subject.todaySeconds || 0),
        0
      );

      const previousPercentage = dailyGoalHours > 0
        ? (previousTotalSeconds / (dailyGoalHours * 3600)) * 100
        : 0;

      if (previousPercentage >= 33) {
        const dayBeforeYesterday = new Date();
        dayBeforeYesterday.setDate(dayBeforeYesterday.getDate() - 2);

        const previousQualifiedDate = getDateKey(dayBeforeYesterday);

        if (data.lastQualifiedDate !== yesterday) {
          streak = data.lastQualifiedDate === previousQualifiedDate
            ? streak + 1
            : 1;
        }

        await setDoc(privateRef, {
          lastQualifiedDate: yesterday
        }, { merge: true });

      } else {
        streak = 0;
      }

    } else {
      // A full day or more was missed
      streak = 0;
    }

    await updateDoc(publicRef, { streak });

    // Reset today's subject time
    subjects = subjects.map(subject => ({
      ...subject,
      todaySeconds: 0
    }));

    await setDoc(privateRef, {
      subjects,
      todayDate: today
    }, { merge: true });
  }

} else {
  dailyGoalHours = 2;
  subjects = [];

  await setDoc(privateRef, {
    dailyGoal: dailyGoalHours,
    subjects,
    todayDate: getDateKey(),
    lastQualifiedDate: ""
  });
}


    dailyGoal.value = String(dailyGoalHours);
    updateDashboard();

  } catch (error) {
    console.error(error);
    progressMessage.textContent = "Unable to load dashboard.";
  }
});

// History date selection
historyDate.addEventListener("change", () => {
  displayHistory(historyDate.value);
});


// Logout
logoutBtn.addEventListener("click", async () => {
  await signOut(auth);
  window.location.href = "login.html";
});
