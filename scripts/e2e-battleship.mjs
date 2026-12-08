// Plays Battleship in a real browser (Chromium via Playwright): the website's TV page runs the game, two phones join
// through a stand-in for Supabase Realtime, the phones play a whole game (each hides a random fleet, then fires at square after square), then play again and end the game.
//   node scripts/e2e-battleship.mjs            (SHOT_DIR=<folder> saves screenshots of the TV and the phones)
import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await import('./build-web.mjs');
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');

// --- a stand-in for Supabase Realtime ---
const sb = new WebSocketServer({ port: 0 });
await new Promise((r) => sb.on('listening', r));
sb.on('connection', (sock) => {
  sock.topics = new Set();
  sock.on('message', (raw) => {
    const m = JSON.parse(raw.toString());
    if (m.event === 'phx_join') { sock.topics.add(m.topic); sock.send(JSON.stringify({ topic: m.topic, event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } })); }
    else if (m.event === 'heartbeat') sock.send(JSON.stringify({ topic: 'phoenix', event: 'phx_reply', ref: m.ref, payload: { status: 'ok', response: {} } }));
    else if (m.event === 'broadcast' && sock.topics.has(m.topic)) for (const o of sb.clients) if (o !== sock && o.topics.has(m.topic) && o.readyState === 1) o.send(JSON.stringify({ topic: m.topic, event: 'broadcast', payload: m.payload }));
  });
});
const relay = { url: `http://127.0.0.1:${sb.address().port}`, key: 'sb_publishable_test' };

// --- the site (web/), with the stand-in's address in config.js ---
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp' };
const pages = { '/': 'play.html', '/play': 'play.html', '/host': 'host.html', '/editor': 'editor.html', '/tv': 'tv.html' };
const site = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/config.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(`globalThis.GN_RELAY = ${JSON.stringify(relay)};`); }
  const file = path.join(root, 'web', pages[url.pathname] ?? decodeURIComponent(url.pathname.slice(1)));
  if (!file.startsWith(path.join(root, 'web')) || !existsSync(file)) { res.writeHead(404); return res.end('no'); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }); res.end(readFileSync(file));
});
await new Promise((r) => site.listen(0, r));
const base = `http://127.0.0.1:${site.address().port}`;

const problems = [];
const browser = await chromium.launch();
const fail = (m) => { problems.push(m); console.error('FAIL:', m); };
const watch = (page, who) => {
  page.on('pageerror', (e) => fail(`${who} page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|raw\.githubusercontent/.test(m.text())) fail(`${who} console error: ${m.text()}`); });
};
const until = async (fn, what, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 50)); } fail(`timed out: ${what}`); throw new Error(what); };
const shots = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (page, name) => { if (!process.env.SHOT_DIR || shots.has(name)) return; shots.add(name); await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SHOT_DIR}/battleship-${name}.png`, fullPage: /phone/.test(name) }); };

