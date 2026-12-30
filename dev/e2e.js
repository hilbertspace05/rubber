/*
 * End-to-end check of both packages against the browser harness.
 *
 *   npm i -D playwright && npx playwright install chromium
 *   npm run e2e
 *
 * It starts its own static server, loads the automatic plugin page and the
 * panel page with the mock ONLYOFFICE SDK, and asserts the behaviour.
 */
"use strict";

const fs = require("fs");
const http = require("http");
const path = require("path");

const root = path.resolve(__dirname, "..");
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".svg": "image/svg+xml"
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, "http://localhost");
      const relative = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
      const file = path.join(root, relative);
      if (!file.startsWith(root + path.sep)) {
        res.writeHead(403);
        res.end("forbidden");
        return;
      }
      fs.readFile(file, (error, data) => {
        if (error) {
          res.writeHead(404);
          res.end("not found");
          return;
        }
        res.writeHead(200, { "content-type": types[path.extname(file)] || "application/octet-stream" });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

(async () => {
  let chromium;
  try {
    ({ chromium } = require("playwright"));
  } catch (error) {
    console.error("Playwright is not installed. Run: npm i -D playwright && npx playwright install chromium");
    process.exit(1);
  }

  const server = await startServer();
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch(
    process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}
  );

  try {
    // ---------------------------------------------------------------- //
    // automatic plugin                                                 //
    // ---------------------------------------------------------------- //
    const auto = await browser.newPage();
    const autoErrors = [];
    auto.on("pageerror", (error) => autoErrors.push(error.message));
    auto.on("console", (message) => {
      if (message.type() === "error" && !/favicon/.test(message.text())) {
        autoErrors.push(message.text());
      }
    });

    await auto.goto(`${base}/index.html?harness=1`, { waitUntil: "networkidle" });
    await auto.waitForTimeout(1800);

    const opened = await auto.evaluate(() => {
      const document = window.__rubberHarness.document;
      return { text: document.GetText(), math: document.math.length };
    });
    assert(opened.math === 6, `expected 6 equations on open, got ${opened.math}`);
    assert(opened.text.includes("⟨equação⟩"), "equations were not inserted");
    assert(opened.text.includes("$5 e $6"), "currency was converted by mistake");

    const typed = await auto.evaluate(async () => {
      const paragraph = window.__rubberHarness.appendParagraph("Nova: $a + b = c$");
      window.__rubberHarness.emit("onParagraphText", {
        paragraphId: paragraph.GetInternalId(),
        text: paragraph.text
      });
      return paragraph.GetInternalId();
    });
    await auto.waitForTimeout(1200);

    const afterTyping = await auto.evaluate(() => {
      const document = window.__rubberHarness.document;
      return { text: document.GetText(), math: document.math.length, last: document.math.at(-1).latex };
    });
    assert(afterTyping.math === 7, `expected the typed formula to convert, got ${afterTyping.math}`);
    assert(afterTyping.last === "a + b = c", "the typed formula was not the converted one");
    assert(autoErrors.length === 0, `browser errors: ${autoErrors.join("; ")}`);
    await auto.close();

    // ---------------------------------------------------------------- //
    // panel plugin                                                     //
    // ---------------------------------------------------------------- //
    const panel = await browser.newPage();
    const panelErrors = [];
    panel.on("pageerror", (error) => panelErrors.push(error.message));
    panel.on("console", (message) => {
      if (message.type() === "error" && !/favicon/.test(message.text())) {
        panelErrors.push(message.text());
      }
    });

    await panel.goto(`${base}/panel/index.html?harness=1`, { waitUntil: "networkidle" });
    await panel.waitForTimeout(700);
    assert(await panel.$("#preview .katex"), "the preview was not rendered");

    await panel.click('.tab[data-tab="document"]');
    await panel.click("#btnAnalyze");
    await panel.waitForTimeout(900);
    const summary = (await panel.textContent("#scanSummary")) || "";
    assert(/6/.test(summary), `unexpected analysis summary: ${summary}`);

    await panel.click("#btnConvert");
    await panel.waitForTimeout(1800);
    const status = (await panel.textContent("#status")) || "";
    assert(/6/.test(status), `unexpected conversion status: ${status}`);
    assert(panelErrors.length === 0, `browser errors: ${panelErrors.join("; ")}`);
    await panel.close();

    console.log("OK — automatic plugin and panel behave as expected.");
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => {
  console.error("FAIL —", error.message);
  process.exit(1);
});
