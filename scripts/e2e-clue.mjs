// Plays Clue in a real browser (Chromium via Playwright): the website's TV page runs the game, three phones join through a
// stand-in for Supabase Realtime, the first player makes a suggestion (whoever has to show a card does), the notebook is used, two
// players make a wrong accusation (so the last detective standing wins), then play again and end the game.
//   node scripts/e2e-clue.mjs            (SHOT_DIR=<folder> saves screenshots of the TV and the phones)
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
const shot = async (page, name) => { if (!process.env.SHOT_DIR || shots.has(name)) return; shots.add(name); await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SHOT_DIR}/clue-${name}.png`, fullPage: /phone/.test(name) }); };

try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(tv, 'tv');
  await tv.goto(`${base}/tv?game=clue`);
  await until(async () => (await tv.locator('.cl-lobby .roomcode').count()) > 0, 'the TV lobby with a room code');
  const code = (await tv.locator('.roomcode').innerText()).trim();
  const phones = [];
  for (const name of ['Ann', 'Bo', 'Cy']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); watch(page, name);
    await page.goto(`${base}/?r=${code}`);
    await until(async () => (await page.locator('input').count()) > 0, `${name}'s join form`);
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: /^join$/i }).click();
    await until(async () => (await page.locator('.cl-p').count()) > 0, `${name}'s lobby`);
    phones.push(page);
  }
  const [ann, bo, cy] = phones;
  await until(async () => ['Ann', 'Bo', 'Cy'].every(async () => true) && /Ann/.test(await tv.locator('.cl-lobby').innerText()) && /Cy/.test(await tv.locator('.cl-lobby').innerText()), 'all three in the TV lobby');
  await shot(tv, 'lobby'); await shot(ann, 'phone-lobby');
  await cy.getByRole('button', { name: /^start game$/i }).click();   // anyone may start
  await until(async () => (await tv.locator('.cl-case .cl-card.back').count()) === 3, 'the three face-down case cards on the TV');
  await until(async () => (await ann.locator('.cl-hand .cl-card').count()) >= 6, "Ann's hand on her phone");
  for (const [who, p] of [['Ann', ann], ['Bo', bo], ['Cy', cy]]) {
    const n = await p.locator('.cl-hand .cl-card').count();
    if (n !== 6) fail(`${who} should hold 6 cards (3 players share 18), has ${n}`);
  }
  const names = async (p) => (await p.locator('.cl-hand .cl-name').allInnerTexts()).map((t) => t.trim());
  const [annHand, boHand, cyHand] = [await names(ann), await names(bo), await names(cy)];
  if (new Set([...annHand, ...boHand, ...cyHand]).size !== 18) fail('the three hands overlap');
  // Nobody's cards are on the TV.
  if ((await tv.locator('.cl-hand').count()) !== 0 || /Your cards/.test(await tv.locator('body').innerText())) fail('the TV shows a hand');
  await shot(ann, 'phone-playing'); await shot(tv, 'tv-playing');

  // Ann (first) makes a suggestion; whoever has to choose a card to show does, then Ann can end her turn.
  await ann.getByRole('button', { name: /^make a suggestion$/i }).click();
  await until(async () => (await ann.locator('.cl-pick-kind').count()) === 3, 'the three pickers');
  for (let i = 0; i < 3; i++) await ann.locator('.cl-pick-kind').nth(i).locator('button.cl-card').first().click();
  await shot(ann, 'phone-suggest');
  await ann.getByRole('button', { name: /^suggest:/i }).click();
  await until(async () => {
    for (const p of [bo, cy]) {
      const choices = p.locator('.cl-p > .cl-cards button.cl-card');
      if (await choices.count()) await choices.first().click();
    }
    return (await ann.getByRole('button', { name: /^end my turn$/i }).count()) > 0;
  }, 'the suggestion being answered');
  await until(async () => (await tv.locator('.cl-entry').count()) >= 1, 'the suggestion in the TV record');
  await shot(tv, 'tv-suggest'); await shot(ann, 'phone-result');
  // Only the asker is told which card; the others' phones and the TV only say who showed one.
  const tvText = await tv.locator('body').innerText();
  if (!/could not show|showed a card|Nobody could show/.test(tvText)) fail('the TV does not say what came of the suggestion');
  // The notebook: tap a card to mark it, tap again to cycle.
  const note = bo.locator('.cl-note:not(.locked)').first();
  await note.click();
  await until(async () => (await bo.locator('.cl-note.out:not(.locked)').count()) === 1, 'a ruled-out mark in the notebook');
  await note.click();
  await until(async () => (await bo.locator('.cl-note.maybe').count()) === 1, 'a maybe mark in the notebook');
  if ((await ann.locator('.cl-note.maybe').count()) !== 0) fail("Bo's marks showed up on Ann's phone");
  // A second suggestion in one turn is not offered.
  if ((await ann.getByRole('button', { name: /^make a suggestion$/i }).count()) !== 0) fail('a second suggestion was offered');

  // Wide screens: the notebook and cards still lay out.
  await ann.setViewportSize({ width: 820, height: 1180 });
  await shot(ann, 'phone-wide');
  await ann.setViewportSize({ width: 390, height: 844 });
  await ann.getByRole('button', { name: /^end my turn$/i }).click();
  await until(async () => (await bo.getByRole('button', { name: /^make a suggestion$/i }).count()) > 0, "Bo's turn");

  // A wrong accusation: Bo names one of his own cards (which cannot be the answer), so he is out.
  const accuseWrong = async (p, hand) => {
    await p.getByRole('button', { name: /^accuse$/i }).click();
    await until(async () => (await p.locator('.cl-pick-kind').count()) === 3, 'the accusation pickers');
    let used = false;
    for (let i = 0; i < 3; i++) {
      const cards = p.locator('.cl-pick-kind').nth(i).locator('button.cl-card');
      const labels = (await cards.locator('.cl-name').allInnerTexts()).map((t) => t.trim());
      const mine = labels.findIndex((l) => hand.includes(l));
      await cards.nth(mine >= 0 && !used ? mine : 0).click();
      if (mine >= 0) used = true;
    }
    if (!used) fail('no card of the hand to accuse with');
    await p.getByRole('button', { name: /^accuse:/i }).click();
  };
  await accuseWrong(bo, boHand);
  await until(async () => (await tv.locator('.cl-person.out').count()) === 1, 'Bo marked out on the TV');
  await until(async () => /You are out/.test(await bo.locator('.cl-status').first().innerText()), 'Bo told he is out');
  await shot(tv, 'tv-out');
  await until(async () => (await cy.getByRole('button', { name: /^make a suggestion$/i }).count()) > 0, "Cy's turn (Bo is skipped)");
  await accuseWrong(cy, cyHand);
  await until(async () => (await tv.locator('.cl-now.win').count()) > 0, 'the result banner on the TV');
  if (!/Ann wins/.test(await tv.locator('.cl-now.win').innerText())) fail('the last detective standing (Ann) should win');
  await until(async () => (await tv.locator('.cl-case .cl-card.flipped').count()) === 3, 'the case opened on the TV');
  await shot(tv, 'tv-over'); await shot(ann, 'phone-over');
  // Rematch: new deal, Bo moves first.
  await ann.getByRole('button', { name: /^play again$/i }).click();
  await until(async () => (await tv.locator('.cl-now.win').count()) === 0 && (await tv.locator('.cl-case .cl-card.back').count()) === 3, 'a fresh case after Play again');
  await until(async () => (await bo.getByRole('button', { name: /^make a suggestion$/i }).count()) > 0, 'Bo moves first in the rematch');
  await ann.getByRole('button', { name: /end game/i }).click();
  await ann.getByRole('button', { name: /tap again to end/i }).click();
  await until(async () => (await tv.locator('.cl-lobby').count()) > 0, 'the lobby after ending the game');
} catch (e) { if (!problems.length) fail(e.message); }
await browser.close(); sb.close(); site.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nOK');
process.exit(problems.length ? 1 : 0);
