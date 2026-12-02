importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCNtBOUvAfVKuUasuooN_OydIy0lC3Xxsw",
  authDomain: "circlex-3087d.firebaseapp.com",
  databaseURL: "https://circlex-3087d-default-rtdb.firebaseio.com",
  projectId: "circlex-3087d",
  storageBucket: "circlex-3087d.firebasestorage.app",
  messagingSenderId: "657262126442",
  appId: "1:657262126442:web:e4c0dc49f2999f46477113"
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage(payload => {
  const title = payload.notification?.title || payload.data?.title || "CircleX";
  const options = {
    body: payload.notification?.body || payload.data?.body || "আপনার নতুন মেসেজ এসেছে",
    icon: "/logo.png",
    badge: "/logo.png",
    data: { url: payload.fcmOptions?.link || "/" }
  };
  self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "./", self.registration.scope).href;
  event.waitUntil((async () => {
    const clientsList = await clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const client of clientsList) {
      if ("focus" in client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(target);
        return;
      }
    }
    if (clients.openWindow) await clients.openWindow(target);
  })());
});
