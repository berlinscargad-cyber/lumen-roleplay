import { copyFile, mkdir } from "node:fs/promises";

await mkdir("www/assets", { recursive: true });

for (const file of ["index.html", "styles.css", "app.js", "manifest.webmanifest"]) {
  await copyFile(file, `www/${file}`);
}

await copyFile("assets/omnexis-icon.svg", "www/assets/omnexis-icon.svg");
