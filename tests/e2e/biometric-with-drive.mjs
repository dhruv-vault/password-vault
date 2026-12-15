// Face ID / Touch ID unlock on a device that syncs with Google Drive, with the
// iPhone's rule played out in Chrome: Face ID is only allowed straight from a tap,
// and opening a window (Google's sign-in) first uses that tap up.
// Needs the fake-Google build: VITE_GOOGLE_CLIENT_ID=test npx vite build --outDir /tmp/e2e/dist-sync --emptyOutDir
import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const root = '/tmp/e2e/dist-sync';
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = createServer((req, res) => {
  let p = join(root, decodeURIComponent(req.url.split('?')[0]));
  if (p.endsWith('/')) p += 'index.html';
  if (!existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' });
  res.end(readFileSync(p));
}).listen(4181);

// Fake Google: asking for a pass opens a window, like the real sign-in does.
const fakeGis = `window.google={accounts:{oauth2:{initTokenClient:(c)=>({requestAccessToken:()=>{const w=window.open('about:blank','gsi');setTimeout(()=>{try{w&&w.close()}catch{};c.callback({access_token:'fake-token',expires_in:3600})},50)}}),revoke:()=>{}}}};`;
// The iPhone's rule: Face ID refused unless it is the first thing a tap does.
const phoneRule = `(() => {
  let windowSinceTap = false;
  addEventListener('pointerdown', () => { windowSinceTap = false; }, true);
  const open = window.open;
  window.open = function (...a) { windowSinceTap = true; return open.apply(this, a); };
  const get = navigator.credentials.get.bind(navigator.credentials);
  navigator.credentials.get = (opts) => {
    if (windowSinceTap || !navigator.userActivation.isActive) {
      window.__refused = (window.__refused || 0) + 1;
      return Promise.reject(new DOMException('Not allowed', 'NotAllowedError'));
    }
    return get(opts);
  };
})();`;

const fail = (msg) => { console.log('FAIL:', msg); process.exitCode = 1; };
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(phoneRule);
await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: fakeGis }));
// Fake Google Drive (same as two-device-sync.mjs).
const files = new Map(); let n = 0;
await ctx.route('https://www.googleapis.com/**', async (route) => {
  const req = route.request(); const url = new URL(req.url()); const m = req.method();
  if (req.headers()['authorization'] !== 'Bearer fake-token') return route.fulfill({ status: 401, body: '{}' });
  const meta = (f) => ({ id: f.id, name: f.name, headRevisionId: f.rev });
  if (url.pathname === '/drive/v3/files' && m === 'GET') {
    const q = url.searchParams.get('q'); const kind = q.includes("'backup'") ? 'backup' : q.includes("'attachment'") ? 'attachment' : 'vault';
    return route.fulfill({ json: { files: [...files.values()].filter((f) => f.kind === kind).map((f) => ({ ...meta(f), appProperties: f.appProperties })) } });
  }
  let mm;
  if ((mm = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/)) && m === 'GET') {
    const f = files.get(mm[1]); if (!f) return route.fulfill({ status: 404, body: '{}' });
    if (url.searchParams.get('alt') === 'media') return route.fulfill({ body: f.content });
    return route.fulfill({ json: meta(f) });
  }
  if (url.pathname === '/upload/drive/v3/files' && m === 'POST') {
    const body = req.postData(); const parts = body.split(/--vault[0-9a-f]+/);
    const content = parts[2].split('\r\n\r\n').slice(1).join('\r\n\r\n').replace(/\r\n$/, '');
    const md = JSON.parse(parts[1].split('\r\n\r\n').slice(1).join('').trim());
    const f = { id: 'f' + ++n, name: md.name, rev: 'r' + ++n, content, kind: md.appProperties.kind, appProperties: md.appProperties }; files.set(f.id, f);
    return route.fulfill({ json: meta(f) });
  }
  if ((mm = url.pathname.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/)) && m === 'PATCH') {
    const f = files.get(mm[1]); f.content = req.postData(); f.rev = 'r' + ++n; return route.fulfill({ json: meta(f) });
  }
  if ((mm = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)$/)) && m === 'DELETE') {
    files.delete(mm[1]); return route.fulfill({ status: 204, body: '' });
  }
  if ((mm = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)\/copy$/)) && m === 'POST') {
    const src = files.get(mm[1]); const b = JSON.parse(req.postData());
    const f = { id: 'f' + ++n, name: b.name, rev: 'r' + ++n, content: src.content, kind: 'backup' }; files.set(f.id, f); return route.fulfill({ json: meta(f) });
  }
  return route.fulfill({ status: 500, body: 'unhandled ' + m + ' ' + url.pathname });
});
const page = await ctx.newPage();
const problems = [];
page.on('pageerror', (e) => problems.push(e.message));
const cdp = await ctx.newCDPSession(page);
await cdp.send('WebAuthn.enable');
await cdp.send('WebAuthn.addVirtualAuthenticator', { options: {
  protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true,
  hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true } });

const M = 'Tractor-Lantern-Orchard-Gravel-19';
await page.goto('http://localhost:4181/');
await page.fill('#pw', M); await page.fill('#pw2', M); await page.check('#understood');
await page.click('form > button.primary');
await page.click('text=Skip for now');
await page.click('text=Continue to my vault');
await page.waitForSelector('#sync-status button');
await page.waitForTimeout(300);
await page.click('#sync-status button');
await page.waitForSelector('#sync-status:has-text("Synced")');

// Switch Face ID on (no Google window in this flow).
await page.click('.bar .icon');
await page.click('.bio-setting button:has-text("Switch on")');
await page.fill('#bio-pw', M);
await page.click('.overlay button:has-text("Next")');
await page.waitForSelector('.overlay button:has-text("Use Face ID")');
await page.click('.overlay button[type=submit]');
await page.waitForTimeout(800);
if (await page.$('.overlay')) await page.click('.overlay button[type=submit]');
await page.waitForSelector('.bio-setting button:has-text("Switch off")');

// Lock (forgets the Google pass), then unlock with Face ID.
await page.click('.bar .lock');
await page.waitForSelector('.bio-btn');
await page.waitForTimeout(300);
await page.click('.bio-btn');
const opened = await page.waitForSelector('input[type=search]', { timeout: 4000 }).then(() => true, () => false);
const refused = await page.evaluate(() => window.__refused || 0);
if (!opened) fail('Face ID unlock refused (' + refused + 'x): ' + (await page.textContent('.error').catch(() => '')));
else console.log('unlocked with Face ID on the first tap; refusals:', refused);
if (opened) {
  await page.waitForSelector('#sync-status');
  await page.waitForTimeout(800);
  const s = await page.textContent('#sync-status');
  console.log('sync after Face ID unlock:', s);
  if (!/Synced|Connect Google Drive/.test(s)) fail('sync status unexpected: ' + s);
}
if (problems.length) fail('page errors: ' + problems.join(' | '));
await browser.close();
server.close();
