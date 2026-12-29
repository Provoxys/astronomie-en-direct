import { chromium } from 'playwright-core';
const BASE = process.env.BASE || 'https://provoxys.github.io/astronomie-en-direct/';
const OUT = 'docs/captures';
const VIEWS = ['direct', 'ciel', 'soiree', 'planetes', 'iss', 'evenements', 'catalogue', 'systeme', 'apprendre', 'journal', 'defis'];
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
for (const size of ['mobile', 'desktop']) {
  const ctx = await browser.newContext(size === 'mobile' ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris' } : { viewport: { width: 1440, height: 900 }, locale: 'fr-FR', timezoneId: 'Europe/Paris' });
  const page = await ctx.newPage();
  const errors = [], failed = [];
  let cur = 'load';
  page.on('console', m => { if (m.type() === 'error') errors.push(cur + ': ' + m.text().slice(0, 200)); });
  page.on('pageerror', e => errors.push(cur + ': pageerror ' + e.message));
  page.on('requestfailed', r => failed.push(cur + ': ' + (r.failure()?.errorText || '') + ' ' + r.url().slice(0, 140)));
  page.on('response', r => { if (r.status() >= 400) failed.push(cur + ': ' + r.status() + ' ' + r.url().slice(0, 140)); });
  await page.goto(BASE + '#direct', { waitUntil: 'load' });
  const swv = await page.evaluate(async () => (await (await fetch('sw.js', { cache: 'no-store' })).text()).match(/astro-v\d+/)?.[0]);
  console.log(size, 'sw', swv);
  for (const v of VIEWS) {
    cur = v;
    await page.evaluate(v => { location.hash = '#' + v; }, v);
    const wait = (v === 'direct' || v === 'iss') ? 17000 : 4000;
    await page.waitForTimeout(wait);
    const info = await page.evaluate(v => { const el = document.querySelector('#view-' + v); return { active: el?.classList.contains('active'), overflow: document.documentElement.scrollWidth > innerWidth + 1, h1: el?.querySelector('h1')?.textContent || '', len: (el?.innerText || '').length, fails: [...(el?.querySelectorAll('.live-fail') || [])].map(x => x.textContent.trim().slice(0, 120)) }; }, v);
    console.log(size, v, JSON.stringify(info));
    if (v === 'ciel' && size === 'mobile') {
      await page.screenshot({ path: OUT + '/live-v2-mobile-ciel.png' });
      await page.click('#toolsToggle'); await page.waitForTimeout(500);
      await page.screenshot({ path: OUT + '/live-v2-mobile-ciel-outils.png' });
      await page.click('#toolsToggle');
    } else if (v === 'direct') await page.screenshot({ path: OUT + '/live-v2-' + size + '-direct.png' });
    else if (v === 'defis') await page.screenshot({ path: OUT + '/live-v2-' + size + '-defis.png' });
    else await page.screenshot({ path: OUT + '/live-v2-' + size + '-' + v + '.png' });
    if (v === 'direct') {
      const txt = await page.evaluate(() => [...document.querySelectorAll('#view-direct .live-card')].map(c => c.querySelector('h2')?.textContent.trim() + ' => ' + (c.querySelector('.live-status')?.textContent.trim() || '').slice(0, 110) + (c.querySelector('.live-fail') ? ' [ECHEC]' : '')).join('\n'));
      console.log(size, 'direct cards:\n' + txt);
    }
    if (v === 'planetes') {
      await page.locator('#plTabs button', { hasText: 'Lune' }).first().click(); await page.waitForTimeout(3000);
      await page.locator('.globe-card').scrollIntoViewIfNeeded(); await page.waitForTimeout(1200);
      console.log(size, 'moon globe canvas', await page.locator('[data-globe="Moon"] canvas').count());
      await page.screenshot({ path: OUT + '/live-v2-' + size + '-lune3d.png' });
      await page.locator('#plTabs button').first().click(); await page.waitForTimeout(1500);
      for (const p of ['Mars', 'Jupiter', 'Saturn']) {
        const c = page.locator('#plBody [data-p="' + p + '"]').first(); await c.scrollIntoViewIfNeeded(); await c.click(); await page.waitForTimeout(3000);
        console.log(size, p, 'globe canvas', await page.locator('#sheetBody [data-globe] canvas').count());
        if (p === 'Saturn') await page.screenshot({ path: OUT + '/live-v2-' + size + '-globe-saturne.png' });
        await page.click('#sheetClose'); await page.waitForTimeout(500);
      }
    }
  }
  // sound
  cur = 'son';
  await page.click('#soundBtn'); await page.waitForTimeout(1200);
  console.log(size, 'sound pressed', await page.getAttribute('#soundBtn', 'aria-pressed'));
  await page.click('#soundBtn');
  console.log(size, 'CONSOLE ERRORS', errors.length); errors.forEach(e => console.log('  E', e));
  console.log(size, 'FAILED REQUESTS', failed.length); failed.forEach(e => console.log('  F', e));
  await ctx.close();
}
await browser.close();
