// File: gradle-pembanding/build.gradle.kts
plugins {
    java
    application
}

group = "com.example.belajar"
version = "1.0.0"

java {
    toolchain {
        languageVersion.set(JavaLanguageVersion.of(25))
    }
}

repositories {
    mavenCentral()
}

dependencies {
    implementation(project(":bank-domain"))
    testImplementation("org.junit.jupiter:junit-jupiter:5.11.4")
}

application {
    mainClass.set("com.example.belajar.bank.app.AplikasiKliring")
}

tasks.test {
    useJUnitPlatform()
}
