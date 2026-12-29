// Test navigateur réel (Chromium headless) : console, réseau, rendu, captures.
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const BASE = process.env.BASE || 'http://localhost:8080/';
const VIEWS = (process.env.VIEWS || 'ciel,soiree,planetes,iss,evenements,catalogue,systeme,apprendre,journal').split(',');
const OUT = process.env.OUT || 'docs/captures';
const SIZES = (process.env.SIZES || 'mobile,desktop').split(',');
fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'] });
let problems = 0;
for (const size of SIZES) {
  const ctx = await browser.newContext(size === 'mobile' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' } : { viewport: { width: 1440, height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const page = await ctx.newPage();
  const errors = [], failed = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('requestfailed', r => failed.push(r.url() + ' ' + (r.failure()?.errorText || '')));
  page.on('response', r => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });
  await page.goto(BASE + '#ciel', { waitUntil: 'networkidle' });
  for (const v of VIEWS) {
    await page.evaluate(v => { location.hash = '#' + v; }, v);
    await page.waitForTimeout(+(process.env.WAIT || 4500));
    if (v === 'iss' || v === 'soiree' || v === 'evenements') await page.waitForTimeout(3000);
    const info = await page.evaluate(v => {
      const el = document.querySelector('#view-' + v);
      const ov = [...(el?.querySelectorAll('*') || [])].filter(n => n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).overflowX === 'visible' && n.clientWidth > 0).length;
      return { exists: !!el, text: (el?.innerText || '').slice(0, 160).replace(/\s+/g, ' '), docOverflowX: document.documentElement.scrollWidth > window.innerWidth + 1, viewOverflowX: el ? el.scrollWidth > el.clientWidth + 1 : null, errorCard: !!el?.querySelector('.card.error'), ov };
    }, v);
    await page.screenshot({ path: OUT + '/' + size + '-' + v + '.png' });
    console.log(size, v, JSON.stringify(info));
    if (!info.exists || info.errorCard || info.viewOverflowX) problems++;
  }
  console.log(size, 'console errors:', errors.length, errors.slice(0, 10));
  console.log(size, 'failed requests:', failed.length, failed.slice(0, 10));
  problems += errors.length + failed.length;
  await ctx.close();
}
await browser.close();
console.log('PROBLEMS', problems);
process.exit(problems ? 1 : 0);
