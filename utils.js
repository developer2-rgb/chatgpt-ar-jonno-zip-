// js/utils.js — Formatting, Toast Alerts, UI Helpers & Dual DB Sync

function showToast(message, type = "info") {
  const container = document.getElementById("toast-container");
  if (!container) return;

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(-8px)";
    toast.style.transition = "all 0.2s ease";
    setTimeout(() => toast.remove(), 220);
  }, 2800);
}

function escapeHTML(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function getInitials(name = "CX") {
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatTime(timestamp) {
  if (!timestamp) return "";
  const date = new Date(Number(timestamp));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatLastSeen(timestamp) {
  if (!timestamp) return "Offline";
  const date = new Date(Number(timestamp));
  if (Number.isNaN(date.getTime())) return "Offline";

  const now = new Date();
  const diffMin = Math.floor((now - date) / 60000);
  if (diffMin < 1) return "Just now";
  if (diffMin < 60) return `${diffMin}m ago`;

  const isToday = date.toDateString() === now.toDateString();
  const timeStr = date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  return isToday ? `Last seen today at ${timeStr}` : `Last seen ${date.toLocaleDateString()} ${timeStr}`;
}

function getDirectChatId(uid1, uid2) {
  return [uid1, uid2].sort().join("_");
}

function applyAvatar(imgEl, fallbackEl, photoURL, name) {
  if (!imgEl || !fallbackEl) return;
  if (photoURL && photoURL.trim()) {
    imgEl.src = photoURL.trim();
    imgEl.classList.remove("hidden");
    fallbackEl.classList.add("hidden");
    imgEl.onerror = () => {
      imgEl.classList.add("hidden");
      fallbackEl.classList.remove("hidden");
      fallbackEl.textContent = getInitials(name);
    };
  } else {
    imgEl.classList.add("hidden");
    fallbackEl.classList.remove("hidden");
    fallbackEl.textContent = getInitials(name);
  }
}

async function syncUserProfileBoth(uid, profileData) {
  if (!uid || !profileData) return;

  if (typeof DB_MODE === "undefined" || DB_MODE === "rtdb" || DB_MODE === "both") {
    await db.ref(`users/${uid}`).update(profileData);
  }

  if (typeof DB_MODE !== "undefined" && (DB_MODE === "firestore" || DB_MODE === "both") && firestore) {
    await firestore.collection("users").doc(uid).set(profileData, { merge: true }).catch(() => {});
  }
}

async function syncMessageBoth(chatId, msgId, msgData) {
  if (!chatId || !msgId || !msgData) return;

  if (typeof DB_MODE === "undefined" || DB_MODE === "rtdb" || DB_MODE === "both") {
    await db.ref(`messages/${chatId}/${msgId}`).set(msgData);
  }

  if (typeof DB_MODE !== "undefined" && (DB_MODE === "firestore" || DB_MODE === "both") && firestore) {
    await firestore
      .collection("chats")
      .doc(chatId)
      .collection("messages")
      .doc(msgId)
      .set(msgData, { merge: true })
      .catch(() => {});
  }
}
