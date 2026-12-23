plugins {
 id("com.android.application") version "8.9.2"
 id("org.jetbrains.kotlin.android") version "2.1.20"
}
android {
 namespace="dev.castflow"
 compileSdk=35
 defaultConfig { minSdk=24; targetSdk=35; versionCode=3; versionName="0.3" }
}
dependencies {
 implementation("io.github.webrtc-sdk:android:144.7559.14")
 implementation("com.squareup.okhttp3:okhttp:4.12.0")
}
