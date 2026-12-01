// Trusted CDP touch input: touchStart, touchMove 150 px, touchCancel, double tap. See README for usage.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const srcArg = args.find((a) => a.startsWith('--src='));
const dragmode = args.includes('--zoom') ? 'zoom' : 'pan';
const versions = args.filter((a) => !a.startsWith('--'));
const runs = srcArg
  ? [{ label: 'custom', query: `src=${encodeURIComponent(srcArg.slice(6))}` }]
  : (versions.length ? versions : ['3.7.0', '4.3.1']).map((v) => ({ label: v, query: `v=${v}` }));
for (const run of runs) run.query += `&dragmode=${dragmode}`;

const PAN_PX = 150;
const pageUrl = pathToFileURL(new URL('index.html', import.meta.url).pathname).href;
mkdirSync(new URL('screenshots/', import.meta.url), { recursive: true });

const browser = await chromium.launch();
let failed = false;

for (const run of runs) {
  const context = await browser.newContext({
    viewport: { width: 640, height: 480 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1
  });
  const page = await context.newPage();
  await page.goto(`${pageUrl}?${run.query}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.ready === true, null, { timeout: 120000 });
  const version = await page.evaluate(() => window.plotlyVersion);
  const cdp = await context.newCDPSession(page);

  const box = await page.locator('.nsewdrag').boundingBox();
  const x = Math.round(box.x + box.width / 2);
  const y = Math.round(box.y + box.height / 2);
  const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });

  const results = { before: await page.evaluate(() => window.measure()) };

  await touch('touchStart', [{ x, y }]);
  for (let step = 1; step <= 10; step++) {
    await touch('touchMove', [{ x: x + (PAN_PX * step) / 10, y: dragmode === 'zoom' ? y + (PAN_PX * step) / 20 : y }]);
    await page.waitForTimeout(16);
  }
  await touch('touchCancel', []);
  await page.waitForTimeout(1500);
  results.afterCancel = await page.evaluate(() => window.measure());

  for (let tap = 0; tap < 2; tap++) {
    await touch('touchStart', [{ x, y }]);
    await touch('touchEnd', []);
    await page.waitForTimeout(80);
  }
  await page.waitForTimeout(1500);
  results.afterDoubleTap = await page.evaluate(() => window.measure());

  const tag = run.label === 'custom' ? `${version}-custom` : version;
  const shot = `screenshots/plotly-${tag}-${dragmode}-after-${dragmode === 'zoom' ? 'cancel' : 'double-tap'}.png`;
  await page.screenshot({ path: new URL(shot, import.meta.url).pathname });

  console.log(`\nplotly.js ${version} (${run.label}), dragmode ${dragmode}`);
  console.table(Object.fromEntries(Object.entries(results).map(([k, v]) => [k, {
    'offset x (px)': v.offsetX,
    'offset y (px)': v.offsetY,
    'x range': v.xRange.join(' .. '),
    '_dragdata set': v.dragdataSet,
    'zoombox shown': v.zoomboxShown,
    'plotly_relayout events': v.relayoutEvents
  }])));
  console.log(`screenshot: ${shot}`);

  const { afterCancel, afterDoubleTap } = results;
  const stuck = afterCancel.dragdataSet || afterCancel.zoomboxShown ||
    [afterCancel, afterDoubleTap].some((r) => Math.abs(r.offsetX) > 1 || Math.abs(r.offsetY) > 1);
  console.log(stuck
    ? 'RESULT: bug reproduced. The cancelled drag left its preview or its drag state behind.'
    : 'RESULT: no bug. The cancelled drag left nothing behind.');
  failed ||= stuck;
  await context.close();
}

await browser.close();
process.exitCode = failed ? 1 : 0;
