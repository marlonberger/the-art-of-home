/* Bibelverse und Texte an Feiertagen */
require('./_start')(async ({ ok, open, goTo, click, sleep, OUT }) => {
  const txt = p => p.$eval('#sheet', x => x.textContent);
  let p = await open('2026-12-22');
  ok('Normaler Tag: nichts', !(await p.$('#feastCard')) && !(await p.evaluate(() => sheetOpen())));
  const miss = await p.evaluate(() => Object.values(holidaysOf(2027)).filter(h => { const f = FEAST_TEXTS[h.name]; return !f || !f.verse || !f.ref || !f.text.length; }).map(h => h.name));
  ok('Jeder Feiertag hat Vers und Text', !miss.length, miss.join());
  await goTo(p, '2026-12-24'); await sleep(500);
  ok('Heiligabend: Karte erscheint von selbst', /Heiligabend/.test(await txt(p)) && /Lukas 2,10–11 · Schlachter 2000/.test(await txt(p)));
  await p.screenshot({ path: OUT + '/verse_weihnachten.png' });
  await click(p, '#sheet [data-a="closeSheet"].btn'); await p.screenshot({ path: OUT + '/verse_heute.png' });
  await p.reload({ waitUntil: 'networkidle0' }); await sleep(300);
  ok('Nur einmal am Tag, Vers bleibt unter Heute', !(await p.evaluate(() => sheetOpen())) && !!(await p.$('#feastCard .verse')));
  await click(p, '#feastCard [data-a="feast"]'); ok('Text erneut lesbar', /Stall/.test(await txt(p)));
  await goTo(p, '2027-01-01'); await sleep(500);
  ok('Neujahr: längerer Text', /Klagelieder 3,22–23/.test(await txt(p)) && (await p.$eval('.feast-text', x => x.textContent.length)) > 500);
  await p.screenshot({ path: OUT + '/verse_neujahr.png' });
  p = await open('2026-12-23'); await p.evaluate(() => { location.hash = '#/einstellungen'; }); await sleep(300);
  await click(p, '#holidaySec [data-a="feast"]'); ok('Vorschau in den Einstellungen', /Heiligabend/.test(await txt(p))); await p.evaluate(() => closeSheet()); await sleep(400);
  await click(p, '[data-ch="verses"]'); await goTo(p, '2026-12-24'); await sleep(400);
  ok('Abschaltbar', !(await p.evaluate(() => sheetOpen())) && !(await p.$('#feastCard')));
});
