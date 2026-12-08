import { auth, db } from "./firebase.js";

import {
  onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";

import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  getDocs,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

// HTML elements
const myFriendCode = document.getElementById("myFriendCode");
const copyCodeBtn = document.getElementById("copyCodeBtn");
const searchForm = document.getElementById("searchForm");
const friendEmail = document.getElementById("friendEmail");
const searchMessage = document.getElementById("searchMessage");
const receivedRequests = document.getElementById("receivedRequests");
const sentRequests = document.getElementById("sentRequests");
const friendsList = document.getElementById("friendsList");

let currentUser = null;

// Generate a random Friend Code
function generateFriendCode() {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const randomValues = new Uint8Array(16);

  crypto.getRandomValues(randomValues);

  return Array.from(randomValues)
    .map(value => characters[value % characters.length])
    .join("");
}

// Sort UIDs to create a consistent friendship ID
function getFriendshipId(uid1, uid2) {
  return [uid1, uid2].sort().join("_");
}

// Show messages
function showSearchMessage(message, color = "green") {
  searchMessage.textContent = message;
  searchMessage.style.color = color;
}

// Create or load user's Friend Code
async function setupFriendCode() {
  const privateRef = doc(db, "privateUsers", currentUser.uid);
  const privateSnap = await getDoc(privateRef);

  if (privateSnap.exists() && privateSnap.data().friendCode) {
    myFriendCode.textContent = privateSnap.data().friendCode;
    return;
  }

  let code;
  let codeExists = true;

  while (codeExists) {
    code = generateFriendCode();

    const codeSnap = await getDoc(doc(db, "friendCodes", code));
    codeExists = codeSnap.exists();
  }

  await setDoc(doc(db, "friendCodes", code), {
    ownerUid: currentUser.uid
  });

  await setDoc(privateRef, {
    friendCode: code
  }, { merge: true });

  myFriendCode.textContent = code;
}

// Copy Friend Code
copyCodeBtn.addEventListener("click", async () => {
  const code = myFriendCode.textContent;

  if (!code || code === "Generating code...") return;

  try {
    await navigator.clipboard.writeText(code);
    copyCodeBtn.textContent = "Copied!";
  } catch (error) {
    showSearchMessage("Copy failed. Please copy the code manually.", "red");
  }
});

// Send Friend Request
searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (!currentUser) return;

  const code = friendEmail.value.trim().toUpperCase();

  if (!code) {
    showSearchMessage("Please enter a Friend Code.", "red");
    return;
  }

  try {
    const codeSnap = await getDoc(doc(db, "friendCodes", code));

    if (!codeSnap.exists()) {
      showSearchMessage("Friend Code not found.", "red");
      return;
    }

    const targetUid = codeSnap.data().ownerUid;

    if (targetUid === currentUser.uid) {
      showSearchMessage("You cannot send a request to yourself.", "red");
      return;
    }

    const friendshipId = getFriendshipId(currentUser.uid, targetUid);
    const friendshipSnap = await getDoc(
      doc(db, "friendships", friendshipId)
    );

    if (friendshipSnap.exists()) {
      showSearchMessage("You are already friends.", "red");
      return;
    }

    const requestId = `${currentUser.uid}_${targetUid}`;
    const requestRef = doc(db, "friendRequests", requestId);
    const requestSnap = await getDoc(requestRef);

    if (requestSnap.exists()) {
      showSearchMessage("A request already exists between you.", "red");
      return;
    }

    await setDoc(requestRef, {
      fromUid: currentUser.uid,
      toUid: targetUid,
      friendCode:code,
      status: "pending"
    });

    showSearchMessage("Friend request sent successfully!");
    searchForm.reset();

    await loadRequests();

  } catch (error) {
    console.error(error);
    showSearchMessage("Could not send request. Check Firestore Rules.", "red");
  }
});

