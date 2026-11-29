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
}
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const problems = [];
async function newDevice() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); await wire(ctx); const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push(e.message));
  await page.goto('http://localhost:4180/'); return page;
}
const M = 'Tractor-Lantern-Orchard-Gravel-19';
const status = (p) => p.textContent('#sync-status');
async function add(page, name) {
  await page.click('text=+ Add'); await page.click('.kind-login'); await page.fill('#f-name', name); await page.fill('#f-password', 'Fake-' + name);
  await page.click('button:has-text("Save")'); await page.waitForSelector('h2:has-text("' + name + '")'); await page.click('.bar .back');
}
// Mac: create vault, connect drive
const mac = await newDevice();
await mac.fill('#pw', M); await mac.fill('#pw2', M); await mac.check('#understood'); await mac.click('form > button.primary');
await mac.click('text=Skip for now');
await mac.click('text=Continue to my vault');
await mac.waitForSelector('#sync-status');
console.log('mac status before connect:', await status(mac));
await mac.waitForTimeout(500);
await mac.click('#sync-status button');
await mac.waitForSelector('#sync-status:has-text(\"Synced\")');
console.log('mac after connect:', await status(mac));
await add(mac, 'Mac Entry');
// Keep a (fake) document with it
await mac.click('.entry:has-text("Mac Entry")');
await mac.setInputFiles('#att-file', { name: 'boarding-pass.pdf', mimeType: 'application/pdf', buffer: Buffer.from('FAKE-DOCUMENT-CONTENTS-42') });
await mac.waitForSelector('.doc-name:has-text("boarding-pass.pdf")');
await mac.click('.bar .back');
await mac.waitForTimeout(2500);
console.log('mac after add:', await status(mac), 'drive files:', [...files.values()].map(f=>f.kind+':'+f.name));
console.log('drive has plaintext?', [...files.values()].some(f=>f.content.includes('Mac Entry')||f.content.includes(M)||f.content.includes('FAKE-DOCUMENT')||f.content.includes('boarding-pass')));
// Phone: get from drive
const phone = await newDevice();
await phone.waitForSelector('text=Get my vault from Google Drive');
await phone.waitForTimeout(500);
await phone.click('text=Get my vault from Google Drive');
await phone.waitForSelector('text=Your vault was copied from Google Drive');
await phone.fill('#pw', M); await phone.click('button[type=submit]');
await phone.waitForSelector('.entry');
await phone.waitForSelector('#sync-status:has-text(\"Synced\")');
console.log('phone list:', await phone.$$eval('.entry .name', (n) => n.map((x) => x.textContent)), 'status:', await status(phone));
await phone.waitForTimeout(1500);
await phone.click('.entry:has-text("Mac Entry")');
await phone.waitForSelector('.doc-name:has-text("boarding-pass.pdf")');
const [dl] = await Promise.all([phone.waitForEvent('download'), phone.click('.doc button:has-text("Open")')]);
const fs = await import('node:fs');
console.log('phone opened document:', dl.suggestedFilename(), fs.readFileSync(await dl.path(), 'utf8'));
await phone.click('.doc button:has-text("Delete")'); await phone.click('.overlay button.danger');
await phone.waitForSelector('text=Scans, PDFs or photos');
await phone.waitForTimeout(2500);
console.log('drive documents after delete on phone:', [...files.values()].filter((f) => f.kind === 'attachment').length);
await phone.click('.bar .back');
await add(phone, 'Phone Entry');
await phone.waitForSelector('#sync-status:has-text(\"Synced\")');
await phone.waitForTimeout(2500);
// Mac: lock and unlock -> sync pulls phone entry
await mac.click('button.lock'); await mac.fill('#pw', M); await mac.click('button[type=submit]');
await mac.waitForSelector('.entry');
await mac.waitForSelector('.entry >> nth=1', { timeout: 8000 });
console.log('mac list after re-unlock:', await mac.$$eval('.entry .name', (n) => n.map((x) => x.textContent)), await status(mac));
// Tablet: made its own vault before Drive was connected, then swaps it for Drive's
const tab = await newDevice();
const T = 'Different-Tablet-Password-77';
await tab.fill('#pw', T); await tab.fill('#pw2', T); await tab.check('#understood'); await tab.click('form > button.primary');
await tab.click('text=Skip for now'); await tab.click('text=Continue to my vault');
await add(tab, 'Tablet Only');
await tab.click('button.lock');
await tab.waitForSelector('text=Use the vault in Google Drive instead');
await tab.waitForTimeout(500);
await tab.click('text=Use the vault in Google Drive instead');
await tab.click('button:has-text("Cancel")');
console.log('tablet cancel keeps ask button:', await tab.isVisible('text=Use the vault in Google Drive instead'));
await tab.click('text=Use the vault in Google Drive instead');
await tab.click('button:has-text("Replace the vault on this device")');
await tab.waitForSelector('text=Your vault was copied from Google Drive');
await tab.fill('#pw', M); await tab.click('button[type=submit]');
await tab.waitForSelector('.entry');
await tab.waitForSelector('#sync-status:has-text("Synced")');
console.log('tablet list after swap:', await tab.$$eval('.entry .name', (n) => n.map((x) => x.textContent)), await status(tab));
console.log('problems:', problems);
await browser.close(); server.close();
