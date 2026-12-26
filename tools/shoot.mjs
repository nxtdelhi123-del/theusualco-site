/*
 * Draws the pictures that are not part of the page itself:
 *   assets/og.jpg          the picture shown when the link is shared (1200 x 630)
 *   assets/icon/*.png      the browser tab and home-screen icons, from assets/icon/icon.svg
 *
 * Needs Playwright (npm i -D playwright) and the built site (node build.mjs).
 * Run from the site folder:  node tools/shoot.mjs
 */
import http from "node:http";
import { readFile, writeFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = normalize(join(fileURLToPath(new URL(".", import.meta.url)), ".."));
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const types = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg" };
const server = http.createServer(async (req, res) => {
  try {
    const path = normalize(join(root, decodeURIComponent(req.url.split("?")[0])));
    if (!path.startsWith(root)) throw new Error("outside");
    res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream" });
    res.end(await readFile(path));
  } catch (e) { res.writeHead(404); res.end(); }
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = "http://127.0.0.1:" + server.address().port;

const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--enable-webgl"] });

// the share picture
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.goto(base + "/tools/og.html");
  await page.waitForSelector("html[data-ready]", { timeout: 60000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(root, "assets/og.jpg"), type: "jpeg", quality: 88 });
  await page.close();
  console.log("assets/og.jpg");
}

// the icons
{
  const svg = await readFile(join(root, "assets/icon/icon.svg"), "utf8");
  const mark = svg.match(/<g[\s\S]*<\/g>/)[0];            // the bottle without its tile
  const tile = (size, radius, scale) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 64 64">` +
    `<rect width="64" height="64" rx="${radius}" fill="#111111"/><g transform="translate(32 32) scale(${scale}) translate(-32 -32)">${mark}</g></svg>`;
  const jobs = [
    ["favicon-32.png", 32, tile(32, 14, 1.12)],            // small: the bottle a little bigger
    ["apple-touch-icon.png", 180, tile(180, 0, 1)],         // the phone rounds the corners itself
    ["icon-192.png", 192, tile(192, 14, 1)],
    ["icon-512.png", 512, tile(512, 14, 1)],
    ["icon-maskable-512.png", 512, tile(512, 0, 0.8)],      // full square, bottle inside the safe middle
  ];
  for (const [name, size, markup] of jobs) {
    const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
    await page.setContent(`<style>*{margin:0}html,body{background:transparent}svg{display:block}</style>${markup}`);
    await page.screenshot({ path: join(root, "assets/icon", name), omitBackground: true });
    await page.close();
    console.log("assets/icon/" + name);
  }
}

await browser.close();
server.close();
