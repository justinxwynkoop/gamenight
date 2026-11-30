// Plays No-Brainer in a real browser (Chromium via Playwright): the website's TV page runs the game, three phones join
// through a stand-in for Supabase Realtime and play a whole game of twelve questions: Ann always taps the first answer, Bo the
// second and Cy the third, so brain cells drain at different rates. Then play again and end the game.
//   node scripts/e2e-nobrainer.mjs            (SHOT_DIR=<folder> saves screenshots of the TV and the phones)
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
const shot = async (page, name) => { if (!process.env.SHOT_DIR || shots.has(name)) return; shots.add(name); await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SHOT_DIR}/nobrainer-${name}.png`, fullPage: /phone/.test(name) }); };

try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(tv, 'tv');
  await tv.goto(`${base}/tv?game=nobrainer`);
  await until(async () => (await tv.locator('.nb-lobby .roomcode').count()) > 0, 'the TV lobby with a room code');
  const code = (await tv.locator('.roomcode').innerText()).trim();
  const phones = [];
  for (const name of ['Ann', 'Bo', 'Cy']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, reducedMotion: 'reduce' }); watch(page, name);
    await page.goto(`${base}/?r=${code}`);
    await until(async () => (await page.locator('input').count()) > 0, `${name}'s join form`);
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: /^join$/i }).click();
    await until(async () => (await page.locator('.nb-p').count()) > 0, `${name}'s lobby`);
    phones.push(page);
  }
  const [ann, bo, cy] = phones;
  await until(async () => (await tv.locator('.nb-roster .pl').count()) === 3, 'three players in the TV lobby');
  await shot(tv, 'lobby'); await shot(ann, 'phone-lobby');
  await bo.getByRole('button', { name: /^start game$/i }).click();   // anyone may start
  await until(async () => (await tv.locator('.nb-intro').count()) > 0, 'the first question coming up on the TV');
  await shot(tv, 'intro'); await shot(cy, 'phone-intro');
  let asked = 0;
  for (let n = 1; n <= 12; n++) {
    await until(async () => (await tv.locator('.nb-qcard').count()) > 0 && (await tv.locator('.nb-choice.right').count()) === 0, `question ${n} on the TV`, 8000);
    for (const [i, p] of phones.entries()) {
      await until(async () => (await p.locator('button.nb-ans:not([disabled])').count()) === 4, `four answers on a phone (question ${n})`);
      if (n === 1 && i === 1) { await shot(tv, 'question-locked'); }
      await p.locator('button.nb-ans').nth(i).click();
      if (n === 1 && i === 0) await shot(ann, 'phone-locked');
    }
    await until(async () => (await tv.locator('.nb-choice.right').count()) === 1, `the answer to question ${n} on the TV`);
    asked += 1;
    if (n === 1) { await shot(tv, 'reveal'); await shot(ann, 'phone-reveal'); await shot(bo, 'phone-reveal-2'); }
    // The TV's brain counts add up: three players, each lost nothing or the question's cost.
    const next = n === 12 ? /^see who won$/i : /^next question$/i;
    await until(async () => (await cy.getByRole('button', { name: next }).count()) > 0, `the Next button after question ${n}`);
    await cy.getByRole('button', { name: next }).click();
    if (n < 12) {
      await until(async () => (await ann.getByRole('button', { name: /^go now$/i }).count()) > 0 || (await ann.locator('button.nb-ans:not([disabled])').count()) > 0, `question ${n + 1} coming up`);
      if (await ann.getByRole('button', { name: /^go now$/i }).count()) await ann.getByRole('button', { name: /^go now$/i }).click().catch(() => {});
    }
  }
  await until(async () => (await tv.locator('.nb-final').count()) > 0, 'the final standings on the TV', 20000);
  const who = await tv.locator('.nb-final .who').innerText();
  if (!/wins!|tie!/.test(who)) fail(`unexpected result: ${who}`);
  const counts = await tv.locator('.nb-standings .row b').allInnerTexts();
  if (counts.length !== 3 || counts.some((c) => !(Number(c) >= 0 && Number(c) <= 20))) fail(`brain cells on the final screen: ${counts.join(', ')}`);
  if (counts.every((c) => c === '20')) fail('nobody lost any brain cells in twelve questions with three different answers');
  console.log(`asked ${asked} questions; ${who} (brain cells ${counts.join(', ')})`);
  await shot(tv, 'over'); await shot(bo, 'phone-over');
  await ann.getByRole('button', { name: /^play again$/i }).click();
  await until(async () => (await tv.locator('.nb-final').count()) === 0, 'a fresh game after Play again');
  await ann.getByRole('button', { name: /^end game$/i }).click();
  await ann.getByRole('button', { name: /tap again to end/i }).click();
  await until(async () => (await tv.locator('.nb-lobby').count()) > 0, 'the lobby after ending the game');
} catch (e) { if (!problems.length) fail(e.message); }
await browser.close(); sb.close(); site.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nOK');
process.exit(problems.length ? 1 : 0);
