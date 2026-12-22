/* Feiertage: Berechnung, freie Tage, Verteilung danach, Ausnahmen, Einstellungen */
require('./_start')(async ({ ok, open, goTo, click, sleep, OUT }) => {
  const prep = () => {
    const mk = (id, recur, due, extra = {}) => state.tasks.push({ id, title: id, roomId: null, minutes: 10, minVersion: 'Klein', priority: 2, recur: { interval: 1, ...recur }, due, notes: '', products: [], applianceIds: [], active: true, done: false, ...extra });
    state.tasks = state.tasks.filter(t => t.recur.type === 'daily');
    mk('Bad', { type: 'weekly', weekday: 4 }, '2026-12-24'); mk('Küche', { type: 'weekly', weekday: 5 }, '2026-12-25'); mk('Flur', { type: 'weekly', weekday: 6 }, '2026-12-26');
    mk('Wocheneinkauf', { type: 'weekly', weekday: 6 }, '2026-12-26'); mk('Müll rausbringen', { type: 'weekly', weekday: 4 }, '2026-12-24'); mk('Geschenke', { type: 'none' }, '2026-12-24');
    state.meta.created = '2026-12-01'; state.log.push({ id: 'l', taskId: 'x', title: 'Alt', roomId: null, date: '2026-12-22', minutes: 5, type: 'done' });
  };
  const due = p => p.evaluate(() => Object.fromEntries(state.tasks.map(t => [t.recur.type === 'daily' ? 'täglich' : t.title, t.due])));
  let p = await open('2026-12-22', prep);
  const e = await p.evaluate(() => [2024, 2025, 2026, 2027, 2038].map(y => Object.entries(holidaysOf(y)).find(([, h]) => h.name === 'Ostersonntag')[0]).join());
  ok('Ostern richtig berechnet', e === '2024-03-31,2025-04-20,2026-04-05,2027-03-28,2038-04-25', e);
  let d = await due(p);
  ok('Wöchentliches rückt hinter Weihnachten', ['Bad', 'Küche', 'Flur'].every(k => d[k] > '2026-12-27' && d[k] < '2026-12-31'), JSON.stringify(d));
  ok('Und verteilt sich auf mehrere Tage', new Set([d.Bad, d['Küche'], d.Flur]).size === 3);
  ok('Einkauf vor den Feiertagen', d.Wocheneinkauf === '2026-12-23', d.Wocheneinkauf);
  ok('Müll und Einmaliges bleiben', d['Müll rausbringen'] === '2026-12-24' && d.Geschenke === '2026-12-24');
  const shop = await p.evaluate(() => stepFrom(state.tasks.find(t => t.title === 'Wocheneinkauf'), '2026-12-23'));
  ok('Nach dem Einkauf am 23.: erst im neuen Jahr am Samstag', shop === '2027-01-02', shop);
  await p.evaluate(() => state.tasks.filter(t => t.recur.type === 'daily').forEach(t => completeTask(t.id, 'full', '2026-12-23')));
  ok('Tägliches macht über Weihnachten Pause', (await due(p))['täglich'] === '2026-12-28', (await due(p))['täglich']);
  await p.evaluate(() => { location.hash = '#/kalender'; }); await sleep(300); await click(p, '[data-a="calSelect"][data-date="2026-12-25"]');
  ok('Kalender nennt den Feiertag', /1\. Weihnachtstag: ein freier Tag/.test(await p.$eval('#calDay', x => x.textContent)));
  await p.evaluate(() => scrollTo(0, 0)); await p.screenshot({ path: OUT + '/feiertage_kalender.png' });
  const mv = await p.evaluate(() => { const t = state.tasks.find(x => x.title === 'Bad'); moveTask(t.id, '2026-12-25', 'rescheduled'); rollDaily(); const a = t.due; moveTask(t.id, '2026-12-24'); return [a, t.due].join(); });
  ok('Bewusst gewähltes Datum gilt, „verschieben“ überspringt Feiertage', mv === '2026-12-25,2026-12-28', mv);

  p = await open('2026-12-22', prep); await goTo(p, '2026-12-24');
  const txt = await p.$eval('#main', x => x.textContent);
  ok('Heiligabend: Gruß, frei, nur das Nötigste', /Heiligabend/.test(txt) && /Frohe Weihnachten/.test(txt) && !(await p.$('#quickRow')) && !(await p.$('#restartHint')));
  const f = await p.evaluate(() => { const x = planDay(); return [...x.focus, ...x.extra].map(y => y.t.title).sort().join(); });
  ok('Im Fokus nur Müll und Selbsteingetragenes', f === 'Geschenke,Müll rausbringen', f);
  await p.screenshot({ path: OUT + '/feiertage_heute.png' });
  ok('Assistent weiß Bescheid', /heute ist frei/.test(await p.evaluate(() => answer('today'))));
  await goTo(p, '2026-12-28');
  const back = await p.evaluate(() => ({ r: restartDue(), od: overdueTasks().filter(t => t.recur.type !== 'none').map(t => t.title).join() }));
  ok('Danach: kein Berg, kein „Seit Tagen nichts gemacht“', !back.r && back.od === 'Müll rausbringen,Wocheneinkauf' || !back.r && back.od === 'Wocheneinkauf,Müll rausbringen', JSON.stringify(back));

  p = await open('2026-12-22', prep); await p.evaluate(() => { location.hash = '#/einstellungen'; }); await sleep(300);
  await p.$eval('#holidaySec', x => x.scrollIntoView()); await p.screenshot({ path: OUT + '/feiertage_einstellungen.png' });
  await click(p, '[data-a="holidayToggle"][data-k="xmas"]'); d = await due(p);
  ok('Weihnachten abgewählt: alte Termine zurück', d.Bad === '2026-12-24' && d['Küche'] === '2026-12-25' && d.Wocheneinkauf === '2026-12-26');
  await click(p, '[data-a="holidayToggle"][data-k="other"]');
  ok('Weitere Feiertage wählbar', await p.evaluate(() => holiday('2027-05-01')?.name === 'Tag der Arbeit' && !holiday('2026-12-25')));

  const bad = await p.evaluate(() => {
    state.settings.holidays = ['xmas', 'nye', 'easter', 'other']; const out = [];
    for (const recur of [{ type: 'daily' }, { type: 'weekly', weekday: 5 }, { type: 'weekly', weekday: 4, interval: 2 }, { type: 'weekly', weekday: 1, days: [1, 5] }, { type: 'monthly', weekday: 6, nth: 4 }, { type: 'monthly' }, { type: 'yearly' }]) for (const title of ['x', 'Wocheneinkauf']) for (const season of [null, { from: 3, to: 10 }]) {
      const t = { id: 'n', title, active: true, minutes: 5, recur: { interval: 1, ...recur }, season }; let d = '2026-12-20';
      for (let i = 0; i < 400 && d < '2030-01-01'; i++) { const n = stepFrom(t, d); if (!(n > d) || holiday(n) || dow(n) === 0 || !inSeason(t, n)) { out.push(JSON.stringify([title, recur, season, d, n])); break; } d = n; }
    }
    return out;
  });
  ok('Drei Jahre: nie auf Feiertag oder Sonntag, immer vorwärts', !bad.length, bad.slice(0, 3).join(' | '));
});