try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(tv, 'tv');
  await tv.goto(`${base}/tv?game=battleship`);
  await until(async () => (await tv.locator('.bs-lobby .roomcode').count()) > 0, 'the TV lobby with a room code');
  const code = (await tv.locator('.roomcode').innerText()).trim();
  const phones = [];
  for (const name of ['Ann', 'Bo']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); watch(page, name);
    await page.goto(`${base}/?r=${code}`);
    await until(async () => (await page.locator('input').count()) > 0, `${name}'s join form`);
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: /^join$/i }).click();
    await until(async () => (await page.locator('.bs-p').count()) > 0, `${name}'s lobby`);
    phones.push(page);
  }
  const [ann, bo] = phones;
  // A third phone cannot join a two-player game.
  const extra = await browser.newPage({ viewport: { width: 390, height: 844 } }); watch(extra, 'Cy');
  await extra.goto(`${base}/?r=${code}`);
  await until(async () => (await extra.locator('input').count()) > 0, "Cy's join form");
  await extra.locator('input').first().fill('Cy');
  await extra.getByRole('button', { name: /^join$/i }).click();
  await until(async () => /full/i.test(await extra.locator('body').innerText()), 'a full-room message for a third player');
  await extra.close();

  await until(async () => /Ann/.test(await tv.locator('.bs-lobby').innerText()) && /Bo/.test(await tv.locator('.bs-lobby').innerText()), 'both players in the TV lobby');
  await shot(tv, 'lobby'); await shot(ann, 'phone-lobby');
  await bo.getByRole('button', { name: /^start game$/i }).click();   // either player may start
  await until(async () => (await tv.locator('.bs-placing').count()) > 0, 'the placing screen on the TV');
  await until(async () => (await ann.locator('.bs-taps button').count()) === 100, 'the placing grid on the phone');

  // Bo lays out a ship by hand first (tap the ship, tap the grid), then asks for a random fleet.
  await bo.getByRole('button', { name: /^carrier/i }).first().click();
  await bo.locator('.bs-taps button').nth(0).click();
  await until(async () => (await bo.locator('.bs-ship').count()) === 1, 'a ship placed by tapping the grid');
  await shot(bo, 'phone-placing');
  // The Ready button waits for all five ships.
  if (!(await bo.getByRole('button', { name: /^place 4 more$/i }).isDisabled())) fail('Ready should wait for the whole fleet');
  for (const page of [ann, bo]) {
    await page.getByRole('button', { name: /^random$/i }).click();
    await until(async () => (await page.locator('.bs-ship').count()) === 5, 'a random fleet of five ships');
  }
  await ann.getByRole('button', { name: /^ready!$/i }).click();
  await until(async () => /ready/i.test(await tv.locator('.bs-placing').innerText()), 'Ann ready on the TV');
  if ((await tv.locator('.bs-ship').count()) !== 0) fail('the TV must never show a fleet while the ships are being hidden');
  await shot(tv, 'tv-placing');
  await bo.getByRole('button', { name: /^ready!$/i }).click();
  await until(async () => (await tv.locator('.bs-sea').count()) === 2, 'both seas on the TV');
  if ((await tv.locator('.bs-ship').count()) !== 0) fail('the TV shows ships that have not been sunk');

  const fireBtn = (page) => page.locator('button.bs-btn.fire');
  const next = new Map([[ann, 0], [bo, 0]]);
  let shots = 0;
  const end = Date.now() + 170_000;
  while (Date.now() < end && !(await tv.locator('.bs-now.win').count())) {
    const who = (await fireBtn(ann).count()) ? ann : (await fireBtn(bo).count()) ? bo : null;
    if (!who) { await sleep(80); continue; }
    const i = next.get(who); next.set(who, i + 1);
    await who.locator('.bs-taps button').nth(i).click();
    await until(async () => !(await fireBtn(who).isDisabled()), 'the Fire button to wake up after a pick');
    if (!shots) { await shot(tv, 'tv-aiming'); await shot(who, 'phone-aiming'); }
    if (shots === 14) { await shot(tv, 'tv-playing'); await shot(who, 'phone-playing'); }
    await fireBtn(who).click();
    shots += 1;
    await tv.waitForTimeout(40);
  }
  await until(async () => (await tv.locator('.bs-now.win').count()) > 0, 'the result banner on the TV', 20000);
  const banner = await tv.locator('.bs-now.win').innerText();
  if (!/wins!/.test(banner)) fail(`unexpected result: ${banner}`);
  console.log(`fired ${shots} shots, result: ${banner.replace(/\n/g, ' ')}`);
  await until(async () => (await tv.locator('.bs-ship').count()) >= 5, 'the sunk fleet and the survivors on the finished game');
  await shot(tv, 'tv-over');
  await until(async () => (await ann.getByRole('button', { name: /^play again$/i }).count()) > 0, 'Play again on the phone');
  await shot(bo, 'phone-over');
  await bo.getByRole('button', { name: /^play again$/i }).click();
  await until(async () => (await tv.locator('.bs-placing').count()) > 0, 'fresh fleets to hide after Play again');
  await ann.getByRole('button', { name: /end game/i }).click();
  await ann.getByRole('button', { name: /tap again to end/i }).click();
  await until(async () => (await tv.locator('.bs-lobby').count()) > 0, 'the lobby after ending the game');
} catch (e) { if (!problems.length) fail(e.message); }
await browser.close(); sb.close(); site.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nOK');
process.exit(problems.length ? 1 : 0);
