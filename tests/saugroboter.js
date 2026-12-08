const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const OUT = ENV.OUT;
const URL = ENV.URL;
const results = []; const errors = [];
const ok = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const S = () => page.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')));
  const click = async sel => { await page.$eval(sel, el => el.click()); await sleep(200); };
  const has = sel => page.$(sel).then(Boolean);
  const go = async h => { await page.evaluate(h => { location.hash = h; }, h); await sleep(250); };

  /* ---------- 1. Einrichtung mit automatischem, wischendem Roboter ---------- */
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await page.evaluate(() => { localStorage.clear(); localStorage.setItem('artofhome.onboarding', JSON.stringify({ step: ONB_STEPS.indexOf('equipment'), ans: { ...onbDefaults(), rooms: { kueche: 1, bad: 1, schlaf: 1, wohn: 1, flur: 1, treppe: 1 }, floors: '2', saturday: '60', equipment: ['washer', 'vacuum', 'robot'] } })); });
  await page.reload({ waitUntil: 'networkidle0' });
  await click('[data-a="onbNext"]');
  ok('Roboter-Schritt nach Geräten', /Dein Saugroboter/.test(await page.$eval('.onb-q', el => el.textContent)));
  ok('Schrittzähler zählt Roboter-Schritt mit', /Schritt 7 von 12/.test(await page.$eval('.onb-step', el => el.textContent)), await page.$eval('.onb-step', el => el.textContent));
  // Standard: Mo, Mi, Fr – alle Tage abwählen → Fehler
  for (const d of ['1', '3', '5']) await click(`[data-a="onbToggle"][data-k="robotDays"][data-v="${d}"]`);
  await click('[data-a="onbNext"]');
  ok('Ohne Fahrtag geht es nicht weiter', /mindestens einen Tag/.test(await page.$eval('[data-err="onbStep"]', el => el.textContent)));
  for (const d of ['1', '3', '5']) await click(`[data-a="onbToggle"][data-k="robotDays"][data-v="${d}"]`);
  await click('[data-a="onbSet"][data-k="robotMop"][data-v="manual"]');
  ok('Frage „trotzdem selbst wischen“ erscheint', await has('[data-k="robotSelfMop"]'));
  await click('[data-a="onbSet"][data-k="robotSelfMop"][data-v="monthly"]');
  ok('Frage „trotzdem selbst saugen“ erscheint', await has('[data-k="robotSelfVac"]'));
  const roomBtns = await page.$$eval('[data-a="onbRobotRoom"]', els => els.map(e => e.textContent + ':' + e.getAttribute('aria-pressed')));
  ok('Räume vorausgewählt, Treppe nicht', roomBtns.includes('Küche:true') && roomBtns.includes('Treppe:false'), roomBtns.join(' '));
  await click('[data-a="onbRobotRoom"][data-id="r-schlaf"]');
  await page.screenshot({ path: `${OUT}/r_onb_robot.png`, fullPage: true });
  await click('[data-a="onbNext"]');
  ok('Weiter zu Gewohnheiten', /Gewohnheiten/.test(await page.$eval('.onb-q', el => el.textContent)));
  await click('[data-a="onbBack"]');
  ok('Zurück landet wieder beim Roboter', /Saugroboter/.test(await page.$eval('.onb-q', el => el.textContent)));
  await page.evaluate(() => { ui.onb.step = ONB_STEPS.indexOf('summary'); render(); }); await sleep(200);
  await page.screenshot({ path: `${OUT}/r_summary.png`, fullPage: true });
  await click('[data-a="onbNext"]'); await sleep(300);
  let st = await S();
  const titles = st.tasks.map(t => t.title);
  ok('Kein „Saugroboter starten“ bei Automatik', !titles.some(t => /starten/.test(t)), titles.filter(t => /Saugroboter/.test(t)).join(' | '));
  const prep = st.tasks.find(t => t.gen === 'robot:a-robot1:prep');
  ok('Abend-Aufgabe mit allen Schritten', prep && prep.title === 'Saugroboter: Boden freiräumen, Behälter leeren, Wassertank füllen und Pad wechseln' && prep.minutes === 5, prep && prep.title);
  ok('Abend-Aufgabe am Vortag (Di, Do; Sonntag frei)', prep && JSON.stringify(prep.recur.days) === '[2,4]', prep && JSON.stringify(prep.recur));
  ok('Wartung: Bürsten, Filter, Ersatzteile', ['brush', 'filter', 'parts'].every(k => st.tasks.some(t => t.gen === 'robot:a-robot1:' + k)));
  ok('Ohne Station kein Beutel', !st.tasks.some(t => /Absaugstation/.test(t.title)));
  ok('Selbst wischen alle 4 Wochen', st.tasks.find(t => t.title === 'Böden wischen')?.recur.interval === 4);
  ok('Ecken nachsaugen alle 2 Wochen', st.tasks.find(t => t.title === 'Ecken und Teppiche nachsaugen')?.recur.interval === 2);
  ok('Kein komplettes Staubsaugen', !st.tasks.some(t => t.title === 'Staubsaugen'));
  ok('Schlafzimmer ohne Roboter wird selbst gesaugt', st.tasks.some(t => t.title === 'Staubsaugen: Schlafzimmer'));
  ok('Ersatzteile als Vorrat ohne Menge', ['Ersatzfilter für Saugroboter', 'Seitenbürsten für Saugroboter'].every(n => st.inventory.some(i => i.name === n && i.qty === null)));
  { const rb = st.appliances.find(a => a.id === 'a-robot1').robot; ok('Roboter-Einstellungen gespeichert', rb.auto && JSON.stringify(rb.days) === '[1,3,5]' && !rb.station && rb.mop === 'manual' && rb.prep && !rb.roomIds.includes('r-schlaf') && rb.roomIds.includes('r-kueche'), JSON.stringify(rb)); }
  const line = await page.evaluate(() => { let d = today(); while (dow(d) !== 3) d = addDays(d, 1); return robotTodayLine(d) + '||' + (() => { let x = today(); while (dow(x) !== 2) x = addDays(x, 1); return robotTodayLine(x); })(); });
  ok('Info-Zeile an Fahrtagen, nicht an anderen', /fährt Saugroboter/.test(line.split('||')[0]) && line.split('||')[1] === '', line.slice(0, 140));
  // Wochenlast zählt die Roboter-Aufgaben mit: Vorschau zeigt Di/Do-Aufgabe an beiden Tagen
  const sumTxt = await page.evaluate(() => { const a = { ...onbDefaults(), rooms: { kueche: 1, bad: 1 }, equipment: ['robot'], robotDays: ['1', '3', '5'] }; ui.onb = { step: ONB_STEPS.indexOf('summary'), ans: a }; const h = onbStepHtml('summary').body; ui.onb = null; return h; });
  ok('Vorschau zeigt Mehrtages-Aufgabe an jedem Tag', (sumTxt.match(/Saugroboter: Boden freiräumen/g) || []).length === 2);
  await page.evaluate(() => render());

  /* ---------- 2. Manuell gestarteter Roboter mit Station ---------- */
  const man = await page.evaluate(() => {
    const a = { ...onbDefaults(), rooms: { kueche: 1, wohn: 1 }, equipment: ['robot', 'handheld'], robots: 2, robotAuto: 'manual', robotDays: ['1', '2', '3', '4', '5', '6', '0'], robotStation: 'yes', robotMop: 'station', robotSelfMop: 'never', robotSelfVac: 'never', robotPrep: 'no' };
    const p = buildPlan(a).state; return p.tasks.map(t => t.title + ' [' + t.recur.type + (t.recur.interval > 1 ? '/' + t.recur.interval : '') + ']');
  });
  ok('Manuell: Starten-Aufgabe pro Roboter, täglich', man.filter(t => /^Saugroboter \d: starten \[daily\]$/.test(t)).length === 2, man.filter(t => /starten/.test(t)).join(' | '));
  ok('Station: Beutel alle 2 Monate, gleiche Roboter zusammengefasst', man.filter(t => /^Saugroboter 1 \+ 2: Beutel der Absaugstation prüfen \[monthly\/2\]$/.test(t)).length === 1, man.filter(t => /Beutel/.test(t)).join(' | '));
  ok('Wartung gemeinsam, Starten getrennt', man.filter(t => /^Saugroboter 1 \+ 2: Bürsten/.test(t)).length === 1 && man.filter(t => /starten/.test(t)).length === 2);
  ok('Wischstation: Wasser und Station', man.some(t => /Frischwasser/.test(t)) && man.some(t => /Station und Wischpads/.test(t)));
  ok('Selbst wischen „nie“: keine Wisch-Aufgabe', !man.some(t => /^Böden wischen/.test(t)));
  ok('Selbst saugen „nie“: keine Saug-Aufgabe', !man.some(t => /^Staubsaugen|nachsaugen/.test(t)));

  /* ---------- 3. Bestehende Daten (wie bei Alex) übernehmen ---------- */
  await page.evaluate(() => {
    const s = defaults(); const T = today();
    s.settings.saturdayMinutes = 90;
    s.rooms = [{ id: 'r1', name: 'Küche', level: 'Untere Ebene' }, { id: 'r2', name: 'Wohnzimmer', level: 'Untere Ebene' }, { id: 'r3', name: 'Schlafzimmer', level: 'Obere Ebene' }];
    s.appliances = [{ id: 'a-robot1', name: 'Saugroboter 1', notes: '' }, { id: 'a-robot2', name: 'Saugroboter 2', notes: '' }, { id: 'a-vacuum', name: 'Staubsauger', notes: '' }];
    const mk = (id, title, recur, extra = {}) => ({ id, title, roomId: null, minutes: 10, minVersion: 'x', priority: 2, recur, due: T, notes: '', products: [], applianceIds: [], ...extra });
    s.tasks = [mk('t1', 'Böden freiräumen und Saugroboter starten', { type: 'daily', interval: 1 }), mk('t2', 'Saugroboter-Pflege', { type: 'weekly', weekday: 6, interval: 1 }), mk('t3', 'Filter der Saugroboter reinigen', { type: 'monthly', interval: 1 }),
      mk('t4', 'Ecken und Teppiche nachsaugen', { type: 'weekly', weekday: 6, interval: 2 }, { minutes: 12 }), mk('t5', 'Böden wischen', { type: 'weekly', weekday: 6, interval: 2 }), mk('t6', 'Bad putzen', { type: 'weekly', weekday: 2, interval: 1 })];
    s.log = [{ id: 'l1', taskId: 't2', title: 'Saugroboter-Pflege', roomId: null, date: addDays(T, -3), ts: Date.now() - 3e8, minutes: 10, type: 'done' }];
    localStorage.setItem('artofhome.v1', JSON.stringify(s));
  });
  await page.goto(URL + '#/haushalt/geraete', { waitUntil: 'networkidle0' }); await page.reload({ waitUntil: 'networkidle0' });
  st = await S();
  ok('Alte Roboter werden erkannt (startest du selbst)', await page.evaluate(() => state.appliances.filter(a => a.robot && !a.robot.auto).length === 2));
  ok('Geräte zeigen Roboter-Box', await has('.robot-box'));
  // Roboter 1 einstellen: automatisch, Mo–Fr, Station, wischt mit Station, ohne Vorbereitung, Küche + Wohnzimmer
  await click('[data-a="editAppliance"][data-id="a-robot1"]');
  ok('Roboter-Felder sichtbar', await page.$eval('.robot-fields', el => !el.classList.contains('hidden')));
  await page.select('#ap-auto', 'auto'); await page.select('#ap-mop', 'station');
  await page.$$eval('input[name="r_days"]', els => els.forEach(e => { e.checked = ['1', '2', '3', '4', '5'].includes(e.value); }));
  await page.$eval('input[name="r_station"]', e => { e.checked = true; });
  await page.$eval('input[name="r_prep"]', e => { e.checked = false; });
  await page.$$eval('input[name="r_rooms"]', els => els.forEach(e => { e.checked = ['r1', 'r2'].includes(e.value); }));
  await page.screenshot({ path: `${OUT}/r_sheet.png`, fullPage: false });
  await page.$eval('#sheet form[data-f="appliance"]', f => f.requestSubmit()); await sleep(450);
  const review = await page.$eval('#sheet', el => el.textContent);
  ok('Vorschau „Aufgaben anpassen?“', /Aufgaben anpassen\?/.test(review));
  ok('Vorschau: alte Start-Aufgabe entfällt', /Entfällt[\s\S]*Böden freiräumen und Saugroboter starten/.test(review));
  ok('Vorschau: Saugroboter-Pflege entfällt', /Entfällt[\s\S]*Saugroboter-Pflege/.test(review));
  ok('Vorschau: Beutel neu', /Neu[\s\S]*Saugroboter 1: Beutel der Absaugstation prüfen/.test(review));
  await page.screenshot({ path: `${OUT}/r_review.png`, fullPage: false });
  // Erst „so lassen“ prüfen
  await click('[data-a="robotSkip"]'); await sleep(200);
  st = await S();
  ok('„Aufgaben so lassen“ speichert nur Einstellungen', st.appliances[0].robot.auto === true && st.tasks.some(t => t.id === 't1'));
  // Über Einstellung erneut auslösen und übernehmen
  await click('[data-a="robotPref"][data-k="robotVacuum"][data-v="corners"]'); await sleep(400);
  await click('[data-a="robotApply"]'); await sleep(300);
  st = await S();
  ok('Übernommen: alte Aufgaben weg', !st.tasks.some(t => ['t1', 't2', 't3'].includes(t.id)));
  ok('Roboter 2 (selbst starten) hat Starten-Aufgabe', st.tasks.some(t => t.gen === 'robot:a-robot2:start'));
  ok('Roboter 1 ohne Vorbereitung/Behälter', !st.tasks.some(t => t.gen === 'robot:a-robot1:prep'));
  ok('Ecken nachsaugen bleibt dieselbe Aufgabe', st.tasks.find(t => t.id === 't4')?.gen === 'home:vac-corners' && st.tasks.find(t => t.id === 't4').minutes === 12);
  ok('Verlauf bleibt erhalten', st.log.some(l => l.id === 'l1'));
  ok('Andere Aufgaben unberührt', st.tasks.some(t => t.id === 't6'));
  ok('Staubbeutel als Vorrat', st.inventory.some(i => i.name === 'Staubbeutel für Absaugstation' && i.qty === null));
  ok('Raum ohne Roboter: Roboter 2 ohne Räume = überall', !st.tasks.some(t => /^Staubsaugen:/.test(t.title)));
  ok('Erneutes Prüfen ohne Änderung fragt nicht', await page.evaluate(() => { const d = robotDiff(state); return !d.add.length && !d.remove.length && !d.update.filter(u => Object.keys(u.ch).some(k => k !== 'gen')).length; }));
  // Selbst wischen: alle 4 Wochen und zurück
  await click('[data-a="robotPref"][data-k="robotMop"][data-v="monthly"]'); await sleep(400);
  ok('Vorschau zeigt Wischen alle 4 Wochen', /Böden wischen · neu: alle 4 Wochen/.test(await page.$eval('#sheet', el => el.innerText.replace(/\n/g, ' '))));
  await click('[data-a="robotApply"]'); await sleep(250);
  st = await S(); const mop = st.tasks.find(t => t.id === 't5');
  ok('Wischen alle 4 Wochen, alter Rhythmus gemerkt', mop.recur.interval === 4 && mop.robotPrevInterval === 2);
  await click('[data-a="robotPref"][data-k="robotMop"][data-v="normal"]'); await sleep(400);
  await click('[data-a="robotApply"]'); await sleep(250);
  st = await S();
  ok('Zurück auf normal stellt alten Rhythmus her', st.tasks.find(t => t.id === 't5').recur.interval === 2 && !st.tasks.find(t => t.id === 't5').robotPrevInterval);
  // Räume für Roboter 2 festlegen → Schlafzimmer bleibt übrig
  await click('[data-a="editAppliance"][data-id="a-robot2"]');
  await page.$$eval('input[name="r_rooms"]', els => els.forEach(e => { e.checked = e.value === 'r2'; }));
  await page.$eval('#sheet form[data-f="appliance"]', f => f.requestSubmit()); await sleep(450);
  ok('Vorschau: Staubsaugen Schlafzimmer neu', /Staubsaugen: Schlafzimmer/.test(await page.$eval('#sheet', el => el.innerText)));
  await click('[data-a="robotApply"]'); await sleep(250);
  await page.screenshot({ path: `${OUT}/r_geraete.png`, fullPage: true });
  // Ersatzteile auf die Einkaufsliste
  const partsId = (await S()).tasks.find(t => t.gen === 'robot:a-robot1:parts').id;
  await page.evaluate(id => taskMenu(id), partsId); await sleep(300);
  await click('[data-a="productsToList"]');
  st = await S();
  ok('Ersatzteile auf Einkaufsliste', ['Ersatzfilter für Saugroboter', 'Seitenbürsten für Saugroboter'].every(n => st.groceries.list.some(g => g.name === n)));
  // Erinnerung, wenn Ersatzteile bald fällig
  await page.evaluate(id => { const t = state.tasks.find(x => x.id === id); t.due = addDays(today(), 3); save(); }, partsId);
  ok('Erinnerung vor dem Teiletausch', await page.evaluate(() => reminders().some(r => /Filter und Seitenbürste tauschen/.test(r.text))));
  // Heute-Zeile
  await go('#/heute');
  const robotLine = await page.$eval('.robot-line', el => el.textContent).catch(() => '');
  const todayDow = await page.evaluate(() => dow(today()));
  ok('Heute: Info-Zeile passt zum Fahrtag', (todayDow >= 1 && todayDow <= 5) ? /Saugroboter 1/.test(robotLine) : !/Saugroboter 1/.test(robotLine), robotLine);
  // Roboter entfernen → zugehörige Aufgaben fallen weg
  await go('#/haushalt/geraete');
  await click('[data-a="editAppliance"][data-id="a-robot2"]');
  await click('[data-a="deleteAppliance"]'); await click('[data-a="confirmYes"]'); await sleep(450);
  ok('Entfernen: Vorschau listet Aufgaben von Roboter 2', /Entfällt[\s\S]*Saugroboter 2: Boden freiräumen, Behälter leeren, starten/.test(await page.$eval('#sheet', el => el.textContent)));
  await click('[data-a="robotApply"]'); await sleep(250);
  st = await S();
  ok('Aufgaben von Roboter 2 weg, Roboter 1 bleibt', !st.tasks.some(t => /^robot:a-robot2:/.test(t.gen || '')) && st.tasks.some(t => /^robot:a-robot1:/.test(t.gen || '')));
  ok('Wohnzimmer wieder ohne Roboter? Nein: Roboter 1 fährt dort', !st.tasks.some(t => /Staubsaugen: .*Wohnzimmer/.test(t.title)));

  /* ---------- 4. Aufgabe an mehreren Wochentagen ---------- */
  await go('#/aufgaben');
  await page.evaluate(() => taskForm(null)); await sleep(300);
  await page.type('#tf-title', 'Pflanzen besprühen');
  await page.type('#tf-minv', 'Nur die größte');
  await page.select('#tf-rt', 'weekly'); await page.$eval('#tf-rt', el => el.dispatchEvent(new Event('change', { bubbles: true })));
  await page.$eval('#tf-wds input[value="1"]', el => el.click()); await page.$eval('#tf-wds input[value="4"]', el => el.click());
  await page.screenshot({ path: `${OUT}/r_taskform.png`, fullPage: false });
  await page.$eval('#sheet form[data-f="task"]', f => f.requestSubmit()); await sleep(400);
  st = await S(); const pt = st.tasks.find(t => t.title === 'Pflanzen besprühen');
  ok('Mehrere Wochentage gespeichert', pt && JSON.stringify(pt.recur.days) === '[1,4]' && [1, 4].includes(new Date(pt.due + 'T12:00').getDay()), pt && JSON.stringify(pt.recur) + ' ' + pt.due);
  const lbl = await page.evaluate(id => recurLabel(state.tasks.find(t => t.id === id)), pt.id);
  ok('Beschriftung „Wöchentlich, Mo, Do“', lbl === 'Wöchentlich, Mo, Do', lbl);
  const seq = await page.evaluate(id => { const t = state.tasks.find(x => x.id === id); let d = '2027-01-04'; const out = []; for (let i = 0; i < 4; i++) { d = stepFrom(t, d); out.push(d); } return out; }, pt.id);
  ok('Wiederholung Mo → Do → Mo → Do', JSON.stringify(seq) === JSON.stringify(['2027-01-07', '2027-01-11', '2027-01-14', '2027-01-18']), seq.join(' '));
  await page.evaluate(id => taskForm(state.tasks.find(t => t.id === id)), pt.id); await sleep(300);
  const checked = await page.$$eval('#tf-wds input:checked', els => els.map(e => e.value).join(','));
  ok('Bearbeiten zeigt beide Tage', checked === '1,4', checked);
  await page.$eval('#tf-wds input[value="0"]', el => el.click());
  await page.$eval('#sheet form[data-f="task"]', f => f.requestSubmit()); await sleep(300);
  ok('Sonntag bei freiem Sonntag abgelehnt', /Sonntag ist frei/.test(await page.$eval('[data-err="weekday"]', el => el.textContent)));

  /* ---------- 5. Dunkelmodus-Screenshot ---------- */
  await page.evaluate(() => { state.settings.theme = 'dark'; applyTheme(); closeSheet(); location.hash = '#/haushalt/geraete'; }); await sleep(500);
  await page.screenshot({ path: `${OUT}/r_geraete_dark.png`, fullPage: false });

  await browser.close();
  console.log(results.join('\n'));
  console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
