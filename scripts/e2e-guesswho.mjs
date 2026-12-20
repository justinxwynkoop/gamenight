// Plays Guess Who in a real browser (Chromium via Playwright): the website's TV page runs the game, two phones join
// through a stand-in for Supabase Realtime, the phones play a whole game (each flips a few faces down, ends a turn, then names the other's face), then play again and end the game.
//   node scripts/e2e-guesswho.mjs            (SHOT_DIR=<folder> saves screenshots of the TV and the phones)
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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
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
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {});
const fail = (m) => { problems.push(m); console.error('FAIL:', m); };
const watch = (page, who) => {
  page.on('pageerror', (e) => fail(`${who} page error: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|raw\.githubusercontent/.test(m.text())) fail(`${who} console error: ${m.text()}`); });
};
const until = async (fn, what, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { if (await fn()) return; await new Promise((r) => setTimeout(r, 50)); } fail(`timed out: ${what}`); throw new Error(what); };
const shots = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (page, name) => { if (!process.env.SHOT_DIR || shots.has(name)) return; shots.add(name); await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SHOT_DIR}/guesswho-${name}.png`, fullPage: /phone/.test(name) }); };

try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(tv, 'tv');
  await tv.goto(`${base}/tv?game=guesswho`);
  await until(async () => (await tv.locator('.gw-lobby .roomcode').count()) > 0, 'the TV lobby with a room code');
  const code = (await tv.locator('.roomcode').innerText()).trim();
  const phones = [];
  for (const name of ['Ann', 'Bo']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); watch(page, name);
    await page.goto(`${base}/?r=${code}`);
    await until(async () => (await page.locator('input').count()) > 0, `${name}'s join form`);
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: /^join$/i }).click();
    await until(async () => (await page.locator('.gw-p').count()) > 0, `${name}'s lobby`);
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

  await until(async () => /Ann/.test(await tv.locator('.gw-lobby').innerText()) && /Bo/.test(await tv.locator('.gw-lobby').innerText()), 'both players in the TV lobby');
  await shot(tv, 'lobby'); await shot(ann, 'phone-lobby');
  await bo.getByRole('button', { name: /^start game$/i }).click();   // either player may start
  await until(async () => (await tv.locator('.gw-board .gw-card').count()) === 24, 'the board of 24 faces on the TV');
  await until(async () => (await ann.locator('.gw-board button.gw-card').count()) === 24, 'the board on the phone');
  await until(async () => (await ann.locator('.gw-secret .gw-name').count()) === 1, "Ann's secret face");
  const allPhotos = (page, scope) => page.locator(`${scope} img`).evaluateAll((items) =>
    items.length === 24 && items.every((im) => im.complete && im.naturalWidth === 240 && im.naturalHeight === 288));
  await until(() => allPhotos(tv, '.gw-board'), 'all 24 actual TV photo assets loaded');
  await until(() => allPhotos(ann, '.gw-board'), 'all 24 actual phone photo assets loaded');
  const photos = (page) => page.locator('.gw-board img').evaluateAll((items) => items.map((im) => im.getAttribute('src')));
  const initialPhotos = await photos(tv);
  const shares = async (page, deck) => (await photos(page)).join('|') === deck.join('|');
  await until(async () => await shares(ann, initialPhotos) && await shares(bo, initialPhotos), 'the first board matches across all three screens');
  await until(() => ann.locator('.gw-secret img').evaluate((im) => im.complete && im.naturalWidth === 240), 'the secret portrait loaded');
  // The secret face must really be drawn, on a phone and on a wider screen (a tablet).
  for (const width of [390, 820]) {
    await ann.setViewportSize({ width, height: 1180 });
    await ann.waitForTimeout(200);
    const faceBox = await ann.locator('.gw-secret .gw-face').boundingBox();
    if (!faceBox || faceBox.width < 60 || faceBox.height < 70) fail(`the secret face is not drawn at ${width}px wide (${JSON.stringify(faceBox)})`);
  }
  await ann.setViewportSize({ width: 820, height: 1180 }); await shot(ann, 'phone-wide'); await ann.setViewportSize({ width: 390, height: 844 });
  const secret = async (page) => (await page.locator('.gw-secret b').innerText()).trim();
  const annFace = await secret(ann); const boFace = await secret(bo);
  if (annFace === boFace) fail('both players were dealt the same face');
  if ((await tv.locator('.gw-secret').count()) !== 0 || /Your secret/.test(await tv.locator('body').innerText())) fail('the TV shows a secret face');

  // Flipping faces is private: the TV shows only the count.
  await ann.locator('.gw-board button.gw-card').nth(0).click();
  await ann.locator('.gw-board button.gw-card').nth(1).click();
  await until(async () => (await ann.locator('.gw-card.down').count()) === 2, 'two faces flipped down on Ann\'s phone');
  await until(async () => /22\s*faces left/i.test(await tv.locator('.gw-player').first().innerText()), 'the TV counting 22 faces left for Ann');
  if ((await tv.locator('.gw-card.down').count()) !== 0) fail('the TV shows flipped faces');
  if ((await bo.locator('.gw-card.down').count()) !== 0) fail("Bo's board shows Ann's flipped faces");
  await shot(ann, 'phone-playing'); await shot(tv, 'tv-playing');

  // Ann asks first: she ends her turn, then Bo's turn.
  await ann.getByRole('button', { name: /^end my turn$/i }).click();
  await until(async () => (await bo.getByRole('button', { name: /^end my turn$/i }).count()) > 0, "Bo's turn");
  await until(async () => /Bo to ask/.test(await tv.locator('.gw-now').innerText()), 'the TV saying Bo to ask');
  // Bo guesses wrong on purpose: Ann wins.
  await bo.getByRole('button', { name: /^make my guess$/i }).click();
  const names = await bo.locator('.gw-board .gw-name').allInnerTexts();
  const wrong = names.findIndex((n) => n.trim() !== annFace);
  await bo.locator('.gw-board button.gw-card').nth(wrong).click();
  await shot(bo, 'phone-guess');
  await bo.getByRole('button', { name: /^final answer/i }).click();
  await until(async () => (await tv.locator('.gw-now.win').count()) > 0, 'the result banner on the TV');
  if (!/Ann wins/.test(await tv.locator('.gw-now.win').innerText())) fail('a wrong guess should hand the win to Ann');
  await until(async () => (await tv.locator('.gw-card.ring').count()) >= 2, 'both secret faces lit on the TV');
  await shot(tv, 'tv-over'); await shot(ann, 'phone-over');
  { const reveal = await ann.locator('.gw-reveal .gw-face').first().boundingBox();
    if (!reveal || reveal.width < 60) fail(`the revealed faces are not drawn (${JSON.stringify(reveal)})`); }
  // Rematch: Bo asks first; Bo guesses right.
  await ann.getByRole('button', { name: /^play again$/i }).click();
  await until(async () => (await tv.locator('.gw-now.win').count()) === 0 && (await tv.locator('.gw-card.ring').count()) === 0, 'a fresh board after Play again');
  await until(async () => (await bo.getByRole('button', { name: /^make my guess$/i }).count()) > 0, 'Bo asks first in the rematch');
  await until(() => allPhotos(tv, '.gw-board'), 'all rematch portraits loaded on TV');
  const rematchPhotos = await photos(tv);
  if (rematchPhotos.some((photo) => initialPhotos.includes(photo))) fail('a rematch repeated at least one portrait from the previous round');
  await until(async () => await shares(ann, rematchPhotos) && await shares(bo, rematchPhotos), 'the fresh board matches across all three screens');
  const target = await secret(ann);
  await bo.getByRole('button', { name: /^make my guess$/i }).click();
  const names2 = await bo.locator('.gw-board .gw-name').allInnerTexts();
  await bo.locator('.gw-board button.gw-card').nth(names2.findIndex((n) => n.trim() === target)).click();
  await bo.getByRole('button', { name: /^final answer/i }).click();
  await until(async () => /Bo wins/.test(await tv.locator('.gw-now.win').innerText().catch(() => '')), 'Bo winning with a right guess');
  await ann.getByRole('button', { name: /end game/i }).click();
  await ann.getByRole('button', { name: /tap again to end/i }).click();
  await until(async () => (await tv.locator('.gw-lobby').count()) > 0, 'the lobby after ending the game');
} catch (e) { if (!problems.length) fail(e.message); }
await browser.close(); sb.close(); site.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nOK');
process.exit(problems.length ? 1 : 0);
