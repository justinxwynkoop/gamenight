// Plays Last Card in a real browser (Chromium via Playwright): the website's TV page runs the game, three phones join
// through a stand-in for Supabase Realtime, three phones play a whole game by always playing the first playable card (drawing when they cannot), then play again and end the game.
//   node scripts/e2e-lastcard.mjs            (SHOT_DIR=<folder> saves screenshots of the TV and the phones)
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
const shot = async (page, name) => { if (!process.env.SHOT_DIR || shots.has(name)) return; shots.add(name); await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SHOT_DIR}/lastcard-${name}.png`, fullPage: /phone/.test(name) }); };

try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(tv, 'tv');
  await tv.goto(`${base}/tv?game=lastcard`);
  await until(async () => (await tv.locator('.lc-lobby .roomcode').count()) > 0, 'the TV lobby with a room code');
  const code = (await tv.locator('.roomcode').innerText()).trim();
  const phones = [];
  for (const name of ['Ann', 'Bo', 'Cy']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); watch(page, name);
    await page.goto(`${base}/?r=${code}`);
    await until(async () => (await page.locator('input').count()) > 0, `${name}'s join form`);
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: /^join$/i }).click();
    await until(async () => (await page.locator('.lc-p').count()) > 0, `${name}'s lobby`);
    phones.push(page);
  }
  const [ann, bo, cy] = phones;
  await until(async () => (await tv.locator('.lc-lobby').count()) > 0 && (await tv.locator('.lc-lobby .lc-pl').count()) === 3, 'three players in the TV lobby');
  await shot(tv, 'lobby'); await shot(ann, 'phone-lobby');
  await cy.getByRole('button', { name: /^start game$/i }).click();   // anyone may start
  await until(async () => (await tv.locator('.lc-top').count()) > 0, 'the table on the TV');
  // Nobody's hand is on the TV: only the top card face and the draw pile back are cards there.
  if ((await tv.locator('.lc-card').count()) !== 2) fail(`the TV should show exactly 2 cards (top and draw pile), saw ${await tv.locator('.lc-card').count()}`);
  for (const p of phones) { const n = await p.locator('.lc-hand .lc-card').count(); if (n !== 7) fail(`a phone should hold 7 cards, holds ${n}`); }
  // The ring that shows the way round is one element for the whole game (rebuilt with every update it would restart its turn each time).
  const ring = await tv.locator('.dir-ring').elementHandle();
  let turns = 0; let draws = 0; let wilds = 0; let calls = 0; let catches = 0;
  const end = Date.now() + 170_000;
  while (Date.now() < end && !(await tv.locator('.lc-now.win').count())) {
    let who = null;
    for (const p of phones) if (await p.locator('.lc-status.mine').count()) { who = p; break; }
    if (!who) { await sleep(60); continue; }
    // Someone with a last card calls it (Cy forgets on purpose; Ann catches them).
    for (const p of phones) { const b = p.getByRole('button', { name: /^last card!$/i }); if ((await b.count()) && p !== cy) { await b.click().catch(() => {}); calls += 1; } }
    const catchBtn = ann.getByRole('button', { name: /^catch /i });
    if (await catchBtn.count()) { await catchBtn.click().catch(() => {}); catches += 1; }
    const ok = who.locator('.lc-hand .lc-card.ok');
    if (await ok.count()) {
      if (!turns) { await shot(tv, 'tv-playing'); await shot(who, 'phone-hand'); }
      await ok.first().click();
      const wild = who.locator('.lc-colors button');
      if (await wild.count()) { await wild.first().click(); wilds += 1; }
      else { await who.getByRole('button', { name: /^play$/i }).click(); }
      turns += 1;
    } else if (await who.getByRole('button', { name: /^draw a card$/i }).count()) {
      await who.getByRole('button', { name: /^draw a card$/i }).click(); draws += 1;
    } else if (await who.getByRole('button', { name: /^keep it and pass$/i }).count()) {
      await who.getByRole('button', { name: /^keep it and pass$/i }).click();
    }
    await sleep(80);
  }
  await until(async () => (await tv.locator('.lc-now.win').count()) > 0, 'the winner banner on the TV', 20000);
  if (!(await ring.evaluate((el) => el.isConnected))) fail('the direction ring was rebuilt during the game');
  const banner = await tv.locator('.lc-now.win').innerText();
  if (!/wins!/.test(banner)) fail(`unexpected result: ${banner}`);
  console.log(`played ${turns} cards, ${draws} draws, ${wilds} wilds, ${calls} calls, ${catches} catches; result: ${banner}`);
  await shot(tv, 'tv-over');
  await until(async () => (await ann.getByRole('button', { name: /^play again$/i }).count()) > 0, 'Play again on the phone');
  await shot(bo, 'phone-over');
  await bo.getByRole('button', { name: /^play again$/i }).click();
  await until(async () => (await tv.locator('.lc-now.win').count()) === 0, 'a fresh deal after Play again');
  for (const p of phones) await until(async () => (await p.locator('.lc-hand .lc-card').count()) === 7, 'a phone to hold 7 new cards after Play again');
  await ann.getByRole('button', { name: /end game/i }).click();
  await ann.getByRole('button', { name: /tap again to end/i }).click();
  await until(async () => (await tv.locator('.lc-lobby').count()) > 0, 'the lobby after ending the game');
} catch (e) { if (!problems.length) fail(e.message); }
await browser.close(); sb.close(); site.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nOK');
process.exit(problems.length ? 1 : 0);
