plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "th.rainnow"
    compileSdk = 34

    defaultConfig {
        applicationId = "th.rainnow.widget"
        minSdk = 24
        targetSdk = 34
        versionCode = 1
        versionName = "1.0"
    }
    buildTypes {
        release { isMinifyEnabled = false }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
// ไม่มี dependency เพิ่ม: ใช้ Android SDK ล้วน ๆ เพื่อลดโอกาส build พลาด
