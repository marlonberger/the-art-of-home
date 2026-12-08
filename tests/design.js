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
    const a = { ...onbDefaults(), name: 'Alex', household: '2', floors: '2', rooms: { kueche: 1, bad: 2, schlaf: 1, wohn: 1, buero: 1, flur: 1, treppe: 1, balkon: 1 }, weekday: '30', saturday: '90', equipment: ['washer', 'dryer', 'dishwasher', 'robot', 'handheld', 'coffee'], robots: 2, robotStation: 'yes', robotMop: 'station', hotspots: ['paper', 'clothes'], laundry: 'fixed', laundryDay: '6', shopDay: '5', trashDay: '3' };
    const s = buildPlan(a).state; const T = today();
    s.tasks.filter(t => t.recur.type !== 'daily').slice(0, 4).forEach(t => t.due = addDays(T, -4));
    s.inventory.forEach(i => { if (i.kind === 'consumable') { i.qty = 0; } });
    localStorage.setItem('artofhome.v1', JSON.stringify(s));
  });
  await p.reload({ waitUntil: 'networkidle0' });
  const S = () => p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')));
  const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await sleep(300); };
  // Routine
  const r = await p.evaluate(() => ({ routine: document.querySelectorAll('#routineList .r-item').length, dailyInFocus: [...document.querySelectorAll('#focusList .task')].filter(li => state.tasks.find(t => t.id === li.dataset.id)?.recur.type === 'daily').length, focus: document.querySelectorAll('#focusList .task').length }));
  ok('Routine-Karte mit täglichen Handgriffen', r.routine >= 3, JSON.stringify(r));
  ok('Fokus ohne tägliche Handgriffe', r.dailyInFocus === 0 && r.focus > 0);
  const places = await p.$$eval('#routineList .r-item', els => els.map(e => e.querySelector('.r-title').firstChild.textContent + ' → ' + (e.querySelector('.r-room') || {}).textContent));
  ok('Routine zeigt den Raum', places.every(x => !/→ (undefined)?$/.test(x)) && places.some(x => /Arbeitsfläche abwischen → Küche/.test(x)), places.join(' | '));
  await p.screenshot({ path: `${OUT}/d_heute_fold.png` });
  const rid = await p.$eval('#routineList .r-item', el => el.dataset.id);
  await p.$eval(`#routineList .r-item[data-id="${rid}"] .r-check`, el => el.click()); await sleep(700);
  let st = await S();
  ok('Routine abhaken schreibt Verlauf', st.log.some(l => l.taskId === rid));
  ok('Abgehakt bleibt sichtbar (durchgestrichen)', await p.$$eval('#routineList .r-item.is-done', els => els.length) === 1);
  ok('Zähler „1 von …“', /^1 von \d+/.test(await p.$eval('.routine-sec .count', el => el.textContent)));
  ok('Erledigt-Liste zeigt Routine nicht doppelt', !(await p.$('.task.done')));
  await p.$eval('#routineList .r-item.is-done .r-check', el => el.click()); await sleep(300);
  st = await S();
  ok('Antippen macht Routine rückgängig', !st.log.some(l => l.taskId === rid));
  // Erinnerungen
  const remCount = await p.$$eval('.reminders li', els => els.length);
  const allBtn = await p.$('[data-a="remAll"]');
  ok('Höchstens 3 Erinnerungen', remCount <= 3, remCount + ' sichtbar, Knopf: ' + !!allBtn);
  if (allBtn) { await allBtn.click(); await sleep(200); ok('Alle anzeigen klappt auf', (await p.$$eval('.reminders li', els => els.length)) > 3); await p.$eval('[data-a="remAll"]', el => el.click()); await sleep(200); }
  ok('Räume: nur die mit Aufmerksamkeit', await p.$$eval('.room-chip', els => els.length) >= 1 && !(await p.$('.rooms-status')));
  await p.screenshot({ path: `${OUT}/d_heute.png`, fullPage: true });
  // Haushalt-Reiter
  await go('#/haushalt/waesche');
  const tabs = await p.$$eval('.subnav a', els => els.map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent, ok: r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1 }; }));
  ok('Alle 5 Reiter vollständig sichtbar (390 px)', tabs.length === 5 && tabs.every(t => t.ok), JSON.stringify(tabs));
  await p.setViewport({ width: 360, height: 760, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await sleep(200);
  const tabs360 = await p.$$eval('.subnav a', els => els.every(e => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && e.scrollWidth <= e.clientWidth + 1; }));
  ok('Reiter auch bei 360 px vollständig', tabs360);
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  ok('Pflegeguide eingeklappt', await p.$$eval('details.fabric-row', els => els.length > 5 && els.every(e => !e.open)));
  await p.$eval('details.fabric-row summary', el => el.click()); await sleep(150);
  ok('Pflegeguide-Eintrag klappt auf', await p.$eval('details.fabric-row', el => el.open));
  await p.screenshot({ path: `${OUT}/d_waesche.png`, fullPage: true });
  // Aufgaben-Gruppen
  await go('#/aufgaben');
  const grp = await p.$$eval('details.task-group', els => els.map(e => e.dataset.g + ':' + e.open));
  ok('Täglich/Wöchentlich offen, Rest zu', grp.includes('daily:true') && grp.includes('weekly:true') && grp.includes('monthly:false'), grp.join(' '));
  await p.$eval('details.task-group[data-g="monthly"] summary', el => el.click()); await sleep(150);
  await go('#/heute'); await go('#/aufgaben');
  ok('Aufgeklappte Gruppe bleibt offen', await p.$eval('details.task-group[data-g="monthly"]', el => el.open));
  await p.type('[data-in="taskSearch"]', 'Filter'); await sleep(300);
  ok('Suche klappt alle Gruppen auf', await p.$$eval('details.task-group', els => els.every(e => e.open)));
  await p.screenshot({ path: `${OUT}/d_aufgaben.png`, fullPage: false });
  // Kalender
  await go('#/kalender');
  ok('Kalender-Zeilen ohne „+1 Tag“', !(await p.$('.day-row [data-a="postpone"]')) && await p.$$eval('.day-row [data-a="taskMenu"]', els => els.length) > 0);
  await p.screenshot({ path: `${OUT}/d_kalender.png`, fullPage: true });
  // Geräte: zusammengefasste Wartung
  await go('#/haushalt/geraete');
  st = await S();
  ok('Wartung für gleiche Roboter zusammengefasst', st.tasks.some(t => t.title === 'Saugroboter 1 + 2: Bürsten und Räder von Haaren befreien') && !st.tasks.some(t => t.title === 'Saugroboter 1: Bürsten und Räder von Haaren befreien'));
  // Dunkel
  await p.evaluate(() => { state.settings.theme = 'dark'; applyTheme(); location.hash = '#/heute'; }); await sleep(400);
  await p.screenshot({ path: `${OUT}/d_heute_dark.png` });
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
