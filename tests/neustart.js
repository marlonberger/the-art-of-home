/* Neustart nach einer Pause: Hinweis, Vorschau, Verteilung, Rückgängig */
const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const results = []; const errors = [];
const ok = (n, c, i = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  // Startet die App an einem festen Tag, zuletzt aktiv vor „gap“ Tagen
  const open = async (day, gap) => {
    const ctx = await b.createBrowserContext(); const p = await ctx.newPage();
    p.on('pageerror', e => errors.push(e.message));
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await p.evaluateOnNewDocument(d => { const R = Date; const off = new R(`${d}T10:00:00`).getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } }; }, day);
    await p.goto(ENV.URL, { waitUntil: 'networkidle0' });
    await p.evaluate(gap => {
      const T = today(); const s = buildPlan({ ...onbDefaults(), rooms: { kueche: 1, bad: 1, schlaf: 1, wohn: 1 }, weekday: '30', saturday: '60' }).state;
      state = s;
      s.meta.created = addDays(T, -60);
      s.tasks.forEach(t => { if (t.recur.type === 'weekly') { let d = addDays(T, -gap - 7); d = stepFrom(t, d); t.due = d; } });
      s.tasks.filter(t => t.recur.type === 'monthly').slice(0, 2).forEach(t => { t.due = addDays(T, -gap); });
      s.tasks.push({ id: 'einmal', title: 'Paket wegbringen', minutes: 10, recur: { type: 'none' }, due: addDays(T, -gap) });
      s.log.push({ id: 'l1', taskId: 'x', title: 'Alt', roomId: null, date: addDays(T, -gap), ts: 1, minutes: 5, type: 'done' });
      localStorage.setItem('artofhome.v1', JSON.stringify(s));
    }, gap);
    await p.reload({ waitUntil: 'networkidle0' });
    return p;
  };
  const click = async (p, s) => { await p.$eval(s, e => e.click()); await sleep(400); };

  let p = await open('2026-12-22', 3);
  ok('3 Tage Pause: kein Hinweis', !(await p.$('#restartHint')));
  p = await open('2026-12-22', 9);
  ok('9 Tage Pause: Hinweis', /Seit 9 Tagen/.test(await p.$eval('#restartHint', e => e.textContent)));
  await p.screenshot({ path: ENV.OUT + '/neustart_hinweis.png' });
  const wide = await p.evaluate(() => [...document.querySelectorAll('.today-grid *')].filter(e => e.getBoundingClientRect().right > 372).map(e => e.tagName + '.' + e.className + ':' + Math.round(e.getBoundingClientRect().right) + ' ' + e.textContent.slice(0, 40)));
  ok('Nichts ragt über den Rand', !wide.length, wide.slice(0, 40).join(' | '));
  await (await p.$('.week')).screenshot({ path: ENV.OUT + '/neustart_woche.png' });
  await click(p, '[data-a="snoozeRestart"]');
  ok('Später blendet ihn aus', !(await p.$('#restartHint')));
  await p.evaluate(() => { delete state.meta.restartSnooze; save(); render(); });
  const before = await p.evaluate(() => JSON.stringify(state.tasks.map(t => [t.id, t.due])));
  const logN = await p.evaluate(() => state.log.length);
  await click(p, '#restartHint [data-a="restart"]');
  ok('Vorschau ändert noch nichts', await p.evaluate(() => JSON.stringify(state.tasks.map(t => [t.id, t.due]))) === before && /Paket wegbringen/.test(await p.$eval('#sheet', e => e.textContent)));
  await p.screenshot({ path: ENV.OUT + '/neustart_vorschau.png' });
  await click(p, '[data-a="restartApply"]');
  ok('Danach nichts überfällig, Hinweis weg', await p.evaluate(() => overdueTasks().length) === 0 && !(await p.$('#restartHint')));
  ok('Gespeichert, Verlauf unverändert', await p.evaluate(n => { const s = JSON.parse(localStorage.getItem('artofhome.v1')); return s.meta.lastRestart === today() && s.log.length === n && s.tasks.find(t => t.id === 'einmal').due >= today(); }, logN));
  await p.screenshot({ path: ENV.OUT + '/neustart_danach.png' });
  await click(p, '#toastBtn');
  ok('Rückgängig stellt alle Termine wieder her', await p.evaluate(() => JSON.stringify(state.tasks.map(t => [t.id, t.due]))) === before && !!(await p.$('#restartHint')));
  await p.evaluate(() => { location.hash = '#/einstellungen'; }); await sleep(300);
  ok('Knopf in den Einstellungen', !!(await p.$('.view [data-a="restart"]')));
  ok('Assistent versteht „Neustart“', await p.evaluate(() => detectIntent('Neustart bitte')) === 'neglected' && /data-a="restart"/.test(await p.evaluate(() => answer('neglected'))));
  const sp = await p.evaluate(() => { const T = today(); const m = spreadOverdue(overdueTasks()); return { n: m.length, heute: m.filter(x => x.to === T).length }; });
  ok('„So verteilen“ legt lang Überfälliges nicht alles auf heute', sp.n >= 3 && sp.heute < sp.n / 2, JSON.stringify(sp));

  // Regeln an jedem Wochentag und nach langer Pause
  for (const [day, gap] of [['2026-12-21', 9], ['2026-12-22', 30], ['2026-12-23', 9], ['2026-12-24', 5], ['2026-12-25', 9], ['2026-12-26', 14], ['2026-12-27', 9]]) {
    p = await open(day, gap);
    const r = await p.evaluate(() => {
      const T = today(); const r = restartPlan(); const all = [...r.now, ...r.skipped, ...r.spread]; const bad = [];
      const due = state.tasks.filter(t => isOpen(t) && t.due <= T && t.recur.type !== 'daily');
      if (all.length !== due.length || new Set(all.map(x => x.t.id)).size !== due.length) bad.push('unvollständig');
      if (r.now.length > 3 || r.now.reduce((a, x) => a + x.t.minutes, 0) > 25) bad.push('heute zu viel');
      if (all.some(x => !isDateStr(x.to) || x.to < T || x.to > addDays(T, 14))) bad.push('Datum');
      if (all.some(x => dow(x.to) === 0 && !sundayAllowed(x.t))) bad.push('Sonntag');
      if (r.skipped.some(x => x.t.recur.type !== 'weekly')) bad.push('Seltenes entfallen');
      if (r.skipped.some(x => diffDays(T, x.to) > 6)) bad.push('Wöchentliches wartet zu lange');
      for (const x of all) x.t.due = x.to;
      const p = planDay(); if (p.extra.some(x => r.now.some(n => n.t.id === x.t.id))) bad.push('heute passt nicht in den Fokus');
      return { bad, n: [r.now.length, r.skipped.length, r.spread.length] };
    });
    ok(`Regeln am ${day}, ${gap} Tage Pause`, !r.bad.length, `${r.n.join('/')} ${r.bad.join(', ')}`);
  }
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
