const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const OUT = ENV.OUT;
const URL = ENV.URL;
const results = []; const errors = [];
const ok = (name, cond, info = '') => { results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle0' });
  const S = () => page.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')));
  const go = async h => { await page.evaluate(h => { location.hash = h; }, h); await sleep(250); };
  const click = async sel => { await page.$eval(sel, el => el.click()); await sleep(200); };

  // 0. Einrichtung
  const onbVisible = await page.evaluate(() => document.body.classList.contains('onb') && !!document.querySelector('.onb-q'));
  ok('Erster Start zeigt Einrichtung', onbVisible);
  await page.screenshot({ path: `${OUT}/onb_0_welcome.png`, fullPage: true });
  await click('[data-a="onbNext"]');
  await page.type('[data-in="onbName"]', 'Alex');
  await click('[data-a="onbNext"]');
  await click('[data-a="onbSet"][data-k="floors"][data-v="2"]');
  await click('[data-a="onbNext"]');
  // Räume: Validierung
  for (const k of ['kueche', 'bad', 'schlaf', 'wohn', 'flur']) await click(`.counter button.opt-text[data-k="${k}"]`);
  await click('[data-a="onbNext"]');
  const roomErr = await page.$eval('[data-err="onbStep"]', el => el.textContent);
  ok('Einrichtung: mindestens ein Raum nötig', !!roomErr, roomErr);
  for (const k of ['kueche', 'bad', 'schlaf', 'wohn', 'flur', 'buero', 'treppe', 'wasch', 'balkon']) await click(`.counter button.opt-text[data-k="${k}"]`);
  await page.type('form[data-f="onbRoom"] input', 'Abstellkammer');
  await page.$eval('form[data-f="onbRoom"]', f => f.requestSubmit()); await sleep(200);
  await page.type('form[data-f="onbRoom"] input', 'Küche');
  await page.$eval('form[data-f="onbRoom"]', f => f.requestSubmit()); await sleep(200);
  const dupRoom = await page.$eval('[data-err="onbRoom"]', el => el.textContent);
  ok('Einrichtung: doppelter Raum abgelehnt', !!dupRoom, dupRoom);
  await page.screenshot({ path: `${OUT}/onb_3_rooms.png`, fullPage: true });
  await click('[data-a="onbNext"]');
  // Entwurf übersteht Neuladen
  await page.reload({ waitUntil: 'networkidle0' });
  const resumed = await page.evaluate(() => ui.onb && ONB_STEPS[ui.onb.step] === 'time' && ui.onb.ans.custom.includes('Abstellkammer'));
  ok('Einrichtung: Fortschritt übersteht Neuladen', resumed);
  await click('[data-a="onbSet"][data-k="saturday"][data-v="90"]');
  await page.screenshot({ path: `${OUT}/onb_4_time.png`, fullPage: true });
  await click('[data-a="onbNext"]');
  await click('[data-a="onbSet"][data-k="tidiness"][data-v="pile"]');
  await click('[data-a="onbNext"]');
  for (const k of ['dishwasher', 'dryer', 'robot', 'handheld', 'iron', 'kettle', 'vacuum']) await click(`[data-a="onbToggle"][data-k="equipment"][data-v="${k}"]`);
  await click('[data-a="onbRobots"][data-d="1"]');
  await click('[data-a="onbNext"]');
  ok('Einrichtung: Roboter-Schritt erscheint', await page.evaluate(() => /Deine Saugroboter/.test(document.querySelector('.onb-q').textContent)));
  await click('[data-a="onbNext"]');
  await click('[data-a="onbSet"][data-k="laundry"][data-v="fixed"]');
  await click('[data-a="onbSet"][data-k="laundryDay"][data-v="3"]');
  await click('[data-a="onbNext"]');
  ok('Einrichtung: Rhythmus-Schritt', await page.evaluate(() => /Wie oft soll das sein/.test(document.querySelector('.onb-q').textContent)));
  await click('[data-a="onbSet"][data-k="bedding"][data-v="1"]');
  await click('[data-a="onbSet"][data-k="winFreq"][data-v="quarterly"]');
  await click('[data-a="onbNext"]');
  await click('[data-a="onbNext"]');
  for (const k of ['paper', 'clothes', 'bags']) await click(`[data-a="onbToggle"][data-k="hotspots"][data-v="${k}"]`);
  await click('[data-a="onbNext"]');
  for (const k of ['Glasreiniger', 'Allzweckreiniger', 'Mikrofasertücher', 'Entkalker']) await click(`[data-a="onbToggle"][data-k="missing"][data-v="${k}"]`);
  await click('[data-a="onbNext"]');
  const summaryTxt = await page.$eval('#main', el => el.innerText);
  ok('Einrichtung: Vorschau', summaryTxt.includes('Dein Plan') && summaryTxt.includes('Jeden Tag'), summaryTxt.slice(0, 80).replace(/\n/g, ' '));
  await page.screenshot({ path: `${OUT}/onb_9_summary.png`, fullPage: true });
  await click('[data-a="onbNext"]'); await sleep(400);
  let st0 = await S();
  ok('Einrichtung: Plan erstellt', !!st0 && st0.rooms.length === 10 && st0.settings.name === 'Alex' && st0.settings.saturdayMinutes === 90, st0 && `${st0.rooms.length} Räume, ${st0.tasks.length} Aufgaben`);
  ok('Einrichtung: Fenster vierteljährlich', st0.tasks.find(t => t.title === 'Fenster putzen')?.recur.type === 'quarterly');
  ok('Einrichtung: Bettwäsche jede Woche', st0.tasks.find(t => t.title === 'Bettwäsche wechseln')?.recur.interval === 1);
  const wt = st0.tasks.find(t => t.title === 'Waschtag');
  ok('Einrichtung: Waschtag am Mittwoch', wt && wt.recur.weekday === 3);
  ok('Einrichtung: Unbekannte Mengen leer, Fehlendes 0', st0.inventory.find(i => i.name === 'Küchenspray').qty === null && st0.inventory.find(i => i.name === 'Entkalker').qty === 0 && st0.inventory.some(i => i.name === 'Wischmopp' && i.qty === 0));
  ok('Einrichtung: Geräte', st0.appliances.filter(a => a.name.startsWith('Saugroboter')).length === 2 && !st0.appliances.some(a => a.name === 'Staubsauger'));
  ok('Einrichtung: Ordnung aus Hotspots', st0.organize.length === 3);
  ok('Einrichtung: Entwurf gelöscht', await page.evaluate(() => !localStorage.getItem('artofhome.onboarding')));
  ok('Einrichtung: Sonntag nur Reset', st0.tasks.filter(t => t.recur.weekday === 0 && t.recur.type === 'weekly').every(t => t.sundayOk));
  const loadInfo = await page.evaluate(() => { const T = today(); const ws = startOfWeek(addDays(T, 7)); const map = projectedLoad(ws, addDays(ws, 6)); return [0, 1, 2, 3, 4, 5, 6].map(i => { const d = addDays(ws, i); return WDS[dow(d)] + ':' + (map[d]?.min || 0) + '/' + budgetFor(d); }).join(' '); });
  ok('Einrichtung: Wochenlast (nächste Woche)', true, loadInfo);

  // 1. Navigation: alle Routen
  const routes = ['#/heute', '#/kalender', '#/raeume', '#/raeume/r-bad', '#/haushalt/waesche', '#/haushalt/vorraete', '#/haushalt/lebensmittel', '#/haushalt/geraete', '#/haushalt/ordnung', '#/aufgaben', '#/einblicke', '#/assistent', '#/einstellungen', '#/mehr', '#/unbekannt'];
  const handlerCheck = await page.evaluate(() => ({ a: Object.keys(actions), ch: Object.keys(changes), in: Object.keys(inputs), f: Object.keys(forms) }));
  const missing = new Set();
  for (const r of routes) {
    await go(r);
    const bad = await page.evaluate(() => document.body.innerText.includes('Etwas ist schiefgelaufen'));
    ok('Route ' + r, !bad);
    const used = await page.evaluate(() => ({ a: [...document.querySelectorAll('[data-a]')].map(e => e.dataset.a), ch: [...document.querySelectorAll('[data-ch]')].map(e => e.dataset.ch), in: [...document.querySelectorAll('[data-in]')].map(e => e.dataset.in), f: [...document.querySelectorAll('form[data-f]')].map(e => e.dataset.f) }));
    for (const k of ['a', 'ch', 'in', 'f']) used[k].forEach(x => { if (!handlerCheck[k].includes(x)) missing.add(k + ':' + x + ' @' + r); });
    const short = r.replace(/[#\/]/g, '_');
    if (['#/heute', '#/kalender', '#/raeume', '#/haushalt/vorraete', '#/einblicke', '#/assistent'].includes(r)) await page.screenshot({ path: `${OUT}/m${short}.png`, fullPage: true });
  }
  ok('Alle sichtbaren Steuerelemente haben Handler', missing.size === 0, [...missing].join(', '));

  // 2. Heute: Fokus & Erledigen mit Undo
  await go('#/heute');
  const focusCount = await page.$$eval('#focusList .task', els => els.length);
  ok('Fokusliste gefüllt', focusCount > 0, focusCount + ' Einträge');
  const firstId = await page.$eval('#focusList .task', el => el.dataset.id);
  await click(`#focusList .task[data-id="${firstId}"] .check`);
  await sleep(900);
  let st = await S();
  ok('Erledigen schreibt Verlauf', st.log.some(l => l.taskId === firstId && l.type === 'done'));
  const doneListed = await page.$$eval('.task.done', els => els.length);
  ok('Erledigt-Liste zeigt Eintrag', doneListed === 1);
  await click('[data-a="undoLog"]');
  st = await S();
  ok('Rückgängig entfernt Verlauf', !st.log.some(l => l.taskId === firstId && l.type === 'done'));

  // 3. Aufgabe anlegen mit Validierung
  await go('#/aufgaben');
  await click('[data-a="newTask"]');
  await sleep(400);
  await page.$eval('#sheet form[data-f="task"]', f => f.requestSubmit());
  await sleep(200);
  const errs = await page.$$eval('#sheet [data-err]', els => els.map(e => e.textContent).filter(Boolean));
  ok('Validierung bei leerem Formular', errs.length >= 2, errs.join(' | '));
  await page.type('#tf-title', 'Testaufgabe Spiegel');
  await page.$eval('#tf-min', el => el.value = '12');
  await page.type('#tf-minv', 'Nur den Spiegel abwischen');
  await page.select('#tf-rt', 'weekly');
  await page.$eval('#tf-rt', el => el.dispatchEvent(new Event('change', { bubbles: true })));
  const wdVisible = await page.$eval('.recur-weekly', el => !el.classList.contains('hidden'));
  ok('Wochentag-Feld erscheint bei wöchentlich', wdVisible);
  await page.$eval('#tf-wds input[value="2"]', el => el.click());
  await page.$eval('#sheet form[data-f="task"]', f => f.requestSubmit());
  await sleep(500);
  st = await S();
  const nt = st.tasks.find(t => t.title === 'Testaufgabe Spiegel');
  ok('Aufgabe angelegt', !!nt && nt.minutes === 12 && nt.recur.type === 'weekly' && nt.recur.weekday === 2, nt && JSON.stringify(nt.recur) + ' due ' + nt.due);
  ok('Termin auf Dienstag ausgerichtet', nt && new Date(nt.due + 'T12:00').getDay() === 2);

  // 4. Bearbeiten
  await page.evaluate(id => actions.editTask({ dataset: { id } }), nt.id);
  await sleep(400);
  await page.$eval('#tf-min', el => el.value = '15');
  await page.$eval('#sheet form[data-f="task"]', f => f.requestSubmit());
  await sleep(400);
  st = await S();
  ok('Aufgabe bearbeitet', st.tasks.find(t => t.id === nt.id).minutes === 15);

  // 5. Wiederholung: Erledigen setzt +7 Tage
  const before = st.tasks.find(t => t.id === nt.id).due;
  await page.evaluate(id => { completeTask(id, 'full'); render(); }, nt.id);
  st = await S();
  const after = st.tasks.find(t => t.id === nt.id).due;
  const dd = (new Date(after) - new Date(before)) / 864e5;
  ok('Wöchentliche Wiederholung nach Erledigen', dd === 7 || (before > (await page.evaluate(() => today())) ? false : dd > 0), `${before} → ${after}`);

  // 6. Verschieben behält Wiederholung
  await page.evaluate(id => actions.postpone({ dataset: { id } }), nt.id);
  st = await S();
  const pt = st.tasks.find(t => t.id === nt.id);
  ok('Verschieben behält Wiederholung', pt.recur.type === 'weekly' && pt.due > after, `${after} → ${pt.due}`);
  ok('Verschieben wird protokolliert', st.log.some(l => l.taskId === nt.id && l.type === 'postponed'));

  // 7. Termin auf Sonntag → Montag
  const sunday = await page.evaluate(() => { let d = addDays(today(), 1); while (dow(d) !== 0) d = addDays(d, 1); return d; });
  await page.evaluate(id => actions.reschedule({ dataset: { id } }), nt.id);
  await sleep(400);
  await page.$eval('#rs-date', (el, v) => el.value = v, sunday);
  await page.$eval('#sheet form[data-f="reschedule"]', f => f.requestSubmit());
  await sleep(400);
  st = await S();
  const rt = st.tasks.find(t => t.id === nt.id);
  ok('Sonntag wird zu Montag', new Date(rt.due + 'T12:00').getDay() === 1, `${sunday} → ${rt.due}`);

  // 8. Sonntagsplan: nur Reset
  const sun = await page.evaluate(s => { const p = planDay(s); return { focus: p.focus.map(x => x.t.title), rest: p.sundayRest }; }, sunday);
  ok('Sonntag nur 5-Minuten-Reset', sun.rest && sun.focus.every(t => t === '5-Minuten-Reset'), sun.focus.join(', '));
  const dailyOnSunday = await page.evaluate(s => state.tasks.filter(t => t.recur.type === 'daily').some(t => occurrences(t, s, s).length), sunday);
  ok('Tägliche Aufgaben nicht am Sonntag', !dailyOnSunday);
  const anyOnSunday = await page.evaluate(() => { const T = today(); const to = addDays(T, 400); const bad = []; for (const t of state.tasks) for (const d of occurrences(t, T, to)) if (dow(d) === 0 && !t.sundayOk) bad.push(t.title + ' ' + d); return bad; });
  ok('Keine Nicht-Reset-Termine an Sonntagen (400 Tage)', anyOnSunday.length === 0, anyOnSunday.slice(0, 3).join('; '));

  // 9. Monatliche Wiederholung: gleicher n-ter Samstag
  const mon = await page.evaluate(() => { const t = state.tasks.find(x => x.title === 'Fenster putzen'); const occ = occurrences(t, t.due, addMonths(t.due, 5)); return occ.map(d => d + ' ' + WDS[dow(d)] + ' #' + Math.min(4, Math.ceil(parse(d).getDate() / 7))); });
  ok('Monatlich am gleichen n-ten Samstag', mon.every(s => s.endsWith(mon[0].slice(-5))) && mon[0].includes('Sa #'), mon.join(', '));
  const q = await page.evaluate(() => { const t = state.tasks.find(x => x.title === 'Kleidertausch Sommer/Winter'); return occurrences(t, t.due, addMonths(t.due, 13)); });
  ok('Kleidertausch April/Oktober', q.every(d => ['04', '10'].includes(d.slice(5, 7))), q.join(', '));

  // 10. Überfällig wird übernommen
  const od = await page.evaluate(() => { const t = state.tasks.find(x => x.title === 'Badezimmer reinigen'); const old = t.due; t.due = addDays(today(), -4); if (dow(t.due) === 0) t.due = addDays(t.due, -1); const p = planDay(); const inPlan = [...p.focus, ...p.extra].find(x => x.t.id === t.id); const r = { od: inPlan && inPlan.od, focus: p.focus.some(x => x.t.id === t.id) }; t.due = old; return r; });
  ok('Überfällige Aufgabe wird in heute übernommen', od.od >= 3, JSON.stringify(od));

  // 11. Persistenz nach Neuladen
  await page.reload({ waitUntil: 'networkidle0' });
  const persisted = await page.evaluate(() => state.tasks.some(t => t.title === 'Testaufgabe Spiegel'));
  ok('Persistenz nach Neuladen', persisted);

  // 12. Vorräte
  await go('#/haushalt/vorraete');
  const unknownBlank = await page.evaluate(() => state.inventory.find(i => i.name === 'Küchenspray').qty === null);
  ok('Unbekannte Menge bleibt leer', unknownBlank);
  const ksId = await page.evaluate(() => state.inventory.find(i => i.name === 'Küchenspray').id);
  await click(`[data-a="editInv"][data-focus="qty"][data-id="${ksId}"]`);
  await sleep(400);
  await page.$eval('#iv-qty', el => el.value = '2');
  await page.$eval('#sheet form[data-f="inv"]', f => f.requestSubmit());
  await sleep(500);
  await click(`[data-a="invStep"][data-id="${ksId}"][data-d="-1"]`);
  await click(`[data-a="invStep"][data-id="${ksId}"][data-d="-1"]`);
  await sleep(300);
  st = await S();
  const ks = st.inventory.find(i => i.id === ksId);
  ok('Plus/Minus aktualisiert Bestand', ks.qty === 0, 'qty=' + ks.qty);
  ok('Verbrauch protokolliert', st.consumption.filter(c => c.itemId === ksId && c.delta < 0).length === 2);
  const minusDisabled = await page.$eval(`[data-a="invStep"][data-id="${ksId}"][data-d="-1"]`, el => el.disabled);
  ok('Minus bei 0 deaktiviert', minusDisabled);
  await click('[data-a="lowToList"]');
  st = await S();
  ok('Fehlende Vorräte auf Einkaufsliste', st.groceries.list.some(g => g.name === 'Küchenspray') && st.groceries.list.some(g => g.name === 'Entkalker'), st.groceries.list.map(g => g.name + ' ' + g.qty).join(', '));
  // Abhaken erhöht Bestand
  await go('#/haushalt/lebensmittel');
  const gid = st.groceries.list.find(g => g.name === 'Küchenspray').id;
  await page.$eval(`input[data-ch="grocToggle"][data-id="${gid}"]`, el => el.click());
  await sleep(300);
  st = await S();
  ok('Abhaken erhöht Bestand', st.inventory.find(i => i.id === ksId).qty === 1, 'qty=' + st.inventory.find(i => i.id === ksId).qty);
  // Lebensmittel mit Ablaufdatum
  await click('[data-a="grocTab"][data-tab="fridge"]');
  await page.type('#fd-name', 'Joghurt');
  await page.$eval('#fd-exp', (el, v) => el.value = v, await page.evaluate(() => addDays(today(), 1)));
  await page.$eval('form[data-f="foodAdd"]', f => f.requestSubmit());
  await sleep(300);
  const fridgeTxt = await page.$eval('#main', el => el.innerText);
  ok('Lebensmittel mit Ablauf', fridgeTxt.includes('Joghurt') && fridgeTxt.includes('noch 1 Tag'));

  // 13. Wäsche: diktieren, prüfen, Ladungen
  await go('#/haushalt/waesche');
  await page.$eval('form[data-f="laundryParse"]', f => f.requestSubmit()); await sleep(200);
  ok('Wäsche: leere Eingabe abgelehnt', !!(await page.$eval('[data-err="laundryParse"]', el => el.textContent)));
  await page.type('#lw-text', 'Zwei Hemden, Bettwäsche, Handtücher und die schwarzen Jeans. Außerdem Sportsachen');
  await page.$eval('form[data-f="laundryParse"]', f => f.requestSubmit()); await sleep(300);
  const draft = await page.evaluate(() => ui.laundryDraft.map(d => d.type).join(','));
  ok('Wäsche: Diktat erkannt', draft === 'hemd,bett,handtuch,dunkel,sport', draft);
  const labels = await page.evaluate(() => parseLaundry('Ich muss meine Bettwäsche waschen, dann muss ich mehrere weiße oder beige Kleidungsstücke waschen und ich muss noch Sportkleidung waschen.').map(d => d.label).join(' | '));
  ok('Wäsche: freie Sprache wird zu sauberen Namen', labels === 'Bettwäsche | Weiße / beige Kleidungsstücke | Sportkleidung', labels);
  await page.select('select[data-ch="laundryDraftType"][data-i="3"]', 'bunt'); await sleep(100);
  await click('[data-a="laundryDraftRemove"][data-i="4"]');
  await click('[data-a="laundryDraftAdd"]'); await sleep(300);
  st = await S();
  ok('Wäsche: Korrektur übernommen', st.laundry.length === 4 && st.laundry.find(l => /Jeans/.test(l.label)).type === 'bunt');
  const loads = await page.$$eval('[data-a="laundryStart"]', els => els.map(e => e.dataset.g).join(','));
  ok('Wäsche: Maschinenladungen gebildet', loads === 'koch60,bunt40,hemd40', loads);
  await page.screenshot({ path: `${OUT}/m_waesche.png`, fullPage: true });
  await click('[data-a="laundryStart"][data-g="koch60"]');
  st = await S();
  ok('Wäsche: Ladung gestartet', st.laundry.filter(l => l.status === 'wash').length === 2 && new Set(st.laundry.filter(l => l.status === 'wash').map(l => l.load)).size === 1);
  await click('[data-a="laundryStart"][data-g="hemd40"]');
  const hemdLoad = (await S()).laundry.find(l => l.type === 'hemd').load;
  for (const step of ['dry', 'done']) { await click(`[data-a="laundryLoadNext"][data-load="${hemdLoad}"]`); }
  await click(`[data-a="laundryLoadNext"][data-load="${hemdLoad}"]`);
  st = await S();
  ok('Wäsche: Hemden gebügelt', st.laundry.find(l => l.type === 'hemd').ironed === true);
  await click(`[data-a="laundryLoadNext"][data-load="${hemdLoad}"]`);
  st = await S();
  ok('Wäsche: Ladung weggeräumt', !st.laundry.some(l => l.type === 'hemd') && st.laundry.length === 3, JSON.stringify(st.laundry.map(l => l.label + ':' + l.status)));

  // 14. Räume: hinzufügen, umbenennen, Checkliste, entfernen
  await go('#/raeume');
  await click('[data-a="addRoom"]'); await sleep(300);
  await page.type('#rm-name', 'Badezimmer');
  await page.$eval('#sheet form[data-f="room"]', f => f.requestSubmit()); await sleep(200);
  const dupErr = await page.$eval('#sheet [data-err="name"]', el => el.textContent);
  ok('Doppelter Raumname abgelehnt', !!dupErr, dupErr);
  await page.$eval('#rm-name', el => el.value = 'Gästezimmer');
  await page.$eval('#sheet form[data-f="room"]', f => f.requestSubmit()); await sleep(500);
  const hash = await page.evaluate(() => location.hash);
  ok('Neuer Raum geöffnet', hash.startsWith('#/raeume/r-'), hash);
  await page.type('form[data-f="checkAdd"] input', 'Regal abstauben');
  await page.$eval('form[data-f="checkAdd"]', f => f.requestSubmit()); await sleep(200);
  await page.$eval('input[data-ch="checkToggle"]', el => el.click()); await sleep(200);
  await page.type('#rnotes', 'Notiz test'); await sleep(700);
  st = await S();
  const room = st.rooms.find(r => r.name === 'Gästezimmer');
  ok('Checkliste & Notizen', room.checklist.length === 1 && room.checklist[0].done && room.notes === 'Notiz test');
  await click('[data-a="renameRoom"]'); await sleep(300);
  await page.$eval('#rm-name', el => el.value = 'Kammer');
  await page.$eval('#sheet form[data-f="room"]', f => f.requestSubmit()); await sleep(400);
  await click('[data-a="removeRoom"]'); await sleep(400);
  await click('[data-a="confirmYes"]'); await sleep(400);
  st = await S();
  ok('Raum umbenannt und entfernt', !st.rooms.some(r => r.name === 'Kammer' || r.name === 'Gästezimmer'));

  // 15. Kalender
  await go('#/kalender');
  const m1 = await page.$eval('.display', el => el.textContent);
  await click('[data-a="calNext"]');
  const m2 = await page.$eval('.display', el => el.textContent);
  ok('Kalender Monatswechsel', m1 !== m2, `${m1} → ${m2}`);
  await click('.cal-day:not(.out)');
  const dayHead = await page.$eval('.section .h2', el => el.textContent);
  ok('Tagesdetails', dayHead.length > 5, dayHead);
  await click('[data-a="calToday"]');
  const seasonal = await page.$$eval('.season', els => els.length);
  ok('Saisonliste vorhanden (3 Monate)', seasonal >= 1, seasonal + ' Jahreszeiten');
  await click('[data-a="seasonAll"]');
  const seasonalAll = await page.$$eval('.season', els => els.length);
  ok('Alle 12 Monate aufklappbar', seasonalAll >= 3, seasonalAll + ' Jahreszeiten');
  await click('[data-a="seasonAll"]');

  // 16. Assistent
  await go('#/assistent');
  for (const k of ['today', 'neglected', 'shopping', 'lighten', 'season', 'maintenance']) await click(`[data-a="ask"][data-intent="${k}"]`);
  const msgs = await page.$$eval('.msg.bot', els => els.length);
  ok('Assistent beantwortet alle Fragen', msgs === 6, msgs + ' Antworten');
  await page.type('form[data-f="chat"] input', 'ich bin müde');
  await page.$eval('form[data-f="chat"]', f => f.requestSubmit()); await sleep(300);
  const lastBot = await page.$$eval('.msg.bot', els => els[els.length - 1].innerText);
  ok('Freitext erkannt (leichter)', lastBot.includes('leichter'), lastBot.slice(0, 60));

  // 17. Leichter Tag
  await go('#/heute');
  await click('[data-a="toggleLight"]');
  const light = await page.$$eval('#focusList .task.is-min', els => els.length);
  ok('Leichter Tag zeigt Minimalversionen', light > 0);
  await click('[data-a="toggleLight"]');

  // 18. Einstellungen + Backup
  await go('#/einstellungen');
  await page.$eval('#s-name', el => el.value = 'Alex');
  await page.$eval('#s-wd', el => el.value = '3');
  await page.$eval('form[data-f="settings"]', f => f.requestSubmit()); await sleep(300);
  const sErr = await page.$eval('[data-err="weekdayMinutes"]', el => el.textContent);
  ok('Einstellungen validieren', !!sErr, sErr);
  await page.$eval('#s-wd', el => el.value = '30');
  await page.$eval('form[data-f="settings"]', f => f.requestSubmit()); await sleep(300);
  st = await S();
  ok('Einstellungen gespeichert', st.settings.name === 'Alex');
  await click('[data-a="exportShow"]'); await sleep(300);
  const backup = await page.$eval('#exportText', el => el.value);
  await click('[data-a="closeSheet"]'); await sleep(400);
  await page.$eval('#imp', el => el.value = '{kaputt');
  await page.$eval('form[data-f="import"]', f => f.requestSubmit()); await sleep(200);
  ok('Import lehnt Unsinn ab', !!(await page.$eval('[data-err="import"]', el => el.textContent)));
  const mod = JSON.parse(backup); mod.settings.name = 'Import';
  await page.$eval('#imp', (el, v) => el.value = v, JSON.stringify(mod));
  await page.$eval('form[data-f="import"]', f => f.requestSubmit()); await sleep(400);
  await click('[data-a="confirmYes"]'); await sleep(400);
  st = await S();
  ok('Import funktioniert', st.settings.name === 'Import');

  // 19. Einblicke
  await go('#/einblicke');
  const bars = await page.$$eval('.chart .bar', els => els.length);
  ok('Diagramm zeigt Balken', bars >= 1, bars + ' Balken');

  // 20. Dark mode + Desktop Screenshots
  await page.evaluate(() => { state.settings.theme = 'dark'; applyTheme(); location.hash = '#/heute'; });
  await sleep(400);
  await page.screenshot({ path: `${OUT}/m_dark_heute.png`, fullPage: true });
  await page.evaluate(() => { state.settings.theme = 'light'; applyTheme(); save(); });
  await page.setViewport({ width: 1440, height: 960, deviceScaleFactor: 1 });
  for (const r of ['#/heute', '#/kalender', '#/haushalt/waesche', '#/einblicke']) { await go(r); await page.screenshot({ path: `${OUT}/d${r.replace(/[#\/]/g, '_')}.png`, fullPage: false }); }
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await go('#/heute');
  await page.evaluate(() => taskMenu(state.tasks[0].id)); await sleep(500);
  await page.screenshot({ path: `${OUT}/m_sheet.png` });

  // 21. Horizontaler Überlauf mobil
  const overflow = [];
  for (const r of routes.slice(0, 14)) { await go(r); const w = await page.evaluate(() => document.documentElement.scrollWidth); if (w > 392) overflow.push(r + ':' + w); }
  ok('Kein horizontales Scrollen mobil', overflow.length === 0, overflow.join(', '));

  // 22. Reset
  await go('#/einstellungen');
  await click('[data-a="resetAll"]'); await sleep(300); await click('[data-a="confirmYes"]'); await sleep(400);
  st = await S();
  ok('Zurücksetzen startet Einrichtung', st === null && await page.evaluate(() => !!ui.onb && document.body.classList.contains('onb')));
  await click('[data-a="onbEmpty"]'); await sleep(300);
  st = await S();
  ok('Leerer Plan möglich', st && st.tasks.length === 0 && !(await page.evaluate(() => document.body.classList.contains('onb'))));
  // Neu einrichten aus den Einstellungen und abbrechen
  await go('#/einstellungen');
  await click('[data-a="replan"]'); await sleep(300); await click('[data-a="confirmYes"]'); await sleep(300);
  const replanOn = await page.evaluate(() => !!ui.onb && ui.onb.cancelable);
  await click('[data-a="onbCancel"]');
  ok('Neu einrichten startbar und abbrechbar', replanOn && await page.evaluate(() => !ui.onb && location.hash === '#/einstellungen'));

  console.log(results.join('\n'));
  console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
  await browser.close();
})().catch(e => { console.log(results.join('\n')); console.error('TEST ABBRUCH', e); process.exit(1); });
