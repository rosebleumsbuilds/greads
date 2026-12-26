// Renders art/scene.html to image files. Needs Chrome, playwright-core (path in PLAYWRIGHT) and ffmpeg-free webp via canvas.
import { writeFileSync } from 'node:fs';
const { chromium } = await import(process.env.PLAYWRIGHT ?? 'playwright-core');
const b = await chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/google-chrome' });
const p = await b.newPage({ viewport: { width: 1800, height: 1000 } });
await p.goto(new URL('scene.html', import.meta.url).href);
await p.evaluate(() => Promise.all([document.fonts.load('40px Yarn', 'GReads'), document.fonts.load('40px Sign', 'CAFE')]));
await p.waitForTimeout(300);
const jobs = [['sky', 1800, .8], ['ground', 1800, .85], ['wordmark', 640, .9], ['felt-tile', 300, .7], ['paper-tile', 300, .7]];
const save = async (id, width, quality, type, file) => {
  const png = await p.locator(`#${id}`).screenshot({ omitBackground: true, animations: 'disabled' });
  const url = await p.evaluate(async ([src, w, q, t]) => {
    const i = new Image(); i.src = src; await i.decode();
    const c = document.createElement('canvas'); c.width = w; c.height = Math.round(i.height * w / i.width);
    const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, c.width, c.height); return c.toDataURL(t, q);
  }, [`data:image/png;base64,${png.toString('base64')}`, width, quality, type]);
  writeFileSync(new URL(file, import.meta.url), Buffer.from(url.split(',')[1], 'base64'));
};
for (const [id, w, q] of jobs) await save(id, w, q, 'image/webp', `../src/assets/${id}.webp`);
for (const w of [192, 512]) await save('icon', w, 1, 'image/png', `../public/icon-${w}.png`);
await b.close();
