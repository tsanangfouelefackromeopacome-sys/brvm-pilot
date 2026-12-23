// Génère le guide d'utilisation PDF à partir de docs/guide/guide-utilisation.html.
// Usage : node scripts/guide-pdf.mjs   (Chromium via Playwright)
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const source = resolve(root, "docs/guide/guide-utilisation.html");
const target = resolve(root, "public/guide/guide-utilisation-brvm-pilot.pdf");

mkdirSync(dirname(target), { recursive: true });
// CHROMIUM_PATH : navigateur déjà installé ailleurs (sinon celui de Playwright)
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
try {
  const page = await browser.newPage();
  await page.goto(pathToFileURL(source).href, { waitUntil: "networkidle" });
  await page.pdf({
    path: target,
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate:
      '<div style="width:100%;font-size:8px;color:#6b7079;padding:0 16mm;display:flex;justify-content:space-between;font-family:Arial,sans-serif"><span>BRVM PILOT · Guide d\'utilisation</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
  });
  console.log(`PDF écrit : ${target}`);
} finally {
  await browser.close();
}
