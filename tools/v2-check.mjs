import { chromium } from 'playwright-core';
const BASE = process.env.BASE || 'http://localhost:8080/';
const VIEWS = (process.env.VIEWS || 'direct,defis').split(',');
const WAIT = +(process.env.WAIT || 16000);
const OUT = process.env.OUT || 'docs/captures';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
for (const size of (process.env.SIZES || 'mobile,desktop').split(',')) {
  const ctx = await browser.newContext(size === 'mobile' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' } : { viewport: { width: 1440, height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const page = await ctx.newPage();
  const errors = [], failed = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => failed.push(r.url() + ' ' + (r.failure()?.errorText || '')));
  page.on('response', r => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });
  await page.goto(BASE + '#' + VIEWS[0], { waitUntil: 'networkidle' });
  for (const v of VIEWS) {
    await page.evaluate(v => { location.hash = '#' + v; }, v);
    await page.waitForTimeout(WAIT);
    const info = await page.evaluate(v => { const el = document.querySelector('#view-' + v); return { exists: !!el, overflow: document.documentElement.scrollWidth > innerWidth + 1, text: (el?.innerText || '').slice(0, 3000) }; }, v);
    console.log(size, v, JSON.stringify(info));
    await page.screenshot({ path: OUT + '/' + size + '-' + v + '.png', fullPage: false });
    // full content screenshots by scrolling
    const h = await page.evaluate(v => document.querySelector('#view-' + v)?.scrollHeight || 0, v);
    console.log(size, v, 'scrollHeight', h);
  }
  if (process.env.SOUND) {
    await page.click('#soundBtn'); await page.waitForTimeout(800);
    console.log(size, 'sound', await page.evaluate(() => document.querySelector('#soundBtn').getAttribute('aria-pressed') + ' ' + localStorage.getItem('astro.audio') + ' toast=' + document.querySelector('#toast').textContent));
    await page.screenshot({ path: OUT + '/' + size + '-son.png' });
    await page.click('#settingsBtn'); await page.waitForTimeout(600);
    await page.screenshot({ path: OUT + '/' + size + '-reglages-son.png' });
  }
  console.log(size, 'console errors:', errors.length, errors.slice(0, 10));
  console.log(size, 'failed requests:', failed.length, failed.slice(0, 10));
  await ctx.close();
}
await browser.close();
