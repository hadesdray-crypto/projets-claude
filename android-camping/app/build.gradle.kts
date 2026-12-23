plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "fr.camping.amitie"
    compileSdk = 35

    defaultConfig {
        applicationId = "fr.camping.amitie"
        minSdk = 24
        targetSdk = 35
        versionCode = 5
        versionName = "1.4"
    }

    buildFeatures { buildConfig = true }

    // Deux variantes : « client » (téléphones des campeurs) et « personnel » (tablette de l'accueil, relais)
    flavorDimensions += "public"
    productFlavors {
        create("client") {
            dimension = "public"
            buildConfigField("String", "ADRESSE", "\"https://hadesdray-crypto.github.io/projets-claude/projets/10/\"")
            buildConfigField("String", "MAJ", "\"https://hadesdray-crypto.github.io/projets-claude/projets/10/apk/version-apk.json\"")
            buildConfigField("boolean", "PERSONNEL", "false")
        }
        create("personnel") {
            dimension = "public"
            applicationIdSuffix = ".personnel"
            buildConfigField("String", "ADRESSE", "\"https://hadesdray-crypto.github.io/projets-claude/projets/10/personnel.html\"")
            buildConfigField("String", "MAJ", "\"https://hadesdray-crypto.github.io/projets-claude/projets/10/apk/version-apk-personnel.json\"")
            buildConfigField("boolean", "PERSONNEL", "true")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core:1.13.1")
}
