const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const results = []; const errors = [];
const ok = (n, c, i = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
(async () => {
  const browser = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  const p = await browser.newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(ENV.URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('artofhome.onboarding', JSON.stringify({ step: ONB_STEPS.indexOf('summary'), ans: { ...onbDefaults(), household: '1', rooms: { kueche: 1, bad: 1, schlaf: 1, wohn: 1 }, weekday: '10', saturday: '30', sunday: 'free', tidiness: 'pile', equipment: ['washer', 'vacuum'], hotspots: ['clothes', 'dishes'] } })); });
  await p.reload({ waitUntil: 'networkidle0' });
  const rec = await p.$eval('#onbRec', el => el.textContent).catch(() => null);
  ok('Knapper Rahmen: Vorschau schlägt mehr Zeit vor', /Auf \d+ Min\. pro Werktag erhöhen/.test(rec || ''), rec);
  await p.screenshot({ path: ENV.OUT + '/vorschau.png', fullPage: true });
  await p.$eval('#onbRec', el => el.click()); await new Promise(r => setTimeout(r, 300));
  const wd = await p.evaluate(() => ui.onb.ans.weekday);
  ok('Knopf übernimmt den Vorschlag', rec && rec.includes(wd), 'weekday = ' + wd);
  ok('Danach kein weiterer Vorschlag', !(await p.$('#onbRec')));
  // Großzügiger Rahmen: keine Warnung
  await p.evaluate(() => { ui.onb.ans.weekday = '60'; ui.onb.ans.saturday = '120'; render(); }); await new Promise(r => setTimeout(r, 200));
  ok('Großzügiger Rahmen: keine Warnung', !(await p.$('#main .banner')));
  await browser.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
