// Archive an item, find it under "Archived", search hides it, unarchive brings it back.
import { chromium } from 'playwright-core';
const URL = process.argv[2] || 'http://localhost:4173/';
const OUT = process.env.OUT || '/tmp/e2e';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })).newPage();
const problems = [];
page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
const check = (label, ok) => { console.log(ok ? 'ok  ' : 'FAIL', label); if (!ok) problems.push(label); };
const M = 'Tractor-Lantern-Orchard-Gravel-19';
await page.goto(URL);
await page.waitForSelector('#pw2');
await page.fill('#pw', M); await page.fill('#pw2', M); await page.check('#understood');
await page.click('button[type=submit]');
await page.waitForSelector('#a-0');
await page.click('text=Skip for now');
await page.click('text=Continue to my vault');
await page.waitForSelector('input[type=search]');
const add = async (name, user) => {
  await page.click('.toolbar .add'); await page.click('.kind-login');
  await page.fill('#f-name', name);
  await page.fill('#f-username', user);
  await page.click('button:has-text("Save")');
  await page.waitForSelector(`h2:has-text("${name}")`);
  await page.click('.bar .back');
};
await add('Streamflix', 'pat@example.com');
await add('Old Video Club', 'pat.k');
await add('Acme Hardware', 'pat');
const names = () => page.$$eval('.entries li .name-text', (els) => els.map((e) => e.textContent));
check('no Archived link before anything is archived', !(await page.$('.archived-link')));

await page.click('.entries .name-text:has-text("Old Video Club")');
await page.click('.actions button:has-text("Archive")');
await page.waitForSelector('.archived-link');
check('archived item left the list', !(await names()).includes('Old Video Club'));
check('Archived link shows 1', (await page.textContent('.archived-link .count')).includes('1'));
await page.screenshot({ path: `${OUT}/archive-list-link.png` });

await page.fill('input[type=search]', 'video');
check('search hides archived items', (await names()).length === 0);
check('offers "Look in Archived (1)"', !!(await page.$('button:has-text("Look in Archived (1)")')));
await page.click('button:has-text("Look in Archived")');
await page.waitForSelector('.archived-list');
check('archived page lists it', (await names()).join() === 'Old Video Club');
await page.fill('input[type=search]', '');
await page.screenshot({ path: `${OUT}/archive-page.png` });

await page.click('.entries .name-text:has-text("Old Video Club")');
await page.waitForSelector('.archived-bar');
check('back button says Archived', (await page.textContent('.bar .back')).includes('Archived'));
await page.screenshot({ path: `${OUT}/archive-item.png` });

// Survives locking and unlocking.
await page.click('.bar .lock');
await page.fill('#pw', M); await page.click('button[type=submit]');
await page.waitForSelector('.archived-link');
check('still archived after unlocking', !(await names()).includes('Old Video Club'));

await page.click('.archived-link');
await page.click('.entries .name-text:has-text("Old Video Club")');
await page.click('.archived-bar button:has-text("Unarchive")');
await page.waitForSelector('.archived-bar', { state: 'detached' });
await page.click('.bar .back');
check('empty archive page says so', (await page.textContent('.entries')).includes('Nothing archived'));
await page.click('.bar .back');
check('back in the main list', (await names()).includes('Old Video Club'));
check('Archived link gone', !(await page.$('.archived-link')));

// Wide screen: list and item side by side.
await page.setViewportSize({ width: 1100, height: 800 });
await page.click('.entries .name-text:has-text("Streamflix")');
await page.click('.detail-pane .actions button:has-text("Archive")');
await page.waitForSelector('.archived-link');
await page.click('.archived-link');
await page.click('.entries .name-text:has-text("Streamflix")');
await page.waitForSelector('.detail-pane .archived-bar');
await page.screenshot({ path: `${OUT}/archive-wide.png` });
check('wide: archived item opens beside the archived list', (await names()).join() === 'Streamflix');

console.log('problems:', problems);
await browser.close();
process.exit(problems.length ? 1 : 0);
