// CircleX Firebase Web App configuration (Firebase Compat SDK v10.12.2)
const firebaseConfig = {
  apiKey: "AIzaSyCNtBOUvAfVKuUasuooN_OydIy0lC3Xxsw",
  authDomain: "circlex-3087d.firebaseapp.com",
  databaseURL: "https://circlex-3087d-default-rtdb.firebaseio.com",
  projectId: "circlex-3087d",
  storageBucket: "circlex-3087d.firebasestorage.app",
  messagingSenderId: "657262126442",
  appId: "1:657262126442:web:e4c0dc49f2999f46477113",
  measurementId: "G-VTP7RZGJSY"
};

if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.database();
const firestore = typeof firebase.firestore === "function" ? firebase.firestore() : null;
const storage = typeof firebase.storage === "function" ? firebase.storage() : null;
const DB_MODE = "both";

function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}
