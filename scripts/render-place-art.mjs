// Render a card plate from a documented source photo. Focus coordinates range
// from 0 to 1 and choose the centre of the crop, measured on the source image.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname } from "node:path";
import { chromium } from "@playwright/test";

const [id, source] = process.argv.slice(2);
if (!/^[a-z-]+$/.test(id ?? "") || !source) {
  throw new Error("Usage: node scripts/render-place-art.mjs place-id source-image");
}
const crops = {
  afu: [.79, .5], piula: [.62, .5], mulifanua: [.62, .5], tosua: [.63, .5],
  "salelologa-market": [.63, .5], vaea: [.51, .60, 1.75],
  // This archival photo predates the market rebuild. Frame the produce stalls.
  fugalei: [.32, .77, 2.25],
};
const [focusX, focusY, magnification = 1] = crops[id] ?? [.5, .5];
const formats = { ".jpg": "jpeg", ".jpeg": "jpeg", ".png": "png", ".webp": "webp" };
const encoded = await readFile(source, "base64");
const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const webp = await page.evaluate(async ({ id, url, focusX, focusY, magnification }) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    const original = id === "lalomanu";
    const width = canvas.width = original ? image.naturalWidth : 640;
    const height = canvas.height = original ? image.naturalHeight : 760;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingQuality = "high";
    if (original) {
      // Exact CSS filter chain used by the original place card.
      ctx.filter = "grayscale(1) contrast(1.2) brightness(1.12)";
      ctx.drawImage(image, 0, 0);
    } else {
      const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * magnification;
      const sw = width / scale, sh = height / scale;
      const sx = Math.max(0, Math.min(image.naturalWidth - sw, image.naturalWidth * focusX - sw / 2));
      const sy = Math.max(0, Math.min(image.naturalHeight - sh, image.naturalHeight * focusY - sh / 2));
      ctx.filter = "grayscale(1)";
      ctx.drawImage(image, sx, sy, sw, sh, 0, 0, width, height);
      const pixels = ctx.getImageData(0, 0, width, height);
      function blurred(radius) {
        const layer = document.createElement("canvas");
        layer.width = width;
        layer.height = height;
        const brush = layer.getContext("2d");
        brush.filter = `blur(${radius}px)`;
        brush.drawImage(canvas, 0, 0);
        return brush.getImageData(0, 0, width, height).data;
      }
      const fine = blurred(1.4), medium = blurred(6), broad = blurred(20);
      for (let i = 0; i < pixels.data.length; i += 4) {
        const value = pixels.data[i];
        // Darken actual edges at three scales and retain tone in broad shadows.
        const edge = Math.max(0, fine[i] - value) * 2 +
          Math.max(0, medium[i] - value) * 1.3 + Math.max(0, broad[i] - value) * .7;
        const shadow = Math.max(0, 228 - value) / 228;
        const col = i / 4 % width, row = Math.floor(i / 4 / width);
        const hatch = Math.max(0, Math.cos(col * 1.1 + row * .66 + broad[i] / 38));
        const ink = 255 - edge - (100 + 48 * hatch) * shadow ** 1.8;
        pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = ink;
      }
      ctx.putImageData(pixels, 0, 0);
    }
    return canvas.toDataURL("image/webp", .92).split(",")[1];
  }, { id, url: `data:image/${formats[extname(source).toLowerCase()]};base64,${encoded}`, focusX, focusY, magnification });
  const output = new URL("../public/assets/places/", import.meta.url);
  await mkdir(output, { recursive: true });
  await writeFile(new URL(id + ".webp", output), Buffer.from(webp, "base64"));
} finally {
  await browser.close();
}
