// Face ID / Touch ID with a pretend fingerprint reader (Chrome's virtual authenticator with PRF).
import { chromium } from 'playwright-core';
const URL = process.argv[2] || 'http://localhost:4173/';
{
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', (m) => { if (m.type() === 'error') problems.push(m.text()); });
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message));
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', ctap2Version: 'ctap2_1', transport: 'internal', hasResidentKey: true,
    hasUserVerification: true, isUserVerified: true, hasPrf: true, automaticPresenceSimulation: true } });
  const M = 'Tractor-Lantern-Orchard-Gravel-19';
  await page.goto(URL);
  await page.waitForSelector('#pw2');
  await page.fill('#pw', M); await page.fill('#pw2', M); await page.check('#understood');
  await page.click('button[type=submit]');
  await page.waitForSelector('#a-0');
  await page.click('text=Skip for now');
  await page.click('text=Continue to my vault');
  await page.waitForSelector('input[type=search]');
  const add = async (name, pw, important) => {
    await page.click('text=+ Add'); await page.click('.kind-login'); await page.fill('#f-name', name); await page.fill('#f-password', pw);
    if (important) await page.selectOption('#f-tier', 'important');
    await page.click('button:has-text("Save")');
    await page.waitForSelector(`h2:has-text("${name}")`);
    await page.click('.bar .back');
  };
  await add('Streamflix', 'Fake-Stream-Pass-111', false);
  await add('Prairie Bank', 'Fake-Bank-Pass-999', true);
  await page.click('.bar .icon');
  await page.waitForSelector('.bio-setting button');
  console.log('settings says:', await page.textContent('.bio-setting'));
  await page.click('.bio-setting button:has-text("Switch on")');
  await page.fill('#bio-pw', 'wrong password');
  await page.click('.overlay button:has-text("Next")');
  await page.waitForSelector('.overlay .error:not(:empty)');
  console.log('wrong pw:', await page.textContent('.overlay .error'));
  await page.fill('#bio-pw', M);
  await page.click('.overlay button:has-text("Next")');
  await page.waitForSelector('.overlay button:has-text("Use Face ID")');
  await page.click('.overlay button[type=submit]');
  await page.waitForTimeout(800);
  if (await page.$('.overlay')) {
    console.log('overlay still open, button:', await page.textContent('.overlay button[type=submit]'), 'err:', await page.textContent('.overlay .error'));
    await page.click('.overlay button[type=submit]');
    await page.waitForSelector('.overlay', { state: 'detached', timeout: 5000 });
  }
  await page.waitForSelector('.bio-setting button:has-text("Switch off")');
  console.log('settings now:', await page.textContent('.bio-setting p'));
  await page.click('.bar .lock');
  await page.waitForSelector('.bio-btn');
  await page.click('.bio-btn');
  await page.waitForSelector('input[type=search]');
  console.log('unlocked by face; list:', await page.textContent('.entries'));
  console.log('important bar:', await page.textContent('body').then((t) => /Important/.test(t)));
  // Important opens with a fresh touch too (his choice, 2026-11-29).
  await page.click('button.important-bar');
  await page.waitForSelector('.overlay .bio-btn');
  await page.click('.overlay .bio-btn');
  await page.waitForSelector('.important-bar.open');
  console.log('Important opened by a fresh touch; list:', await page.textContent('.entries'));
  // Wrong-device style failure: remove credentials, try again
  await page.click('.bar .lock');
  await cdp.send('WebAuthn.clearCredentials', { authenticatorId });
  await page.waitForSelector('.bio-btn');
  await page.click('.bio-btn');
  await page.waitForTimeout(1500);
  console.log('after passkey gone, error:', await page.textContent('.error'));
  await page.fill('#pw', M); await page.click('button[type=submit]');
  await page.waitForSelector('input[type=search]');
  console.log('problems:', problems);
  await browser.close();
}
