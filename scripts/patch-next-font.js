const fs = require("fs");
const path = require("path");

const loaderPath = path.join(
  process.cwd(),
  "node_modules",
  "next",
  "dist",
  "compiled",
  "@next",
  "font",
  "dist",
  "google",
  "loader.js"
);

if (!fs.existsSync(loaderPath)) {
  console.log("[patch-next-font] loader.js not found, skipping.");
  process.exit(0);
}

const original = fs.readFileSync(loaderPath, "utf8");
const target = "const ext = /\\.(woff|woff2|eot|ttf|otf)/i.exec(googleFontFileUrl)[1];";
const replacement =
  "const extMatch = /\\.(woff|woff2|eot|ttf|otf)/i.exec(googleFontFileUrl); const ext = extMatch ? extMatch[1] : 'woff2';";

if (original.includes(replacement)) {
  console.log("[patch-next-font] Already patched.");
  process.exit(0);
}

if (!original.includes(target)) {
  console.log("[patch-next-font] Target pattern not found, skipping.");
  process.exit(0);
}

fs.writeFileSync(loaderPath, original.replace(target, replacement), "utf8");
console.log("[patch-next-font] Successfully patched @next/font google loader.");