// Load received and sent requests
async function loadRequests() {
  const receivedQuery = query(
    collection(db, "friendRequests"),
    where("toUid", "==", currentUser.uid)
  );

  const sentQuery = query(
    collection(db, "friendRequests"),
    where("fromUid", "==", currentUser.uid)
  );

  const [receivedSnap, sentSnap] = await Promise.all([
    getDocs(receivedQuery),
    getDocs(sentQuery)
  ]);

  receivedRequests.innerHTML = "";
  sentRequests.innerHTML = "";

  let receivedCount = 0;
  let sentCount = 0;

  receivedSnap.forEach(requestDoc => {
    const request = requestDoc.data();

    if (request.status !== "pending") return;

    receivedCount++;

    const item = document.createElement("div");
    const text = document.createElement("p");
    text.textContent = "Friend request received";

    const acceptBtn = document.createElement("button");
    acceptBtn.textContent = "Accept";
    acceptBtn.type = "button";
    acceptBtn.addEventListener("click", () => acceptRequest(requestDoc.id, request));

    const rejectBtn = document.createElement("button");
    rejectBtn.textContent = "Reject";
    rejectBtn.type = "button";
    rejectBtn.addEventListener("click", () => rejectRequest(requestDoc.id));

    item.append(text, acceptBtn, rejectBtn);
    receivedRequests.appendChild(item);
  });

  sentSnap.forEach(requestDoc => {
    const request = requestDoc.data();

    if (request.status !== "pending") return;

    sentCount++;

    const item = document.createElement("p");
    item.textContent = "Friend request sent — Pending";
    sentRequests.appendChild(item);
  });

  if (receivedCount === 0) {
    receivedRequests.textContent = "No received requests.";
  }

  if (sentCount === 0) {
    sentRequests.textContent = "No pending sent requests.";
  }
}

// Accept request and create friendship together
async function acceptRequest(requestId, request) {
  try {
    const batch = writeBatch(db);

    const requestRef = doc(db, "friendRequests", requestId);
    const friendshipId = getFriendshipId(request.fromUid, request.toUid);
    const friendshipRef = doc(db, "friendships", friendshipId);

    batch.update(requestRef, {
      status: "accepted"
    });

    batch.set(friendshipRef, {
      members: [request.fromUid, request.toUid],
      requestId: requestId
    });

    await batch.commit();

    await loadRequests();
    await loadFriends();

  } catch (error) {
    console.error(error);
    alert("Could not accept request. Please check Firestore Rules.");
  }
}

// Reject request
async function rejectRequest(requestId) {
  try {
    await updateDoc(doc(db, "friendRequests", requestId), {
      status: "rejected"
    });

    await loadRequests();

  } catch (error) {
    console.error(error);
    alert("Could not reject request.");
  }
}

// Load only accepted friends
async function loadFriends() {
  const friendsQuery = query(
    collection(db, "friendships"),
    where("members", "array-contains", currentUser.uid)
  );

  const snapshot = await getDocs(friendsQuery);

  friendsList.innerHTML = "";

  if (snapshot.empty) {
    friendsList.textContent = "You have no friends yet.";
    return;
  }

  for (const friendshipDoc of snapshot.docs) {
    const friendship = friendshipDoc.data();

    const friendUid = friendship.members.find(
      uid => uid !== currentUser.uid
    );

    if (!friendUid) continue;

    const friendSnap = await getDoc(doc(db, "users", friendUid));

    if (!friendSnap.exists()) continue;

    const friend = friendSnap.data();

    const item = document.createElement("div");
    const name = document.createElement("p");

    name.textContent = `${friend.name} 🔥 ${friend.streak} Days`;

    const unfriendBtn = document.createElement("button");
    unfriendBtn.textContent = "Unfriend";
    unfriendBtn.type = "button";

    unfriendBtn.addEventListener("click", async () => {
      if (!confirm("Are you sure you want to unfriend this person?")) return;

      try {
        await deleteDoc(friendshipDoc.ref);
        await loadFriends();
      } catch (error) {
        console.error(error);
        alert("Could not remove friend.");
      }
    });

    item.append(name, unfriendBtn);
    friendsList.appendChild(item);
  }
}

// Check login and start the page
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
    return;
  }

  currentUser = user;

  try {
    await setupFriendCode();
    await loadRequests();
    await loadFriends();
  } catch (error) {
    console.error(error);
    myFriendCode.textContent = "Could not load Friend Code.";
  }
});