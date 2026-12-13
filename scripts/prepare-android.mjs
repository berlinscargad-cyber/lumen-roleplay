import { readFile, writeFile } from "node:fs/promises";

const iconPath = "android/app/src/main/res/drawable/omnexis_icon.xml";
const manifestPath = "android/app/src/main/AndroidManifest.xml";
const appGradlePath = "android/app/build.gradle";
const versionCode = Number(process.env.GITHUB_RUN_NUMBER || "2");
if (!Number.isSafeInteger(versionCode) || versionCode < 1) {
  throw new Error("GITHUB_RUN_NUMBER debe ser un entero positivo para versionar la APK.");
}

const icon = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path android:fillColor="#111218" android:pathData="M0,0h108v108h-108z" />
    <path android:fillColor="#B79AFF" android:pathData="M54,14 L63,44 L94,54 L63,64 L54,94 L45,64 L14,54 L45,44 Z" />
    <path android:fillColor="#F8F5FF" android:pathData="M54,48a6,6 0,1 0,0 12a6,6 0,1 0,0 -12" />
</vector>
`;

const manifest = await readFile(manifestPath, "utf8");
if (!manifest.includes("@mipmap/ic_launcher") && !manifest.includes("@drawable/omnexis_icon")) {
  throw new Error("No se encontró el icono predeterminado de Capacitor en el manifiesto Android.");
}
const appGradle = await readFile(appGradlePath, "utf8");
if (!/versionCode\s+\d+/.test(appGradle) || !/versionName\s+"[^"]+"/.test(appGradle)) {
  throw new Error("No se pudieron encontrar los campos de versión de Android.");
}
await writeFile(iconPath, icon);
await writeFile(manifestPath, manifest.replaceAll("@mipmap/ic_launcher_round", "@drawable/omnexis_icon").replaceAll("@mipmap/ic_launcher", "@drawable/omnexis_icon"));
await writeFile(appGradlePath, appGradle
  .replace(/versionCode\s+\d+/, `versionCode ${versionCode}`)
  .replace(/versionName\s+"[^"]+"/, `versionName "1.0.${versionCode}"`));
