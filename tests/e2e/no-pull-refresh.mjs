// Pulling down at the top of the page must not refresh (a refresh locks the vault),
// while normal scrolling still works.
import { chromium } from 'playwright-core';
const URL = process.argv[2] || 'http://localhost:4173/';
const OUT = process.env.OUT || '/tmp/e2e';
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const page = await (await browser.newContext({ viewport: { width: 390, height: 600 }, isMobile: true, hasTouch: true })).newPage();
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
for (let i = 0; i < 14; i++) {
  await page.click('.toolbar .add'); await page.click('.kind-login');
  await page.fill('#f-name', `Shop ${String(i).padStart(2, '0')}`);
  await page.click('button:has-text("Save")');
  await page.waitForSelector('.bar .back'); await page.click('.bar .back');
  await page.waitForSelector('input[type=search]');
}
check('page has turned off overscroll', await page.evaluate(() =>
  getComputedStyle(document.documentElement).overscrollBehaviorY === 'none' && getComputedStyle(document.body).overscrollBehaviorY === 'none'));

// A finger drag, as the browser would report it. Returns whether the app held it back.
const drag = (dy) => page.evaluate((dy) => {
  const el = document.querySelector('.entries li') || document.body;
  const r = el.getBoundingClientRect();
  const mk = (y) => new Touch({ identifier: 1, target: el, clientX: r.left + 20, clientY: y });
  const y0 = 200;
  el.dispatchEvent(new TouchEvent('touchstart', { touches: [mk(y0)], bubbles: true, cancelable: true }));
  const ev = new TouchEvent('touchmove', { touches: [mk(y0 + dy)], bubbles: true, cancelable: true });
  el.dispatchEvent(ev);
  el.dispatchEvent(new TouchEvent('touchend', { touches: [], bubbles: true, cancelable: true }));
  return ev.defaultPrevented;
}, dy);

await page.evaluate(() => window.scrollTo(0, 0));
check('pull down at the top is held back', await drag(80));
check('scroll down from the top still works', !(await drag(-80)));
await page.evaluate(() => window.scrollTo(0, 400));
check('scroll back up while partway down still works', !(await drag(80)));

// Real touch scrolling through the browser still moves the page both ways.
const cdp = await page.context().newCDPSession(page);
const swipe = async (y0, y1) => {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: y0 }] });
  for (let i = 1; i <= 10; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: y0 + ((y1 - y0) * i) / 10 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(400);
};
await page.evaluate(() => window.scrollTo(0, 0));
await swipe(500, 150);
const down = await page.evaluate(() => window.scrollY);
check('finger swipe scrolls the list down', down > 100);
await swipe(150, 500);
const up = await page.evaluate(() => window.scrollY);
check('finger swipe scrolls back up', up < down);
await page.evaluate(() => { window.__notReloaded = true; window.scrollTo(0, 0); });
await swipe(150, 550);
await page.waitForTimeout(800);
check('finger pull-down at the top does not reload the page', await page.evaluate(() => window.__notReloaded === true));
check('still unlocked after all that', !!(await page.$('input[type=search]')));
await page.screenshot({ path: `${OUT}/no-pull-refresh.png` });
await browser.close();
if (problems.length) { console.log(problems.join('\n')); process.exit(1); }
console.log('all good');
