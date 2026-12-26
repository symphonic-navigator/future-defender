// Shared by the smoke tests: serves the project, maps the CDN to node_modules, opens pages in headless Chromium and
// collects the results. `--dist` tests the release build instead of the sources, `--shots` saves screenshots.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

export const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const DIST = process.argv.includes('--dist');   // test the release build instead of the sources
const ROOT = DIST ? path.join(PROJECT, 'dist/web') : PROJECT;
export const SHOTS = process.argv.includes('--shots');
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
export const CDN = 'https://cdn.jsdelivr.net/npm/three@0.170.0/';

const server = http.createServer((req, res) => {
  const rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel === '/portal') {   // a page that embeds the game from another origin, the way itch.io does
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<body style="margin:0"><iframe src="${URL_}" width="960" height="540" style="border:0"></iframe><button id="outside">outside</button></body>`);
    return;
  }
  const file = path.join(ROOT, rel === '/' ? 'index.html' : rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
export const URL_ = `http://127.0.0.1:${server.address().port}/`;

const launchArgs = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=user-gesture-required'];
export let browser;
try { browser = await chromium.launch({ args: launchArgs }); }
catch { browser = await chromium.launch({ channel: 'chrome', args: launchArgs }); }

let failed = 0;
export const external = new Set();   // requests that left our own server
const results = [];
export function check(name, ok, detail = '') {
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok || !detail ? '' : `  — ${detail}`}`);
  if (!ok) failed++;
}

/** @param init script to run before the page's own  @param device Playwright context options */
export async function open(init, device = { viewport: { width: 1280, height: 720 } }) {
  const context = await browser.newContext(device);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|ERR_ABORTED|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(String(e.stack || e)));
  await page.route(`${CDN}**`, (route) => {
    const file = path.join(PROJECT, 'node_modules/three', route.request().url().slice(CDN.length));
    if (!fs.existsSync(file)) return route.abort();
    route.fulfill({ status: 200, contentType: 'text/javascript', body: fs.readFileSync(file) });
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  page.on('request', (req) => { if (!req.url().startsWith(URL_) && /^http/.test(req.url())) external.add(req.url()); });
  if (init) await page.addInitScript(init);
  await page.goto(URL_);
  await page.waitForFunction(() => window.__fd && window.__fd.ready === true, null, { timeout: 15000 }).catch(() => {});
  return { page, errors, context };
}
export const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(PROJECT, `smoke-${name}.png`) }); };

/** Print the results and leave. */
export async function finish() {
  if (DIST) check('the release build loads nothing from other servers', external.size === 0, [...external].join(' '));
  
  console.log(results.join('\n'));
  console.log(`\n${results.length - failed}/${results.length} checks passed`);
  await browser.close();
  server.close();
  process.exit(failed ? 1 : 0);
}
