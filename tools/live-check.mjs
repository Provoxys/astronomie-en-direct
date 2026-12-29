import { chromium } from 'playwright-core';
const BASE = 'https://provoxys.github.io/astronomie-en-direct/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-webgl', '--no-sandbox'] });
let problems = 0;
for (const size of ['mobile', 'desktop']) {
  const ctx = await browser.newContext(size === 'mobile' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' } : { viewport: { width: 1440, height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const page = await ctx.newPage();
  const errors = [], failed = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => failed.push(r.url() + ' ' + (r.failure()?.errorText || '')));
  page.on('response', r => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });
  await page.goto(BASE + '#ciel', { waitUntil: 'networkidle' });
  for (const v of ['ciel', 'soiree', 'planetes', 'iss', 'evenements', 'catalogue', 'systeme', 'apprendre', 'journal']) {
    await page.evaluate(v => { location.hash = '#' + v; }, v);
    await page.waitForTimeout(4500);
    const info = await page.evaluate(v => { const el = document.querySelector('#view-' + v); return { exists: !!el, err: !!el?.querySelector('.card.error'), text: (el?.innerText || '').slice(0, 70).replace(/\s+/g, ' ') }; }, v);
    if (v === 'ciel') {
      info.sky = await page.evaluate(() => { const c = document.querySelector('#skyCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0, bright = 0; for (let i = 0; i < d.length; i += 16) { const s = d[i] + d[i+1] + d[i+2]; if (s > 60) lit++; if (s > 400) bright++; } return { w: c.width, h: c.height, litSamples: lit, brightSamples: bright }; });
    }
    if (v === 'systeme') info.webgl = await page.evaluate(() => { const c = document.querySelector('#view-systeme canvas'); return c ? c.width + 'x' + c.height : 'none'; });
    await page.screenshot({ path: 'docs/captures/live-' + size + '-' + v + '.png' });
    console.log(size, v, JSON.stringify(info));
    if (!info.exists || info.err) problems++;
  }
  console.log(size, 'console errors:', errors.length, errors.slice(0, 10));
  console.log(size, 'failed requests:', failed.length, failed.slice(0, 10));
  problems += errors.length + failed.length;
  await ctx.close();
}
await browser.close();
console.log('PROBLEMS', problems);
