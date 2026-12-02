
import express from "express";
import cors from "cors";
import admin from "firebase-admin";
import { getDatabase } from "firebase-admin/database";
import { AccessToken } from "livekit-server-sdk";

const required = [
  "LIVEKIT_URL",
  "LIVEKIT_API_KEY",
  "LIVEKIT_API_SECRET",
  "FIREBASE_SERVICE_ACCOUNT_JSON"
];

for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing environment variable: ${key}`);
    process.exit(1);
  }
}

const serviceAccount = JSON.parse(
  process.env.FIREBASE_SERVICE_ACCOUNT_JSON
);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
  databaseURL: process.env.FIREBASE_DATABASE_URL || "https://circlex-3087d-default-rtdb.firebaseio.com"
});

const realtimeDb = getDatabase();
const app = express();

app.use(express.json({ limit: "10kb" }));

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "")
  .split(",")
  .map(x => x.trim())
  .filter(Boolean);

app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed"));
  }
}));

app.get("/", (_req, res) => {
  res.json({
    ok: true,
    service: "CircleX LiveKit Token Server"
  });
});

app.post("/token", async (req, res) => {
  try {
    const auth = req.headers.authorization || "";
    const match = auth.match(/^Bearer (.+)$/i);

    if (!match) {
      return res.status(401).json({
        error: "Firebase login required"
      });
    }

    const decoded = await admin.auth().verifyIdToken(match[1]);
    const uid = decoded.uid;

    const roomName = String(req.body?.roomName || "").trim();

    if (!/^[A-Za-z0-9_-]{3,100}$/.test(roomName)) {
      return res.status(400).json({
        error: "Invalid room name"
      });
    }

    // CircleX stores direct/group membership in Realtime Database, not Firestore chatRooms.
    const [groupMemberSnap, userChatSnap] = await Promise.all([
      realtimeDb.ref(`groups/${roomName}/members/${uid}`).get(),
      realtimeDb.ref(`userChats/${uid}/${roomName}`).get()
    ]);
    const groupRole = groupMemberSnap.val();
    const userChat = userChatSnap.val();
    const isGroupMember = groupRole === "owner" || groupRole === "admin" || groupRole === "member";
    const isDirectMember = userChat && userChat.type === "direct" && typeof userChat.peerId === "string" && userChat.peerId.length > 0;

    if (!isGroupMember && !isDirectMember) {
      return res.status(403).json({
        error: "You are not a member of this chat"
      });
    }

    const token = new AccessToken(
      process.env.LIVEKIT_API_KEY,
      process.env.LIVEKIT_API_SECRET,
      {
        identity: uid,
        ttl: "10m"
      }
    );

    token.addGrant({
      roomJoin: true,
      room: roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true
    });

    const jwt = await token.toJwt();

    res.json({
      token: jwt,
      url: process.env.LIVEKIT_URL
    });

  } catch (error) {
    console.error("Token error:", error.message);

    res.status(401).json({
      error: "Could not create call token"
    });
  }
});

const PORT = process.env.PORT || 10000;

app.listen(PORT, "0.0.0.0", () => {
  console.log(`CircleX server running on port ${PORT}`);
});
