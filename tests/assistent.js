const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const results = []; const errors = [];
const ok = (n, c, i = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errors.push(m.text()); });
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(ENV.URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => {
    localStorage.clear();
    const s = buildPlan({ ...onbDefaults(), rooms: { kueche: 1, bad: 1, schlaf: 1, wohn: 1, balkon: 1 }, weekday: '30', saturday: '60' }).state;
    s.tasks.filter(t => t.recur.type === 'weekly').slice(0, 4).forEach((t, i) => { t.due = addDays(today(), -3 - i); });
    localStorage.setItem('artofhome.v1', JSON.stringify(s));
  });
  await p.reload({ waitUntil: 'networkidle0' });
  // Erkennung: Frage oder neue Aufgabe?
  const intents = await p.evaluate(() => ['Was ist heute dran?', 'Fenster putzen jeden ersten Samstag im Monat', 'Erinnere mich in zwei Wochen an die Steuer', 'Was habe ich vernachlässigt?', 'Ich bin müde', 'Pflanzen gießen montags und donnerstags, 5 Minuten', 'Wann ist Fenster putzen wieder dran?', 'Neue Aufgabe: Keller aufräumen'].map(q => detectIntent(q)));
  ok('Fragen und Aufgaben werden unterschieden', JSON.stringify(intents) === JSON.stringify(['today', 'create', 'create', 'neglected', 'lighten', 'create', 'today', 'create']), intents.join(', '));
  // Parser
  const cases = await p.evaluate(() => {
    const f = q => { const d = parseTaskText(q); if (!d) return null; return { title: d.title, label: recurLabel({ recur: d.recur, sundayOk: d.sundayOk }), dow: dow(d.due), due: d.due, min: d.minutes, room: roomName(d.roomId), nth: d.recur.nth, days: d.recur.days }; };
    const T = today();
    return {
      a: f('Fenster putzen jeden ersten Samstag im Monat'), b: f('Pflanzen gießen montags und donnerstags, 5 Minuten'), c: f('Erinnere mich in zwei Wochen an die Steuer'),
      d: f('Bad putzen alle zwei Wochen am Freitag'), e: f('Neue Aufgabe: Keller aufräumen morgen, eine halbe Stunde'), g: f('Balkonpflanzen düngen vierteljährlich'),
      h: f('Staub wischen im Wohnzimmer jeden Mittwoch 15 Minuten'), i: f('Müll rausbringen am Montag'), j: f('Erinnere mich daran, dass ich die Heizung entlüfte, jährlich im Oktober'), k: f('Handtücher wechseln wöchentlich'),
      l: f('Kühlschrank abtauen alle drei Monate'), m: f('Spülmaschine ausräumen täglich'), T, tomorrow: addDays(T, 1), in14: addDays(T, 14)
    };
  });
  const c = cases;
  ok('„jeden ersten Samstag im Monat“', c.a.title === 'Fenster putzen' && /Monatlich, 1\. Sa/.test(c.a.label) && c.a.dow === 6, JSON.stringify(c.a));
  ok('„montags und donnerstags, 5 Minuten“', c.b.title === 'Pflanzen gießen' && c.b.label === 'Wöchentlich, Mo, Do' && c.b.min === 5, JSON.stringify(c.b));
  ok('„in zwei Wochen an die Steuer“', c.c.title === 'Steuer' && c.c.label === 'Einmalig' && c.c.due === c.in14, JSON.stringify(c.c));
  ok('„Bad putzen alle zwei Wochen am Freitag“ mit Raum', c.d.title === 'Bad putzen' && c.d.label === 'Alle 2 Wochen, Fr' && c.d.room === 'Badezimmer', JSON.stringify(c.d));
  ok('„morgen, eine halbe Stunde“', c.e.title === 'Keller aufräumen' && c.e.due === c.tomorrow && c.e.min === 30, JSON.stringify(c.e));
  ok('„vierteljährlich“', c.g.title === 'Balkonpflanzen düngen' && c.g.label === 'Vierteljährlich', JSON.stringify(c.g));
  ok('„im Wohnzimmer jeden Mittwoch 15 Minuten“', c.h.title === 'Staub wischen' && c.h.room === 'Wohnzimmer' && c.h.label === 'Wöchentlich, Mi' && c.h.min === 15, JSON.stringify(c.h));
  ok('„am Montag“ = einmaliger Termin', c.i.title === 'Müll rausbringen' && c.i.label === 'Einmalig' && c.i.dow === 1, JSON.stringify(c.i));
  ok('„dass ich die Heizung entlüfte, jährlich“', /^Heizung entlüfte/.test(c.j.title) && c.j.label === 'Jährlich', JSON.stringify(c.j));
  ok('„wöchentlich“', c.k.title === 'Handtücher wechseln' && /^Wöchentlich/.test(c.k.label), JSON.stringify(c.k));
  ok('„alle drei Monate“ = vierteljährlich', c.l.label === 'Vierteljährlich', JSON.stringify(c.l));
  ok('„täglich“', c.m.title === 'Spülmaschine ausräumen' && /^Täglich/.test(c.m.label), JSON.stringify(c.m));
  // Ablauf im Chat
  await p.evaluate(() => { location.hash = '#/assistent'; }); await sleep(300);
  await p.type('#chat-q', 'Fenster putzen jeden ersten Samstag im Monat');
  await p.$eval('form[data-f="chat"]', f => f.requestSubmit()); await sleep(300);
  ok('Vorschau mit „Anlegen“', /Soll ich das so anlegen/.test(await p.$eval('#chat', e => e.textContent)) && !!(await p.$('[data-a="nlCreate"]')));
  await p.screenshot({ path: ENV.OUT + '/assistent_vorschau.png' });
  const n0 = await p.evaluate(() => state.tasks.length); const ids0 = await p.evaluate(() => state.tasks.map(t => t.id));
  await p.$eval('[data-a="nlCreate"]', e => e.click()); await sleep(250);
  let st = await p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')));
  const made = st.tasks.find(t => !ids0.includes(t.id) && t.title === 'Fenster putzen' && t.recur.nth === 1 && t.recur.weekday === 6);
  ok('Aufgabe angelegt und gespeichert', st.tasks.length === n0 + 1 && !!made && made.minVersion.length > 0);
  ok('Antwort bestätigt mit „Bearbeiten“', /Angelegt: Fenster putzen/.test(await p.$eval('#chat', e => e.textContent)) && !!(await p.$(`#chat [data-a="editTask"][data-id="${made.id}"]`)));
  await p.$eval('#toastBtn', e => e.click()); await sleep(200);
  ok('Rückgängig entfernt sie wieder', await p.evaluate(() => state.tasks.length) === n0);
  // Anpassen öffnet Formular mit übernommenem Rhythmus
  await p.type('#chat-q', 'Pflanzen gießen montags und donnerstags');
  await p.$eval('form[data-f="chat"]', f => f.requestSubmit()); await sleep(300);
  await p.$eval('[data-a="nlEdit"]', e => e.click()); await sleep(300);
  ok('„Anpassen“ öffnet das Formular vorausgefüllt', await p.$eval('#tf-title', e => e.value) === 'Pflanzen gießen' && await p.$$eval('#tf-wds input:checked', els => els.map(e => e.value).join(',')) === '1,4');
  await p.evaluate(() => closeSheet()); await sleep(350);
  // Vernachlässigt: verteilen
  await p.$eval('[data-a="ask"][data-intent="neglected"]', e => e.click()); await sleep(300);
  ok('Vernachlässigt bietet „So verteilen“', !!(await p.$('#chat [data-a="applyLighten"]')));
  const before = await p.evaluate(() => state.tasks.filter(t => t.due < today() && t.recur.type !== 'daily' && isOpen(t)).length);
  await p.$$eval('#chat [data-a="applyLighten"]', els => els[els.length - 1].click()); await sleep(300);
  const after = await p.evaluate(() => state.tasks.filter(t => t.due < today() && t.recur.type !== 'daily' && isOpen(t)).length);
  ok('Überfällige werden verteilt', before >= 2 && after === 0, `${before} → ${after}`);
  // Heute: Knöpfe
  await p.$eval('[data-a="ask"][data-intent="today"]', e => e.click()); await sleep(300);
  ok('Heute-Antwort mit Link', !!(await p.$('#chat a[href="#/heute"]')));
  // Unbekanntes
  await p.type('#chat-q', 'Wie ist das Wetter'); await p.$eval('form[data-f="chat"]', f => f.requestSubmit()); await sleep(300);
  ok('Unbekanntes: Hinweis auf neue Aufgaben', /Neue Aufgaben kannst du mir auch einfach sagen/.test(await p.$eval('#chat', e => e.textContent)));
  ok('Chip „Neue Aufgabe sagen“', !!(await p.$('[data-a="chatNew"]')));
  await p.screenshot({ path: ENV.OUT + '/assistent.png', fullPage: true });
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
