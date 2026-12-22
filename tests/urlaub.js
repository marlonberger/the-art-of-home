/* Urlaub: eintragen, Abreise, unterwegs, Rückkehr, absagen, früher zurück */
require('./_start')(async ({ ok, open, goTo, click, sleep, OUT }) => {
  const prep = () => { state.settings.holidays = []; state.tasks.push({ id: 'einmal', title: 'Steuer', roomId: null, minutes: 20, minVersion: 'Belege', priority: 2, recur: { type: 'none', interval: 1 }, due: '2027-01-06', notes: '', products: [], applianceIds: [], active: true, done: false }); };
  const dues = p => p.evaluate(() => JSON.stringify(state.tasks.map(t => [t.id, t.due])));
  let p = await open('2027-01-01', prep); const before = await dues(p);
  await p.evaluate(() => { location.hash = '#/kalender'; }); await sleep(300); await click(p, '#awaySec [data-a="away"]');
  ok('Formular ragt nicht über den Rand', await p.evaluate(() => [...document.querySelectorAll('#sheet input')].every(e => e.getBoundingClientRect().right <= 369)));
  const fill = (from, to) => p.evaluate((a, b) => { const f = document.querySelector('form[data-f="away"]'); f.elements.from.value = a; f.elements.to.value = b; f.requestSubmit(); }, from, to);
  await fill('2027-01-10', '2027-01-03'); ok('Falsche Reihenfolge abgelehnt', await p.evaluate(() => !state.meta.away));
  await p.screenshot({ path: OUT + '/urlaub_formular.png' });
  await fill('2027-01-03', '2027-01-10'); await sleep(400);
  const inside = () => p.evaluate(() => state.tasks.filter(isOpen).flatMap(t => occurrences(t, '2027-01-03', '2027-01-10').map(d => t.title + ' ' + d)));
  ok('Kein Termin im Urlaub', !(await inside()).length, (await inside()).slice(0, 4).join(', '));
  ok('Rhythmus bleibt: Wöchentliches am gewohnten Wochentag', await p.evaluate(() => state.tasks.filter(t => t.recur.type === 'weekly' && t.recur.interval === 1).every(t => dow(t.due) === t.recur.weekday)));
  ok('Seltenes und Einmaliges bald nach der Rückkehr', await p.evaluate(() => taskById('einmal').due > '2027-01-10' && taskById('einmal').due <= '2027-01-23'));
  await click(p, '#toastBtn'); ok('Rückgängig stellt alles her', await dues(p) === before && await p.evaluate(() => !state.meta.away));
  await p.evaluate(() => setAway('2027-01-03', '2027-01-10'));
  await p.evaluate(() => { location.hash = '#/heute'; }); await sleep(300);
  ok('Zwei Tage vorher: Liste mit Einmaligem', /Vorher noch: Steuer/.test(await p.$eval('#awayHint', e => e.textContent)));
  await p.screenshot({ path: OUT + '/urlaub_abreise.png' });
  await click(p, '[data-ch="awayCheck"][data-i="0"]');
  const last = await p.evaluate(() => state.meta.away.check.length - 1); const sel = `[data-ch="awayCheck"][data-i="${last}"]`;
  await click(p, sel); ok('Einmaliges abgehakt = erledigt', await p.evaluate(() => taskById('einmal').done));
  await click(p, sel); ok('Haken weg = wieder offen', await p.evaluate(() => !taskById('einmal').done && taskById('einmal').due > '2027-01-10'));
  // Am Vortag alles Tägliche erledigen, manches bleibt liegen
  await goTo(p, '2027-01-02');
  await p.evaluate(() => { state.tasks.filter(t => t.recur.type === 'daily').forEach(t => completeTask(t.id)); });
  ok('Haken bleibt, Tägliches geht erst nach dem Urlaub weiter', await p.evaluate(() => state.meta.away.check[0].done && state.tasks.filter(t => t.recur.type === 'daily').every(t => t.due === '2027-01-11')));
  await goTo(p, '2027-01-06');
  ok('Unterwegs: nichts offen, nichts überfällig', await p.evaluate(() => { const x = planDay(); return !x.focus.length && !x.extra.length && !overdueTasks().length && !restartDue(); }) && /Schönen Urlaub/.test(await p.$eval('#awayHint', e => e.textContent)));
  await p.screenshot({ path: OUT + '/urlaub_unterwegs.png' });
  await goTo(p, '2027-01-11');
  const back = await p.evaluate(() => ({ away: !!state.meta.away, od: overdueTasks().length, r: restartDue(), daily: state.tasks.filter(t => t.recur.type === 'daily').every(t => t.due === '2027-01-11') }));
  ok('Zurück: nichts aufgestaut, Tägliches wieder da', !back.away && !back.od && !back.r && back.daily, JSON.stringify(back));
  // App während der ganzen Zeit nicht geöffnet
  p = await open('2027-01-01', prep); await p.evaluate(() => setAway('2027-01-03', '2027-01-10')); await goTo(p, '2027-01-11');
  ok('App unterwegs nie geöffnet: gleiches Ergebnis', await p.evaluate(() => !overdueTasks().length && !state.meta.away && !restartDue()));
  // Früher zurück
  p = await open('2027-01-02', prep); await p.evaluate(() => { state.tasks.filter(t => t.recur.type === 'daily').forEach(t => completeTask(t.id)); setAway('2027-01-03', '2027-01-20'); }); await goTo(p, '2027-01-07'); await click(p, '#awayHint [data-a="awayEnd"]');
  const e = await p.evaluate(() => ({ away: !!state.meta.away, od: overdueTasks().length, daily: state.tasks.filter(t => t.recur.type === 'daily').every(t => t.due === '2027-01-07'), week: state.tasks.filter(t => t.recur.type === 'weekly' && t.recur.interval === 1).every(t => t.due <= '2027-01-14') }));
  ok('Früher zurück: heute geht es normal weiter', !e.away && !e.od && e.daily && e.week, JSON.stringify(e));
  // Beliebige Zeiträume
  const bad = await p.evaluate(() => { const out = []; for (let s = 0; s < 40; s += 3) for (const n of [0, 1, 6, 20, 90]) { const a = addDays('2027-01-08', s), b = addDays(a, n); setAway(a, b); for (const t of state.tasks.filter(isOpen)) { const o = occurrences(t, a, b); if (o.length) out.push([a, b, t.title, o[0]].join(' ')); if (dow(t.due) === 0 && !sundayAllowed(t)) out.push('Sonntag ' + t.title); if (t.season && t.due > b && !inSeason(t, t.due)) out.push('Saison ' + t.title); } endAway(); } return out; });
  ok('Beliebige Zeiträume bleiben frei', !bad.length, bad.slice(0, 3).join(' | '));
});
