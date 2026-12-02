# CircleX — ২৩টি ফিচারের বাস্তবায়ন অবস্থা

এই branch-এ কিছু UI ও client-side enhancement যোগ হয়েছে। GitHub-এ code থাকা মানেই Firebase/LiveKit-এ production-ready বা 100% tested হওয়া নয়।

| # | ফিচার | বর্তমান অবস্থা |
|---|---|---|
| 1 | Profile card, avatar ও premium banner | আংশিক: profile card/banner UI আছে; bannerURL profile data এবং avatar click path যাচাই দরকার |
| 2 | Group profile close, scroll, add member | আংশিক: modal scroll এবং admin-এর email দিয়ে existing account add + invite request review UI যোগ; live DB rules-এ test বাকি |
| 3 | Incoming call ringtone | অসম্পূর্ণ: app-এ call lifecycle নেই |
| 4 | Notification + ringtone | আংশিক: page open/hidden অবস্থায় browser notification ও tone; permission এবং browser support প্রয়োজন |
| 5 | Settings admin panel | আংশিক: email-based UI check আছে; authoritative admin permission server-side enforce করতে হবে |
| 6 | More emojis | আংশিক: emoji picker-এ বড় emoji set আগে থেকেই আছে |
| 7 | Blocked list/unblock + delete all for me | আংশিক: blocked group list/unblock আগে আছে; current chat-এর delete-for-me action যোগ |
| 8 | Premium badge | আংশিক: premium badge UI আগে থেকেই আছে |
| 9 | Screen sharing + persistent call indicator | অসম্পূর্ণ: LiveKit call integration নেই; অন্য website-এর উপর browser overlay সম্ভব নয় |
| 10 | Premium offline messages | অসম্পূর্ণ: server-side queue/entitlement enforcement নেই |
| 11 | 15-minute undo delete | আংশিক: desktop Ctrl/Cmd+Z এবং Undo button; mobile long-press gesture এবং concurrency handling বাকি |
| 12 | Edit sent message | আংশিক: existing long-press/right-click context menu ও edit flow |
| 13 | App closed/background notifications | অসম্পূর্ণ: FCM, service worker, VAPID এবং push backend setup নেই |
| 14 | Mute all notifications | আংশিক: local preference-based mute |
| 15 | Per-chat mute | আংশিক: local preference-based chat mute |
| 16 | End-to-end encryption | অসম্পূর্ণ: audited key exchange, identity verification, encrypted storage/protocol নেই |
| 17 | Bangla/English language | আংশিক: language selector সেটিংস; সম্পূর্ণ UI translation catalog নেই |
| 18 | Premium message gold background | আংশিক: DOM-based premium message styling; group sender identity matching needs runtime test |
| 19 | Animated click/hover feedback | আংশিক: existing animation stylesheet এবং reduced-motion option |
| 20 | Multiple themes | আংশিক: existing palette switcher এবং dark/light/gold/ocean choices |
| 21 | Gallery থেকে custom chat wallpaper | অসম্পূর্ণ |
| 22 | Email add, unique invite, admin review | আংশিক: email add, invite code/link, pending request review controls যোগ; approval ছাড়া secure join-এর জন্য trusted backend/rules দরকার |
| 23 | Responsive group profile/scroll | আংশিক: modal max-height/overflow ও mobile CSS |

## Group member add: ব্যবহার

1. Group chat খুলুন এবং group header/info button চাপুন।
2. Admin account দিয়ে Group Info খুললে Add member by email panel দেখা যাবে।
3. CircleX-এ আগে থেকে registered থাকা account-এর email লিখে Add member চাপুন।
4. Invite link তৈরি করতে Copy group invite link চাপুন।
5. Admin approval required চালু থাকলে invitee-র request admin-এর কাছে pending হিসেবে আসবে; Accept/Block admin করতে পারবেন।

নোট: এটি browser-side Firebase RTDB integration। আপনার Firebase Rules যদি admin/member writes অনুমোদন না করে, write ব্যর্থ হবে। Production-এ invite acceptance, admin role এবং premium entitlement Cloud Functions বা অন্য trusted server দিয়ে enforce করুন।

## Deploy / verification blockers

- এই repository-র GitHub Actions workflow JavaScript syntax এবং database.rules.json JSON যাচাই করবে; CI run দেখা না পর্যন্ত pass দাবি করা হচ্ছে না।
- Firebase Auth, RTDB, Firestore ও Storage-এর live credentials/rules এবং deployed domain-এর authorized domains যাচাই করা হয়নি।
- LiveKit token issuer আলাদা; media service (LiveKit Cloud বা self-hosted) এবং frontend room client configure করা বাকি।
- App-closed push-এর জন্য Firebase Cloud Messaging, service worker, HTTPS, VAPID এবং notification permission প্রয়োজন।
- True E2EE-কে UI toggle দিয়ে পূরণ করা যায় না; reviewed protocol/key lifecycle ছাড়া message content secure দাবি করা হবে না।
- GitHub Pages শুধু static frontend host করে; Firebase/LiveKit backend configuration আলাদা করে চালু থাকতে হবে।
