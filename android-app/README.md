# CircleX Android wrapper

This Android shell loads the existing GitHub Pages CircleX app and uses native Firebase Cloud Messaging so Android can play bundled notification-channel sounds.

## Firebase setup required before APK build
1. Firebase Console → project `circlex-3087d` → Project settings → Your apps → Add app → Android.
2. Android package name: `com.developer2rgb.circlex`.
3. Download the Android `google-services.json`.
4. Base64 encode the file locally and add it to GitHub repository Settings → Secrets and variables → Actions as `GOOGLE_SERVICES_JSON`. Do not commit the file.
5. Run the **Build CircleX Android APK** GitHub Actions workflow. Download the APK from its artifact.

The Gradle build copies the two existing MP3 files from the repository root into Android raw resources. Android notification channel sounds are fixed when a channel is first created; if a sound changes later, users must clear that channel or reinstall the app.

Native FCM registration and backend Android delivery must be enabled in the companion server change before background notifications work. Debug APKs are for testing, not Play Store release.
