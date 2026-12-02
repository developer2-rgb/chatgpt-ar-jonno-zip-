// CircleX Web Push registration (Firebase Compat SDK 10.12.2)
(() => {
  const PUSH_API = "https://circlex-livekit-server.onrender.com";
  const VAPID_PUBLIC_KEY = "BJ_voeuBox7mNOcdX6ebpd22RN6LpDJdCvT-02lZ69I574xwI7UxsRLtdLgULX9Wu3HUz3bxQQcjZ38h6SGvvBc";

  let pendingNativeToken = "";
  let nativeTokenRegistered = "";

  async function registerPushToken(token, platform) {
    const user = auth?.currentUser;
    if (!user || !token) return false;
    const idToken = await user.getIdToken();
    const response = await fetch(PUSH_API + "/push/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + idToken },
      body: JSON.stringify({ token, platform })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Push registration ব্যর্থ হয়েছে");
    return true;
  }

  async function registerNativeToken(token) {
    pendingNativeToken = token || pendingNativeToken;
    if (!pendingNativeToken || !auth?.currentUser || nativeTokenRegistered === pendingNativeToken) return;
    await registerPushToken(pendingNativeToken, "android");
    nativeTokenRegistered = pendingNativeToken;
  }

  window.addEventListener("circlex-native-fcm-token", event => {
    registerNativeToken(String(event.detail || "")).catch(error => console.warn("Native push registration failed:", error));
  });
  auth?.onAuthStateChanged?.(() => {
    if (pendingNativeToken) registerNativeToken(pendingNativeToken).catch(error => console.warn("Native push registration failed:", error));
  });

  async function enableCircleXPush() {
    const user = auth?.currentUser;
    if (!user) throw new Error("আগে CircleX-এ লগইন করুন");
    if (!("serviceWorker" in navigator) || !("Notification" in window) || !firebase.messaging) {
      throw new Error("এই browser-এ Web Push সমর্থিত নয়");
    }
    const permission = await Notification.requestPermission();
    if (permission !== "granted") throw new Error("Notification permission দেওয়া হয়নি");

    const registration = await navigator.serviceWorker.register(new URL("firebase-messaging-sw.js", window.location.href));
    const messaging = firebase.messaging();
    const token = await messaging.getToken({ vapidKey: VAPID_PUBLIC_KEY, serviceWorkerRegistration: registration });
    if (!token) throw new Error("FCM device token পাওয়া যায়নি");

    await registerPushToken(token, "web");

    messaging.onMessage(payload => {
      const title = payload.notification?.title || payload.data?.title || "CircleX";
      const body = payload.notification?.body || payload.data?.body || "নতুন notification";
      if (typeof showToast === "function") showToast(title + ": " + body, "info");
    });
    return true;
  }

  window.enableCircleXPush = enableCircleXPush;
  document.addEventListener("DOMContentLoaded", () => {
    document.getElementById("enable-push-notifications-btn")?.addEventListener("click", async () => {
      const button = document.getElementById("enable-push-notifications-btn");
      if (button) button.disabled = true;
      try {
        await enableCircleXPush();
        if (button) button.textContent = "✓ Push Notification চালু আছে";
        if (typeof showToast === "function") showToast("এই ডিভাইসে Push Notification চালু হয়েছে", "success");
      } catch (error) {
        if (typeof showToast === "function") showToast(error.message || "Push চালু করা যায়নি", "error");
        if (button) button.disabled = false;
      }
    });
  });
})();
