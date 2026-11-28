import { chromium } from 'playwright-core';
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
const root = '/tmp/e2e/dist-sync';
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.png':'image/png', '.webmanifest':'application/manifest+json' };
const server = createServer((req, res) => { let p = join(root, decodeURIComponent(req.url.split('?')[0])); if (p.endsWith('/')) p += 'index.html'; if (!existsSync(p)) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(readFileSync(p)); }).listen(4180);

// Shared fake Google Drive for both "devices"
const files = new Map(); let n = 0;
const fakeGis = `window.google={accounts:{oauth2:{initTokenClient:(c)=>({requestAccessToken:()=>setTimeout(()=>c.callback({access_token:'fake-token',expires_in:3600}),50)}),revoke:()=>{}}}};`;
async function wire(ctx) {
  await ctx.route('https://accounts.google.com/gsi/client', (r) => r.fulfill({ contentType: 'text/javascript', body: fakeGis }));
  await ctx.route('https://www.googleapis.com/**', async (route) => {
    const req = route.request(); const url = new URL(req.url()); const m = req.method();
    if (req.headers()['authorization'] !== 'Bearer fake-token') return route.fulfill({ status: 401, body: '{}' });
    const meta = (f) => ({ id: f.id, name: f.name, headRevisionId: f.rev });
    if (url.pathname === '/drive/v3/files' && m === 'GET') {
      const q = url.searchParams.get('q'); const kind = q.includes("'backup'") ? 'backup' : 'vault';
      return route.fulfill({ json: { files: [...files.values()].filter((f) => f.kind === kind).map(meta) } });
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
      const f = { id: 'f' + ++n, name: 'Vault (locked).pwvault', rev: 'r' + ++n, content, kind: 'vault' }; files.set(f.id, f);
      return route.fulfill({ json: meta(f) });
    }
    if ((mm = url.pathname.match(/^\/upload\/drive\/v3\/files\/([^/]+)$/)) && m === 'PATCH') {
      const f = files.get(mm[1]); f.content = req.postData(); f.rev = 'r' + ++n; return route.fulfill({ json: meta(f) });
    }
    if ((mm = url.pathname.match(/^\/drive\/v3\/files\/([^/]+)\/copy$/)) && m === 'POST') {
      const src = files.get(mm[1]); const b = JSON.parse(req.postData());
      const f = { id: 'f' + ++n, name: b.name, rev: 'r' + ++n, content: src.content, kind: 'backup' }; files.set(f.id, f); return route.fulfill({ json: meta(f) });
    }
    return route.fulfill({ status: 500, body: 'unhandled ' + m + ' ' + url.pathname });
  });
}
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const problems = [];
async function newDevice() {
  const ctx = await browser.newContext(); await wire(ctx); const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('http://localhost:4180/'); return page;
}
const M = 'Tractor-Lantern-Orchard-Gravel-19';
const status = (p) => p.textContent('#sync-status');
async function add(page, name) {
  await page.click('text=+ Add'); await page.fill('#f-name', name); await page.fill('#f-password', 'Fake-' + name);
  await page.click('button:has-text("Save")'); await page.waitForSelector('h2:has-text("' + name + '")'); await page.click('text=‹ Back');
}
// Mac: create vault, connect drive
const mac = await newDevice();
await mac.fill('#pw', M); await mac.fill('#pw2', M); await mac.check('#understood'); await mac.click('form > button.primary');
await mac.click('text=Continue to my vault');
await mac.waitForSelector('#sync-status');
console.log('mac status before connect:', await status(mac));
await mac.waitForTimeout(500);
await mac.click('#sync-status button');
await mac.waitForFunction(() => document.querySelector('#sync-status')?.textContent.includes('Synced'));
console.log('mac after connect:', await status(mac));
await add(mac, 'Mac Entry');
await mac.waitForTimeout(2500);
console.log('mac after add:', await status(mac), 'drive files:', [...files.values()].map(f=>f.kind+':'+f.name));
console.log('drive has plaintext?', [...files.values()].some(f=>f.content.includes('Mac Entry')||f.content.includes(M)));
// Phone: get from drive
const phone = await newDevice();
await phone.waitForSelector('text=Get my vault from Google Drive');
await phone.waitForTimeout(500);
await phone.click('text=Get my vault from Google Drive');
await phone.waitForSelector('text=Your vault was copied from Google Drive');
await phone.fill('#pw', M); await phone.click('button[type=submit]');
await phone.waitForSelector('.entry');
await phone.waitForFunction(() => document.querySelector('#sync-status')?.textContent.includes('Synced'));
console.log('phone list:', await phone.$$eval('.entry .name', (n) => n.map((x) => x.textContent)), 'status:', await status(phone));
await add(phone, 'Phone Entry');
await phone.waitForFunction(() => document.querySelector('#sync-status')?.textContent.includes('Synced'));
await phone.waitForTimeout(2500);
// Mac: lock and unlock -> sync pulls phone entry
await mac.click('text=🔒 Lock'); await mac.fill('#pw', M); await mac.click('button[type=submit]');
await mac.waitForSelector('.entry');
await mac.waitForFunction(() => document.querySelectorAll('.entry').length === 2, null, { timeout: 8000 });
console.log('mac list after re-unlock:', await mac.$$eval('.entry .name', (n) => n.map((x) => x.textContent)), await status(mac));
console.log('problems:', problems);
await browser.close(); server.close();
