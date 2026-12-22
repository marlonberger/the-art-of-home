/* Der Plan lernt mit: besseren Wochentag vorschlagen */
require('./_start')(async ({ ok, open, click, sleep, OUT }) => {
  // „Bad“ ist dienstags geplant; hist: Liste von [Woche zurück, Wochentag erledigt oder null = nur verschoben]
  const prep = hist => { state.meta.created = '2026-10-01'; const t = { id: 'bad', title: 'Bad putzen', roomId: null, minutes: 10, minVersion: 'Klein', priority: 2, recur: { type: 'weekly', interval: 1, weekday: 2 }, due: '2026-07-14', notes: '', products: [], applianceIds: [], active: true, done: false }; state.tasks.forEach(x => { if (x.due < today()) x.due = today(); }); state.tasks.push(t); state.log = [{ id: 'z', taskId: 'x', title: 'x', date: today(), minutes: 1, type: 'done' }]; hist.forEach(([w, d, moved], i) => { const due = addDays('2026-07-07', -7 * w); if (moved) state.log.push({ id: 'p' + i, taskId: 'bad', title: '', date: due, minutes: 0, type: 'postponed', prevDue: due, newDue: addDays(due, d - 2) }); else state.log.push({ id: 'd' + i, taskId: 'bad', title: '', date: addDays(due, d - 2), minutes: 10, type: 'done', prevDue: due }); }); };
  const sug = p => p.evaluate(() => learnSuggestions().filter(x => x.t.id === 'bad').map(x => [x.day, x.n, x.why].join())[0] || null);
  let p = await open('2026-07-08', prep, [[1, 4], [2, 4], [3, 5], [4, 2]]);
  ok('Dreimal später erledigt, meist Donnerstag', await sug(p) === '4,3,done', String(await sug(p)));
  ok('Hinweis unter Heute', /dienstags zuletzt 3-mal.*donnerstags/.test(await p.$eval('#learnHint', e => e.textContent)));
  await p.screenshot({ path: OUT + '/lernen_hinweis.png' });
  const b = await p.evaluate(() => JSON.stringify(taskById('bad')));
  await click(p, '#learnHint [data-a="learnApply"]');
  const t = await p.evaluate(() => taskById('bad'));
  ok('Auf Donnerstag gelegt, Termin passend', t.recur.weekday === 4 && t.due === '2026-07-16', t.due);
  ok('Kein erneuter Vorschlag', await sug(p) === null);
  await click(p, '#toastBtn'); ok('Rückgängig', await p.evaluate(() => JSON.stringify(taskById('bad'))) === b);
  await p.evaluate(() => { location.hash = '#/einblicke'; }); await sleep(300); ok('Auch in den Einblicken', !!(await p.$('#learnSec [data-a="learnSkip"]')));
  await click(p, '#learnSec [data-a="learnSkip"]'); ok('So lassen: Ruhe', await sug(p) === null && await p.evaluate(() => taskById('bad').recur.weekday === 2));
  p = await open('2026-07-08', prep, [[1, 4], [2, 4]]); ok('Zweimal reicht nicht', await sug(p) === null);
  p = await open('2026-07-08', prep, [[1, 4], [2, 4], [3, 4], [4, 2], [5, 2], [6, 2]]); ok('Klappt es genauso oft, bleibt es', await sug(p) === null);
  p = await open('2026-07-08', prep, [[1, 6, 1], [2, 6, 1], [3, 3, 1]]); ok('Nur verschoben: häufigster Zieltag', await sug(p) === '6,3,moved', String(await sug(p)));
  p = await open('2026-07-08', prep, [[1, 3, 1], [2, 4, 1], [3, 5, 1]]); ok('Kein Muster: Tag mit Luft, nie Sonntag', /^[13456],3,free$/.test(await sug(p) || ''), String(await sug(p)));
  p = await open('2026-07-08', prep, [[9, 4], [10, 4], [11, 4]]); ok('Altes zählt nicht', await sug(p) === null);
  await p.evaluate(() => { taskById('bad').title = 'Müll rausbringen'; for (let w = 1; w < 5; w++) state.log.push({ id: 'm' + w, taskId: 'bad', date: addDays('2026-07-07', -7 * w + 2), minutes: 5, type: 'done', prevDue: addDays('2026-07-07', -7 * w) }); }); ok('Fester Abholtag wird nie verlegt', await sug(p) === null);
});
