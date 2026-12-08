plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// The build number comes from GitHub Actions (each build is one more), so
// a new download installs over the old one.
val buildNumber = (System.getenv("BUILD_NUMBER") ?: "1").toInt()

android {
    namespace = "wtf.activism.hubphotos"
    compileSdk = 35

    defaultConfig {
        applicationId = "wtf.activism.hubphotos"
        minSdk = 29
        targetSdk = 34
        versionCode = buildNumber
        versionName = "1.$buildNumber"
        buildConfigField("String", "SUPABASE_URL", "\"https://jmslxbygvmjtwwxuzkrt.supabase.co\"")
        // The public (anon) key: the same one every Hub web page ships with.
        buildConfigField(
            "String",
            "SUPABASE_KEY",
            "\"eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imptc2x4Ynlndm1qdHd3eHV6a3J0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTIxODE5NzYsImV4cCI6MjEwNzc1Nzk3Nn0.appcWjIu8Jrl5-nWDW0SjPnRB3qzBnpaaremmf64q5c\"",
        )
        buildConfigField("String", "HUB_URL", "\"https://wtf-movement-hub.vercel.app\"")
    }

    buildFeatures { buildConfig = true }

    signingConfigs {
        create("release") {
            // Made by the GitHub workflow (from the HUB_PHOTOS_KEYSTORE secret when
            // it's set, so updates install over the old app; never in the repo).
            storeFile = file(System.getenv("KEYSTORE_FILE") ?: "../hubphotos.keystore")
            storePassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
            keyAlias = "hubphotos"
            keyPassword = System.getenv("KEYSTORE_PASSWORD") ?: ""
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
}
