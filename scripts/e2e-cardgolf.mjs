// Plays Card Golf in a real browser (Chromium via Playwright): the website's TV page runs the game, three phones join
// through a stand-in for Supabase Realtime, three phones play all nine holes (every turn: take from the deck and swap it into the first face-down card; with one card left face down, skip once), then play again and end the game.
//   node scripts/e2e-cardgolf.mjs            (SHOT_DIR=<folder> saves screenshots of the TV and the phones)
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
const shot = async (page, name) => { if (!process.env.SHOT_DIR || shots.has(name)) return; shots.add(name); await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SHOT_DIR}/cardgolf-${name}.png`, fullPage: /phone/.test(name) }); };

try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(tv, 'tv');
  await tv.goto(`${base}/tv?game=cardgolf`);
  await until(async () => (await tv.locator('.cg-lobby .roomcode').count()) > 0, 'the TV lobby with a room code');
  const code = (await tv.locator('.roomcode').innerText()).trim();
  const phones = [];
  for (const name of ['Ann', 'Bo', 'Cy']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' }); watch(page, name);
    await page.goto(`${base}/?r=${code}`);
    await until(async () => (await page.locator('input').count()) > 0, `${name}'s join form`);
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: /^join$/i }).click();
    await until(async () => (await page.locator('.cg-p').count()) > 0, `${name}'s lobby`);
    phones.push(page);
  }
  const [ann, bo, cy] = phones;
  await until(async () => (await tv.locator('.cg-lobby .cg-pl').count()) === 3, 'three players in the TV lobby');
  await shot(tv, 'lobby'); await shot(ann, 'phone-lobby');
  await cy.getByRole('button', { name: /^start game$/i }).click();   // anyone may start
  await until(async () => (await tv.locator('.cg-circle .cg-seat').count()) === 3, 'the table on the TV');
  let turns = 0;
  for (let hole = 1; hole <= 9; hole++) {
    // Everyone turns over two cards first.
    for (const p of phones) {
      for (let k = 0; k < 2; k++) {
        await until(async () => (await p.locator('.cg-mine button.cg-card.down').count()) > 0, `a face-down card to flip on a phone (hole ${hole})`);
        await p.locator('.cg-mine button.cg-card.down').first().click();
        await sleep(120);
      }
    }
    await until(async () => !/turns over two cards/.test(await tv.locator('.cg-now').first().innerText()) || (await tv.locator('.cg-sheet').count()) > 0, `play to open on hole ${hole}`);
    if (hole === 1) { await shot(tv, 'tv-opened'); await shot(ann, 'phone-opened'); }
    const end = Date.now() + 120_000;
    while (Date.now() < end && !(await tv.locator('.cg-sheet').count())) {
      let who = null;
      for (const p of phones) if (await p.locator('.cg-status.mine').count()) { who = p; break; }
      if (!who) { await sleep(60); continue; }
      const deck = who.locator('.cg-mid button.cg-card.down');
      if (!(await deck.count())) { await sleep(60); continue; }
      await deck.click();
      await until(async () => (await who.locator('.cg-mine button.cg-card.pick').count()) > 0, 'cards to swap with after taking');
      if (hole === 1 && turns === 4) { await shot(tv, 'tv-holding'); await shot(who, 'phone-holding'); }
      const down = who.locator('.cg-mine button.cg-card.down');
      if (await down.count()) await down.first().click(); else await who.locator('.cg-mine button.cg-card.pick').first().click();
      turns += 1;
      await sleep(80);
    }
    await until(async () => (await tv.locator('.cg-sheet').count()) > 0, `the score card after hole ${hole}`, 20000);
    // The Play Nine score card: a column for each player, nine hole rows, a sub total after each from the second, and the total.
    const rows = await tv.locator('.cg-sheet tbody tr').count();
    if (rows !== 17) fail(`the score card should have 17 rows (9 holes, 7 sub totals and the total), has ${rows}`);
    const heads = await tv.locator('.cg-sheet thead th').count();
    if (heads !== 4) fail(`the score card should have a hole column and three players, has ${heads} columns`);
    if (hole === 1) { await shot(tv, 'tv-holeover'); await shot(bo, 'phone-holeover'); }
    // The numbers stay inside their cards, on a phone and on a wide screen (an iPad): a card is capped in width, and so must its number be.
    for (const size of [{ width: 390, height: 844 }, { width: 1180, height: 1000 }]) {
      await bo.setViewportSize(size);
      await sleep(150);
      const clipped = await bo.evaluate(() => [...document.querySelectorAll('.cg-mine .cg-card.up')].filter((c) => {
        const b = c.querySelector('b'); const r = b.getBoundingClientRect(); const cr = c.getBoundingClientRect();
        return r.left < cr.left || r.right > cr.right || r.top < cr.top || r.bottom > cr.bottom;
      }).map((c) => c.textContent));
      if (clipped.length) fail(`numbers do not fit their cards at ${size.width}px wide: ${clipped.join(', ')}`);
    }
    await bo.setViewportSize({ width: 390, height: 844 });
    if (hole < 9) {
      await bo.getByRole('button', { name: /^next hole/i }).click();
      await until(async () => (await tv.locator('.cg-sheet').count()) === 0, `hole ${hole + 1} to start`);
    } else {
      await bo.getByRole('button', { name: /^see the final scores$/i }).click();
    }
  }
  await until(async () => (await tv.locator('.cg-now.win').count()) > 0, 'the winner banner on the TV', 20000);
  const banner = await tv.locator('.cg-now.win').innerText();
  if (!/wins!|tie!/.test(banner)) fail(`unexpected result: ${banner}`);
  const filled = await tv.locator('.cg-sheet tbody tr:not(.sub):not(.total) td:not(.hole):not(:empty)').count();
  if (filled !== 27) fail(`the final score card should have all 27 hole scores filled in (9 holes x 3 players), has ${filled}`);
  console.log(`played ${turns} turns over 9 holes; result: ${banner}`);
  await shot(tv, 'tv-over');
  await until(async () => (await ann.getByRole('button', { name: /^play again$/i }).count()) > 0, 'Play again on the phone');
  await shot(bo, 'phone-over');
  await bo.getByRole('button', { name: /^play again$/i }).click();
  await until(async () => (await tv.locator('.cg-now.win').count()) === 0 && (await tv.locator('.cg-sheet').count()) === 0, 'a fresh game after Play again');
  await ann.getByRole('button', { name: /end game/i }).click();
  await ann.getByRole('button', { name: /tap again to end/i }).click();
  await until(async () => (await tv.locator('.cg-lobby').count()) > 0, 'the lobby after ending the game');
} catch (e) { if (!problems.length) fail(e.message); }
await browser.close(); sb.close(); site.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nOK');
process.exit(problems.length ? 1 : 0);
