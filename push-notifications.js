// CircleX Web + Android native push registration (Firebase Compat SDK 10.12.2)
(() => {
  const PUSH_API = "https://circlex-livekit-server.onrender.com";
  const VAPID_PUBLIC_KEY = "BJ_voeuBox7mNOcdX6ebpd22RN6LpDJdCvT-02lZ69I574xwI7UxsRLtdLgULX9Wu3HUz3bxQQcjZ38h6SGvvBc";

  let pendingNativeToken = "";
  let nativeTokenRegistered = "";

  async function registerPushToken(token, platform) {
    const user = auth?.currentUser;
    if (!user || !token) throw new Error("আগে CircleX-এ লগইন করুন");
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
    if (!pendingNativeToken || !auth?.currentUser) return false;
    if (nativeTokenRegistered === pendingNativeToken) return true;
    await registerPushToken(pendingNativeToken, "android");
    nativeTokenRegistered = pendingNativeToken;
    return true;
  }

  window.addEventListener("circlex-native-fcm-token", event => {
    registerNativeToken(String(event.detail || "")).catch(error => console.warn("Native push registration failed:", error));
  });
  auth?.onAuthStateChanged?.(() => {
    if (pendingNativeToken) registerNativeToken(pendingNativeToken).catch(error => console.warn("Native push registration failed:", error));
  });

  function isNativeAndroidApp() {
    return !!(window.CircleXNative && typeof window.CircleXNative.refreshPushToken === "function");
  }

  async function enableAndroidPush() {
    if (pendingNativeToken && await registerNativeToken(pendingNativeToken)) return true;
    if (!isNativeAndroidApp()) throw new Error("Android native push bridge পাওয়া যায়নি। App-এর নতুন APK ব্যবহার করুন।");

    await new Promise((resolve, reject) => {
      let finished = false;
      const cleanup = () => window.removeEventListener("circlex-native-fcm-token", onToken);
      const timer = setTimeout(() => {
        if (finished) return;
        finished = true;
        cleanup();
        reject(new Error("Android FCM token পাওয়া যায়নি। ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।"));
      }, 15000);
      const onToken = async event => {
        if (finished) return;
        const token = String(event.detail || "");
        if (!token) return;
        try {
          await registerNativeToken(token);
          finished = true;
          clearTimeout(timer);
          cleanup();
          resolve();
        } catch (error) {
          finished = true;
          clearTimeout(timer);
          cleanup();
          reject(error);
        }
      };
      window.addEventListener("circlex-native-fcm-token", onToken);
      try {
        window.CircleXNative.refreshPushToken();
      } catch (error) {
        finished = true;
        clearTimeout(timer);
        cleanup();
        reject(error);
      }
    });
    return true;
  }

  async function enableCircleXPush() {
    const user = auth?.currentUser;
    if (!user) throw new Error("আগে CircleX-এ লগইন করুন");

    // Android APK uses its native FCM token; WebView does not support browser Web Push APIs.
    if (isNativeAndroidApp()) return enableAndroidPush();

    if (!("serviceWorker" in navigator) || !("Notification" in window) || !firebase.messaging) {
      throw new Error("এই browser-এ Web Push সমর্থিত নয়। Android APK ব্যবহার করলে অ্যাপের ভেতর থেকেই Push চালু করুন।");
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
