import { chromium } from 'playwright-core';
const BASE = process.env.BASE || 'http://localhost:8080/';
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-webgl', '--no-sandbox'] });
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'fr-FR', timezoneId: 'Europe/Paris', acceptDownloads: true });
const page = await ctx.newPage();
const errors = [], failed = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('requestfailed', r => failed.push(r.url()));
page.on('response', r => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });
await page.goto(BASE + '#journal', { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
// journal: add entry, export, reimport
await page.fill('#jObj', 'M42 — Grande nébuleuse d’Orion');
await page.fill('#jNotes', 'Trapèze visible');
await page.click('#jSave');
await page.waitForTimeout(500);
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('#jExp')]);
const path = await dl.path();
const fs = await import('node:fs');
const exported = JSON.parse(fs.readFileSync(path, 'utf8'));
console.log('journal export entries:', exported.observations?.length, exported.observations?.[0]?.objet);
await page.evaluate(() => localStorage.removeItem('astro.journal'));
await page.reload({ waitUntil: 'networkidle' }); await page.waitForTimeout(1500);
await page.setInputFiles('#jImp', { name: 'j.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(exported)) });
await page.waitForTimeout(800);
console.log('journal after import:', await page.evaluate(() => JSON.parse(localStorage.getItem('astro.journal') || '[]').length), (await page.innerText('#jList')).slice(0, 60).replace(/\s+/g, ' '));
// events ics
await page.evaluate(() => { location.hash = '#evenements'; }); await page.waitForTimeout(5000);
const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#evIcs')]);
const ics = fs.readFileSync(await dl2.path(), 'utf8');
console.log('ics events:', (ics.match(/BEGIN:VEVENT/g) || []).length, ics.slice(0, 40).replace(/\r\n/g, '|'));
// night mode
await page.evaluate(() => { location.hash = '#ciel'; }); await page.waitForTimeout(2000);
const btns = await page.evaluate(() => [...document.querySelectorAll('.topbar button')].map(b => b.id + ':' + (b.getAttribute('aria-label') || '')));
console.log('topbar buttons', btns);
const night = page.locator('.topbar button[aria-label*="nuit" i], .topbar button[aria-label*="rouge" i]').first();
if (await night.count()) { await night.click(); await page.waitForTimeout(1500); await page.screenshot({ path: 'docs/captures/mobile-ciel-nuit-rouge.png' }); console.log('night class', await page.evaluate(() => document.documentElement.className + ' ' + document.body.className)); }
// search on sky
await page.fill('#skySearch', 'Saturne'); await page.waitForTimeout(800);
console.log('search results:', (await page.innerText('#skyResults').catch(() => '')).slice(0, 80).replace(/\s+/g, ' '));
// offline
await page.waitForTimeout(3000);
const sw = await page.evaluate(async () => { const r = await navigator.serviceWorker?.getRegistration(); return r ? (r.active?.state || 'registered') : 'none'; });
console.log('service worker:', sw);
await ctx.setOffline(true);
await page.reload({ waitUntil: 'load' }).catch(e => console.log('offline reload error', e.message));
await page.waitForTimeout(4000);
console.log('offline sky canvas:', await page.evaluate(() => { const c = document.querySelector('#skyCanvas'); if (!c) return 'no canvas'; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let lit = 0; for (let i = 0; i < d.length; i += 400) if (d[i] + d[i+1] + d[i+2] > 120) lit++; return lit; }));
await page.screenshot({ path: 'docs/captures/mobile-hors-ligne.png' });
await ctx.setOffline(false);
console.log('console errors:', errors.length, errors.slice(0, 8));
console.log('failed requests:', failed.length, failed.slice(0, 8));
await browser.close();
