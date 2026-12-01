// Saved login IDs: add, edit and remove them in Settings; each shows as a pill on a new item.
import { chromium } from 'playwright-core';
const URL = process.argv[2] || 'http://localhost:4173/';
const OUT = process.env.OUT || '/tmp/e2e';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const problems = [];
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const M = 'Tractor-Lantern-Orchard-Gravel-19';
await page.goto(URL);
await page.waitForSelector('#pw2');
await page.fill('#pw', M); await page.fill('#pw2', M); await page.check('#understood');
await page.click('button[type=submit]');
await page.waitForSelector('#a-0');
await page.click('text=Skip for now');
await page.click('text=Continue to my vault');
await page.waitForSelector('input[type=search]');

// No saved IDs yet: no pills on a new login.
await page.click('.toolbar .add'); await page.click('.kind-login');
console.log('pills before any are saved:', await page.$$eval('.id-pills .pill', (p) => p.length));
await page.click('button:has-text("Cancel")');

// Settings: add three, edit one, remove one, and refuse a duplicate.
await page.click('[aria-label="Settings"]');
await page.waitForSelector('#new-login-id');
for (const id of ['pat.kowalski@example.com', 'patk77', 'pat@work.example.com']) {
  await page.fill('#new-login-id', id); await page.press('#new-login-id', 'Enter');
  await page.waitForFunction((v) => [...document.querySelectorAll('.def-name')].some((n) => n.textContent === v), id);
}
await page.fill('#new-login-id', 'PATK77'); await page.press('#new-login-id', 'Enter');
await page.waitForTimeout(200);
const sectionError = await page.$eval('#new-login-id', (i) => i.closest('.defs').querySelector('.error').textContent);
console.log('duplicate refused:', sectionError);
const row = (name) => page.locator('.def-list li', { hasText: name });
await row('patk77').locator('button:has-text("Edit")').click();
await page.fill('input[aria-label="Change patk77"]', 'pat_k_77');
await page.keyboard.press('Enter');
await page.waitForFunction(() => [...document.querySelectorAll('.def-name')].some((n) => n.textContent === 'pat_k_77'));
await row('pat@work.example.com').locator('button:has-text("Remove")').click();
await page.click('.overlay button.danger');
await page.waitForFunction(() => ![...document.querySelectorAll('.def-name')].some((n) => n.textContent === 'pat@work.example.com'));
const saved = await page.$eval('#new-login-id', (i) => [...i.closest('.defs').querySelectorAll('.def-name')].map((n) => n.textContent));
console.log('saved in settings:', saved);
await page.locator('h3:has-text("Login IDs")').scrollIntoViewIfNeeded();
await page.screenshot({ path: `${OUT}/login-ids-settings.png` });

// New login: pills show, a tap fills the username and highlights that pill.
await page.click('.bar .back');
await page.click('.toolbar .add'); await page.click('.kind-login');
console.log('pills:', await page.$$eval('.id-pills .pill', (p) => p.map((x) => x.textContent)));
await page.fill('#f-name', 'Prairie Hardware');
await page.click('.id-pills .pill:has-text("pat_k_77")');
console.log('username after tap:', await page.inputValue('#f-username'), '| highlighted:', await page.$eval('.id-pills [aria-pressed=true]', (p) => p.textContent));
await page.waitForTimeout(300);
await page.screenshot({ path: `${OUT}/login-ids-new-item.png` });
await page.click('button:has-text("Save")');
await page.waitForSelector('h2:has-text("Prairie Hardware")');
console.log('saved item shows username:', (await page.textContent('body')).includes('pat_k_77'));

// Editing an existing item: no pills (new items only).
await page.click('button:has-text("Edit")');
await page.waitForSelector('#f-username');
console.log('pills when editing:', await page.$$eval('.id-pills .pill', (p) => p.length));
await page.click('button:has-text("Cancel")');

// Survives lock and unlock.
await page.reload();
await page.fill('#pw', M); await page.click('button[type=submit]');
await page.waitForSelector('input[type=search]');
await page.click('.toolbar .add'); await page.click('.kind-login');
console.log('pills after unlocking again:', await page.$$eval('.id-pills .pill', (p) => p.map((x) => x.textContent)));
console.log('problems:', problems);
await browser.close();
