plugins {
    id("com.android.application")
    id("com.google.gms.google-services")
}
android {
    namespace = "com.developer2rgb.circlex"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.developer2rgb.circlex"
        minSdk = 23
        targetSdk = 35
        versionCode = 2
        versionName = "1.0.1"
    }
}
dependencies {
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("androidx.core:core:1.15.0")
}
val copyCircleXLauncherIcon by tasks.registering(Copy::class) {
    from(rootProject.projectDir.parentFile) {
        include("logo.png")
        rename { "circlex_launcher.png" }
    }
    into(layout.projectDirectory.dir("src/main/res/drawable"))
}
val copyCircleXTones by tasks.registering(Copy::class) {
    from(rootProject.projectDir.parentFile) {
        include("Itachi Mangekyou Sharingan Sound Effect [gXfLHWTP8fM].mp3")
        rename { "itachi_message.mp3" }
    }
    from(rootProject.projectDir.parentFile) {
        include("Naruto Main Theme [KtDPqNo7fio].mp3")
        rename { "naruto_call.mp3" }
    }
    into(layout.projectDirectory.dir("src/main/res/raw"))
}
tasks.named("preBuild").configure { dependsOn(copyCircleXTones, copyCircleXLauncherIcon) }
