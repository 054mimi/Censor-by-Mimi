// Censor by Mimi source guide: Gradle configuration for the Android client module; coordinates SDK, plugins, and dependencies used by the standalone VPN client.
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.censorbymimi.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.censorbymimi.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
    }

    buildFeatures { buildConfig = true }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    kotlinOptions { jvmTarget = "11" }
    buildTypes {
        release { isMinifyEnabled = true; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro") }
    }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}
