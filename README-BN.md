# CircleX — Premium Chat App

এই ZIP-এ আপনার দেওয়া CircleX HTML/CSS/JavaScript/Firebase project সাজিয়ে feature update করা হয়েছে।

## চালানোর নিয়ম
1. ZIP extract করুন।
2. Firebase Console-এ Authentication থেকে Email/Password চালু রাখুন।
3. Realtime Database ও Firebase Storage চালু রাখুন।
4. `js/firebase-config.js`-এ আপনার Firebase project configuration যাচাই করুন।
5. পুরো folder-টি Firebase Hosting / Netlify / Vercel-এর static hosting-এ publish করুন। Local test-এর জন্য VS Code Live Server ব্যবহার করতে পারেন। `file://` দিয়ে খুললে Firebase auth/media permission ঠিকমতো কাজ নাও করতে পারে।

## যুক্ত করা ফিচার
- Profile picture gallery upload ও clipboard paste
- Premium user-এর profile banner upload/change
- Group logo, description, group name edit
- Owner/Admin/Member role display ও admin promote/remove
- Owner role স্থায়ী; অন্য admin owner-কে remove/demote করতে পারে না
- Group member block/unblock ও Only Admin Can Send Messages
- bKash/Nagad premium payment request form
- Admin dashboard-এ live pending payment request approve/reject
- Login password eye toggle ও Firebase password reset email
- Premium status badge, responsive styling ও interaction animations

## গুরুত্বপূর্ণ নিরাপত্তা সেটআপ
- `database.rules.json` একটি security-rules starter। Firebase Console → Realtime Database → Rules-এ দেওয়ার আগে আপনার বিদ্যমান app-এর সব path (messages, userChats, contacts, typing, presence, blockedGroups ইত্যাদি) অনুযায়ী পূর্ণ rules test করে নিন। এই starter rules একা আপনার সব chat feature-এর production authorization সম্পন্ন করে না।
- Firebase Storage-এর জন্য Storage Rules-ও সেট করতে হবে। Authenticated user-এর নিজস্ব profile upload এবং group member/admin-এর group logo upload অনুমোদন করুন; premium banner upload-এর ক্ষেত্রে user record-এর `isPremium` যাচাই করুন।
- Admin email বর্তমানে কোডে `iononto2012@gmail.com` হিসেবে সেট করা আছে। Firebase Authentication-এ Admin-কে এই exact email দিয়ে sign in করতে হবে।
- Client-side admin check একা যথেষ্ট নয়। Premium status, role changes ও payment approval অবশ্যই Firebase Rules বা trusted Cloud Functions দিয়ে সুরক্ষিত করতে হবে।
- bKash/Nagad নম্বর এখানে manual payment submission-এর জন্য। Payment gateway verification স্বয়ংক্রিয় নয়; Admin Transaction ID যাচাই করে approve করবেন।
- Admin Panel-এ request লাইভ দেখা যায়। Admin email-এ automatic email notification পাঠাতে Firebase Cloud Functions + email provider configure করতে হবে।
- Firebase Authentication কোনো ব্যবহারকারীর plaintext password ফেরত দেয় না। তাই Admin Panel-এ password দেখা বা সংরক্ষণ করা হয় না; Forgot Password email flow ব্যবহার করা হয়েছে।

## Project layout
- `index.html`
- `css/style.css`, `css/animations.css`
- `js/` — Firebase config এবং app modules
- `logo.png` — CircleX app logo
- `database.rules.json` — security rules starter
