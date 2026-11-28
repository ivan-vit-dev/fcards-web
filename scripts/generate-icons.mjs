// Renders public/icons/icon.svg into the PNG sizes the PWA manifest and Apple devices need.
// Run after changing the icon: node scripts/generate-icons.mjs   (uses sharp from functions/)
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "functions", "package.json"));
const sharp = require("sharp");

const svg = await readFile(path.join(root, "public", "icons", "icon.svg"));
const out = (name) => path.join(root, "public", "icons", name);

for (const size of [72, 96, 128, 192, 384, 512]) {
  await writeFile(out(`icon-${size}.png`), await sharp(svg, { density: 300 }).resize(size, size).png().toBuffer());
}
// Apple draws its own rounded corners; 180 px is the iPhone home-screen size.
await writeFile(out("apple-touch-icon.png"), await sharp(svg, { density: 300 }).resize(180, 180).png().toBuffer());
console.log("icons written");
