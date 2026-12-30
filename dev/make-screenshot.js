/*
 * Generates the marketplace screenshot (development only).
 *
 *   node dev/make-screenshot.js
 *
 * Requires Playwright and rsvg-convert. The panel is rendered against the
 * mock SDK, captured at 2x and composed into a 1200x800 illustration.
 */
"use strict";

const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");
const panelPng = path.join(__dirname, ".panel.png");
const svgFile = path.join(__dirname, ".store.svg");
const outFile = path.join(root, "resources/store/screenshots/screen_1.png");

const executablePath = process.env.CHROMIUM_PATH || undefined;
const base = process.env.BASE || "http://127.0.0.1:8765";
const lang = process.env.LANG_CODE || "pt-BR";

function esc(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function check(x, y) {
  return `<g transform="translate(${x}, ${y})">
    <rect width="26" height="26" rx="8" fill="#2b579a" />
    <path d="M7 13.5 L11.5 18 L19 8.5" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
  </g>`;
}

const copy = {
  "pt-BR": {
    pill: "PLUGIN ONLYOFFICE",
    title: "rubber",
    subtitle: "Sua notação LaTeX vira equação nativa.",
    bullets: [
      "Detecta $...$, $$...$$, \\(...\\) e ambientes",
      "Pré-visualização em tempo real",
      "Converte em lote ou só a seleção"
    ],
    footer: "Feito para o editor de documentos do ONLYOFFICE 8.2+"
  },
  en: {
    pill: "ONLYOFFICE PLUGIN",
    title: "rubber",
    subtitle: "Your LaTeX notation becomes a native equation.",
    bullets: ["Finds $...$, $$...$$, \\(...\\) and environments", "Live preview as you type", "Convert everything or just the selection"],
    footer: "Built for the ONLYOFFICE document editor 8.2+"
  }
};

const text = copy[lang] || copy["pt-BR"];

(async () => {
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  const page = await browser.newPage({ viewport: { width: 380, height: 800 }, deviceScaleFactor: 2 });
  await page.goto(`${base}/panel/index.html?harness=1&lang=${encodeURIComponent(lang)}`, { waitUntil: "networkidle" });
  await page.waitForTimeout(500);
  await page.click('.tab[data-tab="document"]');
  await page.click("#btnAnalyze");
  await page.waitForTimeout(900);
  await page.screenshot({ path: panelPng });
  await browser.close();

  const bullets = text.bullets
    .map((line, index) => `${check(80, 430 + index * 66)}
    <text x="122" y="${449 + index * 66}" font-family="DejaVu Sans" font-size="23" fill="#33425a">${esc(line)}</text>`)
    .join("\n");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1200" height="800" viewBox="0 0 1200 800">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#f8fafd" />
      <stop offset="1" stop-color="#e3ebf7" />
    </linearGradient>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%">
      <feDropShadow dx="0" dy="18" stdDeviation="24" flood-color="#1a2b4a" flood-opacity="0.22" />
    </filter>
    <clipPath id="panelClip">
      <rect x="760" y="40" width="342" height="720" rx="18" />
    </clipPath>
  </defs>

  <rect width="1200" height="800" fill="url(#bg)" />
  <circle cx="1080" cy="60" r="240" fill="#2b579a" opacity="0.05" />
  <circle cx="80" cy="760" r="300" fill="#2b579a" opacity="0.04" />

  <g>
    <rect x="80" y="140" width="238" height="38" rx="19" fill="#2b579a" opacity="0.1" />
    <text x="199" y="165" text-anchor="middle" font-family="DejaVu Sans" font-size="14" font-weight="bold" letter-spacing="2" fill="#2b579a">${esc(text.pill)}</text>
  </g>

  <text x="78" y="286" font-family="DejaVu Sans" font-size="64" font-weight="bold" fill="#16294a">${esc(text.title)}</text>
  <text x="80" y="346" font-family="DejaVu Sans" font-size="27" fill="#41536e">${esc(text.subtitle)}</text>

  ${bullets}

  <text x="80" y="716" font-family="DejaVu Sans" font-size="17" fill="#6b7a90">${esc(text.footer)}</text>

  <g filter="url(#shadow)">
    <g clip-path="url(#panelClip)">
      <image x="760" y="40" width="342" height="720" xlink:href=".panel.png" />
    </g>
  </g>
</svg>`;

  fs.writeFileSync(svgFile, svg);
  execFileSync("rsvg-convert", ["-w", "1200", "-h", "800", svgFile, "-o", outFile]);
  fs.unlinkSync(panelPng);
  fs.unlinkSync(svgFile);
  console.log("screenshot written to", path.relative(root, outFile));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
