/* Winterpause: Vorschlag, Terminlogik, Formular, Einstellungen, Januar-Erinnerung */
const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const results = []; const errors = [];
const ok = (n, c, i = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  // Fester Tag. alt = Bestand aus der Zeit vor der Winterpause (Aufgaben ohne Saison-Angabe)
  const open = async (day, alt = true) => {
    const ctx = await b.createBrowserContext(); const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message));
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.evaluateOnNewDocument(d => { const R = Date; const off = new R(`${d}T10:00:00`).getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }, day);
    await p.goto(ENV.URL, { waitUntil: 'networkidle0' });
    await p.evaluate(alt => {
      const s = buildPlan({ ...onbDefaults(), rooms: { kueche: 1, bad: 1, schlaf: 1, wohn: 1, balkon: 1, garten: 1 }, weekday: '30', saturday: '60', winFreq: 'monthly' }).state;
      if (alt) s.tasks.forEach(t => { if (t.season) { delete t.season; t.due = firstDue(t.recur, today(), true); } });
      localStorage.setItem('artofhome.v1', JSON.stringify(s));
    }, alt);
    await p.reload({ waitUntil: 'networkidle0' }); return p;
  };
  const click = async (p, s) => { await p.$eval(s, e => e.click()); await sleep(400); };
  const outside = p => p.evaluate(() => state.tasks.filter(t => ['Fenster putzen', 'Balkon fegen und wischen', 'Garten pflegen'].includes(t.title)).map(t => ({ id: t.id, title: t.title, due: t.due, season: t.season })));

  let p = await open('2026-12-22');
  const hint = await p.$eval('#seasonHint', e => e.textContent);
  ok('Winter: Vorschlag für Fenster, Balkon und Garten', /Fenster putzen/.test(hint) && /Balkon/.test(hint) && /Garten/.test(hint));
  await p.screenshot({ path: ENV.OUT + '/winter_hinweis.png' });
  const v0 = await outside(p);
  await click(p, '[data-a="seasonAccept"]');
  let o = await outside(p);
  ok('Alle drei ruhen bis März, an verschiedenen Tagen', o.length === 3 && o.every(t => t.due.startsWith('2027-03')) && new Set(o.map(t => t.due)).size === 3, o.map(t => t.due).join(', '));
  ok('Vorschlag ist weg', !(await p.$('#seasonHint')));
  await click(p, '#toastBtn');
  ok('Rückgängig stellt alles wieder her', JSON.stringify(await outside(p)) === JSON.stringify(v0) && !!(await p.$('#seasonHint')));
  await click(p, '[data-a="seasonDecline"]');
  o = await outside(p);
  ok('Nein danke: Termine bleiben, kein erneuter Vorschlag', !(await p.$('#seasonHint')) && o.every((t, i) => t.season === null && t.due === v0[i].due));
  // Einstellungen
  await p.evaluate(() => { location.hash = '#/einstellungen'; }); await sleep(300);
  const win = o.find(t => t.title === 'Fenster putzen').id;
  await click(p, `[data-a="seasonToggle"][data-id="${win}"]`);
  ok('Einstellungen: Winterpause an', await p.evaluate(id => taskById(id).season.from === 3 && taskById(id).due.startsWith('2027-03'), win));
  await p.$eval('#winterSec', e => e.scrollIntoView()); await p.screenshot({ path: ENV.OUT + '/winter_einstellungen.png' });
  await click(p, `[data-a="seasonToggle"][data-id="${win}"]`);
  ok('Einstellungen: aus, wieder im normalen Rhythmus', await p.evaluate(id => taskById(id).season === null && taskById(id).due < '2027-02', win));
  // Formular
  await p.evaluate(id => taskForm(taskById(id)), win); await sleep(400);
  ok('Formular: Monate zuerst verborgen', await p.$eval('.season-custom', e => e.classList.contains('hidden')));
  await p.select('#tf-season', 'custom'); await p.select('#tf-seasonFrom', '4'); await p.select('#tf-seasonTo', '9');
  await p.$eval('#tf-season', e => e.scrollIntoView({ block: 'center' })); await p.screenshot({ path: ENV.OUT + '/winter_formular.png' });
  await p.$eval('form[data-f="task"]', f => f.requestSubmit()); await sleep(400);
  ok('Formular: eigene Monate gespeichert und umgeplant', await p.evaluate(id => { const t = taskById(id); return t.season.from === 4 && t.season.to === 9 && t.due.startsWith('2027-04'); }, win), await p.evaluate(id => recurLabel(taskById(id)), win));
  const ex = await p.evaluate(id => { moveTask(id, '2027-01-12'); const a = taskById(id).due; completeTask(id, 'full', '2027-01-12'); return [a, taskById(id).due]; }, win);
  ok('Bewusster Wintertermin gilt, danach wieder Saison', ex[0] === '2027-01-12' && ex[1].startsWith('2027-04'), ex.join(' → '));

  // Terminlogik über viele Termine und Rhythmen
  const bad = await p.evaluate(() => {
    const out = [];
    for (const season of [{ from: 3, to: 10 }, { from: 11, to: 2 }, { from: 5, to: 5 }]) for (const recur of [{ type: 'daily' }, { type: 'weekly', weekday: 2 }, { type: 'weekly', days: [1, 4], weekday: 1 }, { type: 'weekly', weekday: 6, interval: 2 }, { type: 'monthly', weekday: 6, nth: 4 }, { type: 'monthly' }, { type: 'quarterly', weekday: 6, nth: 2 }, { type: 'halfyear', weekday: 3, nth: 1 }, { type: 'yearly', weekday: 6, nth: 5 }]) {
      const t = { id: 'x', active: true, done: false, minutes: 5, recur: { interval: 1, ...recur }, season }; let d = seasonShift(t, '2027-01-04');
      for (let i = 0; i < 60; i++) { const n = stepFrom(t, d); if (!(n > d) || !inSeason(t, n) || dow(n) === 0) { out.push(JSON.stringify([season, recur, d, n])); break; } d = n; }
    }
    return out;
  });
  ok('Folgetermine liegen immer in der Saison und nie sonntags', !bad.length, bad.slice(0, 3).join(' | '));

  // Herbst: Saison endet, offene Aufgabe ruht
  p = await open('2026-11-02', false);
  await p.evaluate(() => { state.tasks.find(t => t.title === 'Fenster putzen').due = '2026-10-24'; save(); }); await p.reload({ waitUntil: 'networkidle0' });
  o = await outside(p);
  ok('Offenes vom Oktober wird im November nicht überfällig', o.find(t => t.title === 'Fenster putzen').due.startsWith('2027-03'));
  ok('Neuer Plan: Winterpause schon gesetzt, kein Vorschlag', o.every(t => t.season && t.due >= '2027-03') && !(await p.$('#seasonHint')));
  p = await open('2026-07-07');
  ok('Sommer: kein Vorschlag', !(await p.$('#seasonHint')));
  // Letzte Oktobertage: Neustart verteilt nicht in den Winter
  p = await open('2026-10-30', false);
  const rs = await p.evaluate(() => { state.tasks.filter(t => t.season).forEach(t => { t.due = '2026-10-10'; }); const r = restartPlan(); const all = [...r.now, ...r.skipped, ...r.spread, ...spreadOverdue(overdueTasks())].filter(x => x.t.season); return { n: all.length, bad: all.filter(x => !isDateStr(x.to) || !inSeason(x.t, x.to)).length }; });
  ok('Neustart und Verteilen halten die Saison ein', rs.n >= 3 && rs.bad === 0, JSON.stringify(rs));
  // Januar
  p = await open('2027-01-12', false);
  ok('Januar: ohne Wunsch keine Erinnerung', !(await p.$('#winterMini')));
  await p.evaluate(() => { location.hash = '#/einstellungen'; }); await sleep(300);
  await click(p, '[data-ch="winterMini"]'); await p.evaluate(() => { location.hash = '#/heute'; }); await sleep(300);
  ok('Januar: auf Wunsch kleine Version', /nur innen/.test(await p.$eval('#winterMini', e => e.textContent)));
  await p.screenshot({ path: ENV.OUT + '/winter_januar.png' });
  const due0 = JSON.stringify((await outside(p)).map(t => t.due)); await click(p, '[data-a="winterMiniDone"]');
  ok('Erledigt: im Verlauf, Märztermin bleibt, Hinweis weg', !(await p.$('#winterMini')) && JSON.stringify((await outside(p)).map(t => t.due)) === due0 && await p.evaluate(() => state.log[state.log.length - 1].type === 'min'));
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
