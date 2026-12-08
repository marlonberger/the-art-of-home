const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const OUT = ENV.OUT;
const results = []; const errors = [];
const ok = (n, c, i = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errors.push(m.text()); });
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(ENV.URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => {
    localStorage.clear();
    const a = { ...onbDefaults(), name: 'Alex', household: '2', floors: '2', rooms: { kueche: 1, bad: 2, schlaf: 1, wohn: 1, buero: 1, flur: 1, treppe: 1, balkon: 1 }, weekday: '30', saturday: '90', equipment: ['washer', 'dryer', 'dishwasher', 'robot', 'handheld', 'coffee'], robots: 2, robotStation: 'yes', robotMop: 'station', laundry: 'fixed', laundryDay: '6', shopDay: '5', trashDay: '3' };
    const s = buildPlan(a).state; const T = today();
    for (let i = 1; i < 10; i++) { const t = s.tasks[i]; s.log.push({ id: 'l' + i, taskId: t.id, title: t.title, roomId: t.roomId, date: addDays(T, -i), ts: Date.now() - i * 864e5, minutes: 10 + i * 3, type: 'done' }); }
    // einen Tag absichtlich überbuchen
    const d = addDays(T, 3); s.tasks.push({ id: 'big1', title: 'Keller entrümpeln', roomId: null, minutes: 90, minVersion: 'Eine Kiste', priority: 2, recur: { type: 'none', interval: 1 }, due: d, notes: '', products: [], applianceIds: [] });
    localStorage.setItem('artofhome.v1', JSON.stringify(s));
  });
  await p.reload({ waitUntil: 'networkidle0' });
  await p.evaluate(() => { location.hash = '#/kalender'; }); await sleep(400);
  const cells = await p.$$eval('.cal-day', els => els.map(e => ({ d: e.dataset.date, lbl: e.getAttribute('aria-label'), over: !!e.querySelector('.load.over'), past: !!e.querySelector('.load.past span[style*="width:"]:not([style*="width:0%"])'), big: !!e.querySelector('i.big:not(.none)') })));
  const T = await p.evaluate(() => today()); const D3 = await p.evaluate(() => addDays(today(), 3));
  const c3 = cells.find(c => c.d === D3);
  ok('Überbuchter Tag markiert', c3 && c3.over, c3 && c3.lbl);
  ok('Vergangene Tage zeigen Erledigtes', cells.filter(c => c.d < T && c.past).length >= 5);
  ok('Größere Aufgaben als Raute', cells.some(c => c.big) && cells.filter(c => c.big).length < 15, cells.filter(c => c.big).length + ' Tage');
  ok('Tage unterscheiden sich (nicht alle gleich)', new Set(cells.filter(c => c.d >= T).map(c => c.lbl.replace(/^[^:]+: /, ''))).size > 3);
  ok('Keine alten Punkte mehr', !(await p.$('.cal-day .dots')));
  const dayTxt = await p.$eval('#main', el => el.innerText);
  ok('Tagesdetail: Routine als eine Zeile', /Tägliche Routine/.test(dayTxt) && !(await p.$$eval('.day-row .row-title', els => els.some(e => e.textContent === 'Bett machen'))));
  const up = await p.$$eval('.up-day', els => els.map(e => e.innerText.replace(/\n/g, ' ')));
  ok('Demnächst listet Tage', up.length > 0, up.slice(0, 3).join(' || '));
  ok('Demnächst zeigt überbuchten Tag mit Keller', up.some(u => /voll/.test(u) && /Keller entrümpeln/.test(u)));
  ok('Leicht volle Tage (40 von 30) nicht markiert', !up.some(u => /voll · 4[0-2] von 30/.test(u)));
  ok('Demnächst ohne tägliche Handgriffe', !up.some(u => /Bett machen|Arbeitsfläche/.test(u)));
  await p.screenshot({ path: `${OUT}/c_kalender.png`, fullPage: true });
  await p.screenshot({ path: `${OUT}/c_kalender_fold.png` });
  await p.$eval(`.cal-day[data-date="${D3}"]`, el => el.click()); await sleep(300);
  ok('Tag antippen zeigt Details', /Keller entrümpeln/.test(await p.$eval('.section', el => el.innerText)));
  await p.evaluate(() => { state.settings.theme = 'dark'; applyTheme(); render(); }); await sleep(300);
  await p.screenshot({ path: `${OUT}/c_kalender_dark.png` });
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
