/* Geburtstag: eintragen, Gruß, freier Tag, Zusammentreffen mit Feiertag */
require('./_start')(async ({ ok, open, goTo, click, sleep, OUT }) => {
  const txt = p => p.$eval('#sheet', x => x.textContent); const shown = p => p.evaluate(() => sheetOpen());
  const save = async (p, v) => { await p.evaluate(v => { const i = document.querySelector('#s-bday'); i.value = v; i.form.requestSubmit(); }, v); await sleep(400); };
  let p = await open('2027-03-09', () => { state.settings.name = 'Kim <b>'; });
  await p.evaluate(() => { location.hash = '#/einstellungen'; }); await sleep(300);
  ok('Ohne Datum: keine Geburtstags-Auswahl', !(await p.$('[data-k="bday"]')));
  await save(p, '2030-01-01'); ok('Zukunft wird abgelehnt', await p.evaluate(() => !state.settings.birthday) && /Vergangenheit/.test(await p.$eval('[data-err="birthday"]', x => x.textContent)));
  await save(p, '1996-03-11'); ok('Gespeichert, Auswahl erscheint', await p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')).settings.birthday === '1996-03-11') && !!(await p.$('[data-k="bday"]')));
  await p.evaluate(() => scrollTo(0, 0)); await sleep(300); await p.screenshot({ path: OUT + '/geburtstag_einstellungen.png' });
  ok('Geburtstag ist frei: nichts Wiederkehrendes geplant', await p.evaluate(() => state.tasks.filter(t => !keepsOnHoliday(t)).every(t => !occurrences(t, '2027-03-11', '2027-03-11').length)));
  await p.evaluate(() => { location.hash = '#/heute'; });
  await goTo(p, '2027-03-11'); await sleep(500); const t = await txt(p);
  ok('Gruß mit Name, Alter und Vers', /Alles Gute, Kim <b>!/.test(t) && /Dein 31\. Geburtstag/.test(t) && /Schlachter 2000/.test(t));
  await p.screenshot({ path: OUT + '/geburtstag_gruss.png' });
  await click(p, '#sheet .btn[data-a="closeSheet"]'); await p.reload({ waitUntil: 'networkidle0' }); await sleep(300);
  ok('Nur einmal, danach unter Heute nachlesbar', !(await shown(p)) && /Alles Gute zum Geburtstag/.test(await p.$eval('#main', x => x.textContent)));
  await click(p, '#feastCard [data-b="1"]'); ok('Erneut lesen', /31\. Geburtstag/.test(await txt(p)));
  await goTo(p, '2027-03-12'); await sleep(300); ok('Am Tag danach nichts', !(await shown(p)) && !(await p.$('#feastCard')));
  const x = await p.evaluate(() => { const y = [0, 1, 2, 3].map(i => birthdayFeast(`${2027 + i}-03-11`).ref); state.settings.birthday = '2000-02-29'; return { n: new Set(y).size, leap: [isBirthday('2027-02-28'), isBirthday('2028-02-28'), isBirthday('2028-02-29')].join() }; });
  ok('Vier Jahre, vier Verse', x.n === 4); ok('29. Februar', x.leap === 'true,false,true', x.leap);
  p = await open('2026-12-23', () => { state.settings.birthday = '1990-12-24'; state.settings.verses = false; }); await goTo(p, '2026-12-24'); await sleep(400);
  ok('Verse aus: Gruß ohne Vers', /36\. Geburtstag/.test(await txt(p)) && !/Schlachter/.test(await txt(p)));
  await p.evaluate(() => { closeSheet(); state.settings.verses = true; save(); render(); }); await sleep(400);
  ok('Geburtstag an Heiligabend: beides unter Heute', (await p.$$('#feastCard .verse')).length === 2);
});
