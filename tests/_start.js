/* Hilfen für Tests mit festem Datum: startet die App an einem Tag mit einem frischen Plan */
const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
module.exports = async run => {
  const results = [], errors = [];
  const ok = (n, c, i = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
  try {
    const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
    // prep läuft in der Seite mit dem fertigen Zustand und darf ihn ändern
    const open = async (day, prep = () => {}, arg) => {
      const p = await (await b.createBrowserContext()).newPage(); p.on('pageerror', e => errors.push(e.message));
      await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      await p.evaluateOnNewDocument(d => { const R = Date; const real = R.now(); window.__day = localStorage.getItem('__day') || d; const off = new R(`${window.__day}T10:00:00`).getTime() - real; window.__skip = 0; window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off + window.__skip); } static now() { return R.now() + off + window.__skip; } }; }, day);
      await p.goto(ENV.URL, { waitUntil: 'networkidle0' });
      await p.evaluate(() => { state = buildPlan({ ...onbDefaults(), rooms: { kueche: 1, bad: 1, schlaf: 1, wohn: 1 }, weekday: '30', saturday: '60' }).state; });
      await p.evaluate(prep, arg); await p.evaluate(() => save());
      await p.reload({ waitUntil: 'networkidle0' }); return p;
    };
    // Am selben Gerät an einem anderen Tag weitermachen
    const goTo = async (p, day) => { await p.evaluate(d => localStorage.setItem('__day', d), day); await p.reload({ waitUntil: 'networkidle0' }); };
    const click = async (p, s) => { await p.$eval(s, e => e.click()); await sleep(450); };
    await run({ ok, open, goTo, click, sleep, OUT: ENV.OUT });
    console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
    await b.close();
  } catch (e) { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); }
};
