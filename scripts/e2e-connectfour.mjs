// Plays Connect Four in a real browser (Chromium via Playwright): the website's TV page runs the game, two phones join
// through a stand-in for Supabase Realtime, Red wins with four across the bottom on the second game after a draw-free
// first game, and the phones start, play again and end the game.
//   node scripts/e2e-connectfour.mjs            (SHOT_DIR=<folder> saves screenshots of the TV and the phones)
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
const shot = async (page, name) => { if (!process.env.SHOT_DIR || shots.has(name)) return; shots.add(name); await page.waitForTimeout(1200); await page.screenshot({ path: `${process.env.SHOT_DIR}/connectfour-${name}.png`, fullPage: /phone/.test(name) }); };

try {
  const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } }); watch(tv, 'tv');
  await tv.goto(`${base}/tv?game=connectfour`);
  await until(async () => (await tv.locator('.c4-lobby .roomcode').count()) > 0, 'the TV lobby with a room code');
  const code = (await tv.locator('.roomcode').innerText()).trim();
  const phones = [];
  for (const name of ['Ann', 'Bo']) {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 }); watch(page, name);
    await page.goto(`${base}/?r=${code}`);
    await until(async () => (await page.locator('input').count()) > 0, `${name}'s join form`);
    await page.locator('input').first().fill(name);
    await page.getByRole('button', { name: /^join$/i }).click();
    await until(async () => (await page.locator('.c4-p').count()) > 0, `${name}'s lobby`);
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

  await until(async () => (await tv.locator('.c4-player').count()) >= 2 && /Ann/.test(await tv.locator('.c4-lobby').innerText()) && /Bo/.test(await tv.locator('.c4-lobby').innerText()), 'both players in the TV lobby');
  await shot(tv, 'lobby'); await shot(ann, 'phone-lobby');
  await bo.getByRole('button', { name: /^start game$/i }).click();   // either player may start
  await until(async () => (await tv.locator('.c4-board, .c4-wrap').count()) > 0, 'the board on the TV');
  // The TV menu's music switch: on by default, and it can be turned off and on again (and is remembered on this TV).
  await tv.locator('.tvmenu-btn').click();
  await tv.getByRole('button', { name: /^Music: on/ }).click();
  await until(async () => (await tv.getByRole('button', { name: /^Music: off/ }).count()) === 1, 'the music switch to say off');
  if ((await tv.evaluate(() => localStorage.getItem('gn-music'))) !== 'off') fail('the music switch is not remembered');
  await tv.getByRole('button', { name: /^Music: off/ }).click();
  await until(async () => (await tv.getByRole('button', { name: /^Music: on/ }).count()) === 1, 'the music switch to say on again');
  await tv.locator('.tvmenu-btn').click();

  const mover = async () => (await ann.getByRole('button', { name: /^(pick a column|drop!)$/i }).count()) ? ann : bo;
  const play = async (cols) => {
    for (const c of cols) {
      const who = await mover();
      await until(async () => (await who.locator('.c4-cols button').count()) > 0, 'column buttons on the mover\'s phone');
      await who.locator('.c4-cols button').nth(c).click();
      await until(async () => !(await who.getByRole('button', { name: /^drop!$/i }).isDisabled()), 'the Drop button to wake up after a pick');
      if (!shots.has('tv-hover')) await shot(tv, 'tv-hover');
      if (!shots.has('phone-pick')) await shot(who, 'phone-pick');
      await who.getByRole('button', { name: /^drop!$/i }).click();
      await tv.waitForTimeout(150);
    }
  };
  // Red (Ann) stacks four in column 0 while Yellow plays column 1.
  const discsBefore = await tv.locator('.c4-disc').count();
  await play([0, 1, 0, 1, 0]);
  await shot(tv, 'tv-playing');
  await play([1, 0]);
  await until(async () => (await tv.locator('.c4-now.win').count()) > 0, 'the winner banner on the TV');
  if (!/Ann wins/.test(await tv.locator('.c4-now.win').innerText())) fail('Ann should win with four in a row');
  if ((await tv.locator('.c4-disc').count()) < discsBefore + 7) fail('the TV does not show all seven discs');
  // The show layer calls out the winner across the screen (games/show.js, public/show.js).
  await until(async () => (await tv.locator('.show-callout .sc-text').count()) > 0, 'the winner callout on the TV', 8000);
  if (!/Ann wins/i.test(await tv.locator('.show-callout .sc-text').innerText())) fail('the callout should crown Ann');
  if (!/Four in a row/i.test(await tv.locator('.show-callout .sc-sub').innerText())) fail('the callout should say four in a row');
  await shot(tv, 'tv-callout');
  await shot(tv, 'tv-win');
  await until(async () => (await ann.getByRole('button', { name: /^play again$/i }).count()) > 0, 'Play again on the phone');
  await shot(bo, 'phone-over');
  await bo.getByRole('button', { name: /^play again$/i }).click();
  await until(async () => (await tv.locator('.c4-now.win').count()) === 0, 'a fresh board after Play again');
  if (!/1/.test(await tv.locator('.c4-player.red .wins').innerText())) fail("Ann's win should carry over to the next game");
  // End the game: two taps, back to the lobby.
  const endBtn = ann.getByRole('button', { name: /end game/i });
  await endBtn.click();
  await ann.getByRole('button', { name: /tap again to end/i }).click();
  await until(async () => (await tv.locator('.c4-lobby').count()) > 0, 'the lobby after ending the game');
} catch (e) { if (!problems.length) fail(e.message); }
await browser.close(); sb.close(); site.close();
console.log(problems.length ? `\n${problems.length} problem(s)` : '\nOK');
process.exit(problems.length ? 1 : 0);
