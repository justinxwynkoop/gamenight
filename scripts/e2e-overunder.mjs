// Plays Over Under in a real browser (Chromium via Playwright): the website's TV page runs the game, three phones join
// through a stand-in for Supabase Realtime, pick a short game, answer More or Less (one with a Sure Thing), guess the
// Bullseye, then play again and end the game.
//   node scripts/e2e-overunder.mjs            (SHOT_DIR=<folder> saves screenshots of the TV and the phones)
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
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png' };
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
const shot = async (page, name) => { if (!process.env.SHOT_DIR || shots.has(name)) return; shots.add(name); await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SHOT_DIR}/overunder-${name}.png`, fullPage: /phone/.test(name) }); };

try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(tv, 'tv');
  await tv.goto(`${base}/tv?game=overunder`);
  await until(async () => (await tv.locator('.ou-lobby .roomcode').count()) > 0, 'the TV lobby with a room code');
  const code = (await tv.locator('.roomcode').innerText()).trim();
  const phones = [];
  for (const name of ['Ann', 'Bo', 'Cy']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); watch(page, name);
    await page.goto(`${base}/?r=${code}`);
    await until(async () => (await page.locator('input').count()) > 0, `${name}'s join form`);
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: /^join$/i }).click();
    await until(async () => (await page.locator('.ou-p').count()) > 0, `${name}'s lobby`);
    phones.push(page);
  }
  const [ann, bo, cy] = phones;
  await until(async () => (await tv.locator('.ou-roster .ou-chip').count()) === 3, 'three players in the TV lobby');
  await bo.getByRole('button', { name: /^6 questions$/i }).click();
  await until(async () => /6 questions/.test(await tv.locator('.ou-set').textContent()), 'the TV shows the 6-question game');
  await shot(tv, 'lobby'); await shot(ann, 'phone-lobby');
  await cy.getByRole('button', { name: /^start game$/i }).click();
  await until(async () => (await tv.locator('.ou-intro').count()) > 0, 'the first question intro on the TV');
  let asked = 0; let bull = false; let sure = false;
  const end = Date.now() + 150_000;
  while (Date.now() < end && !(await tv.locator('.ou-over').count())) {
    // The Bullseye: type a guess.
    if (await ann.locator('.ou-guess input').count()) {
      bull = true;
      await shot(tv, 'tv-bullseye');
      for (const [i, p] of phones.entries()) {
        await p.locator('.ou-guess input').fill(String(100 * (i + 1)));
        await p.getByRole('button', { name: /lock in my guess/i }).click();
      }
      await until(async () => (await tv.locator('.ou-numline .pin').count()) === 3, 'three guesses on the Bullseye number line');
      await shot(tv, 'tv-bullseye-reveal'); await shot(ann, 'phone-bullseye-reveal');
      await ann.getByRole('button', { name: /final scores|next question/i }).click();
      continue;
    }
    if (await ann.locator('.ou-pick .more').count()) {
      if (!asked) await shot(tv, 'tv-question');
      if (!sure) { await bo.locator('.ou-sure').click(); sure = true; }
      if (!asked) await shot(bo, 'phone-question');
      await ann.locator('.ou-pick .more').click();
      await until(async () => (await tv.locator('.ou-chip.locked').count()) === 1, 'Ann locked in on the TV');
      await bo.locator('.ou-pick .less').click();
      await cy.locator('.ou-pick .more').click();
      asked += 1;
      await until(async () => (await tv.locator('.ou-meter').count()) > 0, 'the answer meter on the TV');
      await sleep(3000);
      await shot(tv, 'tv-reveal'); await shot(bo, 'phone-reveal');
      const score = await tv.locator('.ou-row .ou-chip').count();
      if (score !== 3) fail(`the TV should show 3 scores on the reveal, saw ${score}`);
      if (await tv.locator('.ou-side.right .stamp').count() !== 1) fail('the right side should be stamped');
      await cy.getByRole('button', { name: /next question|final scores/i }).click();
      continue;
    }
    await sleep(100);
  }
  await until(async () => (await tv.locator('.ou-champ').count()) > 0, 'the winner on the TV', 20000);
  if (asked !== 6) fail(`expected 6 More or Less questions, saw ${asked}`);
  if (!bull) fail('the Bullseye never came');
  console.log(`asked ${asked} questions and the Bullseye; ${await tv.locator('.ou-champ .big').textContent()}`);
  await shot(tv, 'tv-over'); await shot(ann, 'phone-over');
  await bo.getByRole('button', { name: /^play again$/i }).click();
  await until(async () => (await tv.locator('.ou-intro').count()) > 0, 'a new game after Play again');
  await ann.getByRole('button', { name: /end game/i }).click();
  await ann.getByRole('button', { name: /tap again to end/i }).click();
  await until(async () => (await tv.locator('.ou-lobby').count()) > 0, 'the lobby after ending the game');
} catch (e) { if (!problems.length) fail(e.message); }
await browser.close(); sb.close(); site.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nOK');
process.exit(problems.length ? 1 : 0);
