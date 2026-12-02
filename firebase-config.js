// js/firebase-config.js — CircleX Firebase Config (RTDB + Firestore)

const firebaseConfig = {
  apiKey: "AIzaSyB61GLMozmushEqr_yOYFbwpBEJpBzPjgI",
  authDomain: "circlex-3087d.firebaseapp.com",
  databaseURL: "https://circlex-3087d-default-rtdb.firebaseio.com",
  projectId: "circlex-3087d",
  storageBucket: "circlex-3087d.firebasestorage.app",
  messagingSenderId: "657262126442",
  appId: "1:657262126442:android:d5726cfb97c207a8477113"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

const auth = firebase.auth();
const db = firebase.database();
const firestore = typeof firebase.firestore === "function" ? firebase.firestore() : null;
const storage = typeof firebase.storage === "function" ? firebase.storage() : null;

// "rtdb" | "firestore" | "both"
const DB_MODE = "both";

function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
    !firebaseConfig.apiKey.startsWith("YOUR_") &&
    firebaseConfig.databaseURL &&
    !firebaseConfig.databaseURL.includes("YOUR_PROJECT_ID")
  );
}
