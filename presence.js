// js/presence.js — Live Online/Offline Presence & Typing Status

const PresenceManager = {
  connectedRef: null,
  myPresenceRef: null,
  typingTimeout: null,

  init(uid) {
    if (!uid || !isFirebaseConfigured()) return;

    this.connectedRef = db.ref(".info/connected");
    this.myPresenceRef = db.ref(`presence/${uid}`);
    const userStatusRef = db.ref(`users/${uid}`);

    this.connectedRef.on("value", (snap) => {
      if (snap.val() === true) {
        this.myPresenceRef.onDisconnect().set({
          online: false,
          lastSeen: firebase.database.ServerValue.TIMESTAMP
        });
        userStatusRef.child("online").onDisconnect().set(false);
        userStatusRef.child("lastSeen").onDisconnect().set(firebase.database.ServerValue.TIMESTAMP);

        this.myPresenceRef.set({
          online: true,
          lastSeen: firebase.database.ServerValue.TIMESTAMP
        });
        userStatusRef.update({
          online: true,
          lastSeen: firebase.database.ServerValue.TIMESTAMP
        });
      }
    });
  },

  setOfflineNow(uid) {
    if (!uid || !isFirebaseConfigured()) return;
    db.ref(`presence/${uid}`).set({
      online: false,
      lastSeen: firebase.database.ServerValue.TIMESTAMP
    });
    db.ref(`users/${uid}`).update({
      online: false,
      lastSeen: firebase.database.ServerValue.TIMESTAMP
    });
  },

  listenToUserPresence(uid, callback) {
    if (!uid || !isFirebaseConfigured()) return () => {};
    const ref = db.ref(`presence/${uid}`);
    const handler = (snap) => callback(snap.val() || { online: false, lastSeen: null });
    ref.on("value", handler);
    return () => ref.off("value", handler);
  },

  setTyping(chatId, uid, isTyping) {
    if (!chatId || !uid || !isFirebaseConfigured()) return;
    const typingRef = db.ref(`typing/${chatId}/${uid}`);
    if (isTyping) {
      typingRef.set(true);
      typingRef.onDisconnect().remove();
      clearTimeout(this.typingTimeout);
      this.typingTimeout = setTimeout(() => {
        typingRef.remove();
      }, 2500);
    } else {
      clearTimeout(this.typingTimeout);
      typingRef.remove();
    }
  },

  listenToTyping(chatId, currentUid, callback) {
    if (!chatId || !isFirebaseConfigured()) return () => {};
    const ref = db.ref(`typing/${chatId}`);
    const handler = (snap) => {
      const data = snap.val() || {};
      const activeTypers = Object.keys(data).filter((id) => id !== currentUid && data[id]);
      callback(activeTypers);
    };
    ref.on("value", handler);
    return () => ref.off("value", handler);
  }
};
