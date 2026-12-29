import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-webgl', '--no-sandbox'] });
for (const size of ['mobile', 'desktop']) {
  const ctx = await browser.newContext(size === 'mobile' ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'fr-FR' } : { viewport: { width: 1440, height: 900 }, locale: 'fr-FR' });
  const page = await ctx.newPage();
  await page.goto('http://localhost:8080/#ciel', { waitUntil: 'networkidle' });
  for (const v of ['soiree', 'catalogue', 'apprendre']) {
    await page.evaluate(v => { location.hash = '#' + v; }, v);
    await page.waitForTimeout(4000);
    const res = await page.evaluate(v => {
      const el = document.querySelector('#view-' + v);
      return [...el.querySelectorAll('*')].filter(n => n.scrollWidth > n.clientWidth + 2 && getComputedStyle(n).overflowX === 'visible' && n.clientWidth > 0).map(n => {
        const r = n.getBoundingClientRect(); const p = n.parentElement; const pr = p.getBoundingClientRect();
        return n.tagName + '.' + n.className + ' sw=' + n.scrollWidth + ' cw=' + n.clientWidth + ' right=' + Math.round(r.right) + ' parentRight=' + Math.round(pr.right) + ' parentOverflow=' + getComputedStyle(p).overflowX + ' text=' + (n.textContent || '').trim().slice(0, 50);
      });
    }, v);
    console.log(size, v, JSON.stringify(res, null, 1));
  }
  await ctx.close();
}
await browser.close();
