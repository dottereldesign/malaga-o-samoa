// Package a finished guide illustration as an offline WebP.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { chromium } from "@playwright/test";

const [id, source] = process.argv.slice(2);
if (!/^[a-z-]+$/.test(id ?? "") || !source) {
  throw new Error("Usage: node scripts/render-place-art.mjs place-id source-image");
}
const formats = { ".jpg": "jpeg", ".jpeg": "jpeg", ".png": "png", ".webp": "webp" };
const encoded = await readFile(source, "base64");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const webp = await page.evaluate(async ({ id, url }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const original = id === "lalomanu";
    const scale = original ? 1 : Math.min(1, 960 / Math.max(image.naturalWidth, image.naturalHeight));
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingQuality = "high";
    ctx.filter = original ? "grayscale(1) contrast(1.2) brightness(1.12)" : "grayscale(1)";
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/webp", .92).split(",")[1];
  }, { id, url: `data:image/${formats[extname(source).toLowerCase()]};base64,${encoded}` });
  const output = new URL("../public/assets/places/", import.meta.url);
  await mkdir(output, { recursive: true });
  await writeFile(new URL(id + ".webp", output), Buffer.from(webp, "base64"));
} finally {
  await browser.close();
}
