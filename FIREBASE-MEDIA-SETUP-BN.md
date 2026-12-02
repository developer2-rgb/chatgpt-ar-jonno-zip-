# CircleX media rules deployment (বাংলা)

Profile photo, group logo এবং chat attachment upload চালু করতে Firebase Storage Rules প্রকাশ করতে হবে।

1. Firebase Console খুলুন → আপনার CircleX project → **Storage** → **Rules**।
2. এই repository-র `storage.rules` ফাইলের সম্পূর্ণ content কপি করে Rules editor-এ বসান।
3. **Publish** চাপুন।
4. Realtime Database → **Rules**-এ `database.rules.json`-এর নিয়মগুলোও প্রকাশ করুন (group membership / saved messages metadata access-এর জন্য)।
5. HTTPS-এ app খুলে দুইটি আলাদা account দিয়ে profile photo, group create logo, group info → Change Group Logo, Saved Messages এবং media paste/send পরীক্ষা করুন।

## Storage access model
- `circlex/{folder}/{uid}/...`: signed-in user কেবল নিজের UID folder-এ image upload করতে পারবে; authenticated CircleX users image পড়তে পারবে।
- `circlex_media/...`: signed-in users supported chat media upload/read করতে পারবে। Chat access authorization app-এর Realtime Database rules দিয়ে নিয়ন্ত্রিত।

**গুরুত্বপূর্ণ:** এই rules publish না করলে GitHub-এ code থাকলেও Firebase upload অনুমোদন করবে না। Rules publish করার পরও live Firebase project-এ পরীক্ষা প্রয়োজন।
