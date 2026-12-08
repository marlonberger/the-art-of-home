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
    const a = { ...onbDefaults(), rooms: { kueche: 1, bad: 1, schlaf: 1, wohn: 1 }, equipment: ['washer', 'vacuum', 'oven'], weekday: '60', saturday: '90' };
    const s = buildPlan(a).state; const T = today();
    s.tasks.filter(t => t.recur.type === 'weekly').slice(0, 5).forEach(t => { t.due = T; });
    localStorage.setItem('artofhome.v1', JSON.stringify(s));
  });
  await p.reload({ waitUntil: 'networkidle0' });
  const S = () => p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')));
  const go = async h => { await p.evaluate(h => { location.hash = h; }, h); await sleep(300); };

  /* ---------- Rhythmus in den Einstellungen ---------- */
  await go('#/einstellungen');
  const rows = await p.$$eval('[data-a="rhythmSet"]', els => [...new Set(els.map(e => e.dataset.k))]);
  ok('Rhythmus-Bereich mit passenden Aufgaben', ['win', 'mop', 'bed', 'fridge', 'oven', 'deep'].every(k => rows.includes(k)), rows.join(','));
  ok('Aktueller Rhythmus markiert (Fenster monatlich)', await p.$eval('[data-a="rhythmSet"][data-k="win"][data-v="monthly"]', e => e.classList.contains('on')));
  await p.$eval('[data-a="rhythmSet"][data-k="win"][data-v="quarterly"]', e => e.click()); await sleep(200);
  let st = await S(); let win = st.tasks.find(t => t.title === 'Fenster putzen');
  ok('Fenster jetzt vierteljährlich', win.recur.type === 'quarterly' && win.due >= await p.evaluate(() => today()), JSON.stringify(win.recur) + ' ' + win.due);
  await p.$eval('[data-a="rhythmSet"][data-k="win"][data-v="w2"]', e => e.click()); await sleep(200);
  st = await S(); win = st.tasks.find(t => t.title === 'Fenster putzen');
  ok('Fenster alle 2 Wochen', win.recur.type === 'weekly' && win.recur.interval === 2 && new Date(win.due + 'T12:00').getDay() === win.recur.weekday, JSON.stringify(win.recur));
  const beforeUndo = JSON.stringify(win.recur);
  await p.$eval('#toastBtn', e => e.click()); await sleep(200);
  st = await S(); win = st.tasks.find(t => t.title === 'Fenster putzen');
  ok('Rückgängig stellt vorherigen Rhythmus her', win.recur.type === 'quarterly', JSON.stringify(win.recur) + ' (war ' + beforeUndo + ')');
  await p.$eval('[data-a="rhythmSet"][data-k="deep"][data-v="yearly"]', e => e.click()); await sleep(200);
  st = await S();
  ok('Grundreinigung jährlich', st.tasks.filter(t => /^Grundreinigung/.test(t.title)).every(t => t.recur.type === 'yearly'));
  await p.evaluate(() => { const t = state.tasks.find(t => t.title === 'Bettwäsche wechseln'); t.recur = { type: 'weekly', weekday: 2, interval: 3 }; save(); render(); }); await sleep(150);
  ok('Eigener Rhythmus wird angezeigt', /Alle 3 Wochen/.test(await p.$eval('#main', e => e.textContent)) && !(await p.$('[data-a="rhythmSet"][data-k="bed"].on')));
  await p.screenshot({ path: ENV.OUT + '/alltag_rhythmus.png', fullPage: true });

  /* ---------- Gestern erledigt ---------- */
  await go('#/heute');
  const tid = await p.$eval('#focusList .task', e => e.dataset.id);
  await p.evaluate(id => taskMenu(id), tid); await sleep(300);
  ok('Menü bietet „Gestern erledigt“', !!(await p.$('#sheet [data-a="completeYesterday"]')));
  await p.$eval('#sheet [data-a="completeYesterday"]', e => e.click()); await sleep(300);
  st = await S(); const T = await p.evaluate(() => today()); const Y = await p.evaluate(() => addDays(today(), -1));
  const t1 = st.tasks.find(t => t.id === tid); const log1 = st.log.find(l => l.taskId === tid);
  ok('Verlauf mit Datum von gestern', log1 && log1.date === Y);
  ok('Nächster Termin liegt nach heute', t1.due > T, t1.due);
  ok('Heute nicht mehr im Fokus', !(await p.$(`#focusList .task[data-id="${tid}"]`)));
  await p.$eval('#toastBtn', e => e.click()); await sleep(200);
  st = await S();
  ok('Rückgängig', st.tasks.find(t => t.id === tid).due === T && !st.log.some(l => l.taskId === tid));
  const dailyId = await p.evaluate(() => state.tasks.find(t => t.recur.type === 'daily').id);
  await p.evaluate(id => taskMenu(id), dailyId); await sleep(250);
  ok('Bei täglichen Aufgaben kein „Gestern erledigt“', !(await p.$('#sheet [data-a="completeYesterday"]')));
  await p.evaluate(() => closeSheet()); await sleep(350);

  /* ---------- Wischen ---------- */
  ok('Hinweis zum Wischen sichtbar', !!(await p.$('.swipe-hint')));
  const swipeOn = async (id, dx) => {
    await p.$eval(`#focusList .task[data-id="${id}"]`, e => e.scrollIntoView({ block: 'center' })); await sleep(150);
    const box = await (await p.$(`#focusList .task[data-id="${id}"] .task-body`)).boundingBox();
    const y = box.y + box.height / 2, x = box.x + box.width / 2 - (dx > 0 ? 60 : -60);
    await p.touchscreen.touchStart(x, y);
    for (let i = 1; i <= 8; i++) await p.touchscreen.touchMove(x + dx * i / 8, y);
    await p.touchscreen.touchEnd();
  };
  const ids = await p.$$eval('#focusList .task', els => els.map(e => e.dataset.id));
  await swipeOn(ids[0], 150); await sleep(1000);
  st = await S();
  ok('Nach rechts wischen erledigt', st.log.some(l => l.taskId === ids[0] && l.type === 'done'));
  ok('Kein Menü nach dem Wischen geöffnet', !(await p.evaluate(() => document.querySelector('#sheet').classList.contains('open'))));
  ok('Hinweis verschwindet nach dem ersten Wischen', !(await p.$('.swipe-hint')) && st.meta.swiped === true);
  const ids2 = await p.$$eval('#focusList .task', els => els.map(e => e.dataset.id));
  await swipeOn(ids2[0], -150); await sleep(500);
  st = await S();
  ok('Nach links wischen verschiebt auf morgen', st.tasks.find(t => t.id === ids2[0]).due === await p.evaluate(() => addDays(today(), 1)) || st.log.some(l => l.taskId === ids2[0] && l.type === 'postponed'));
  const ids3 = await p.$$eval('#focusList .task', els => els.map(e => e.dataset.id));
  await swipeOn(ids3[0], 50); await sleep(400);
  st = await S();
  ok('Kurzes Wischen löst nichts aus', !st.log.some(l => l.taskId === ids3[0]) && await p.$eval(`#focusList .task[data-id="${ids3[0]}"]`, e => !e.classList.contains('sw-right') && getComputedStyle(e).getPropertyValue('--dx').trim() === '0px'));
  // Senkrecht scrollen löst nichts aus
  await p.$eval(`#focusList .task[data-id="${ids3[0]}"]`, e => e.scrollIntoView({ block: 'center' })); await sleep(150);
  const box = await (await p.$(`#focusList .task[data-id="${ids3[0]}"] .task-body`)).boundingBox();
  await p.touchscreen.touchStart(box.x + 40, box.y + 10); for (let i = 1; i <= 6; i++) await p.touchscreen.touchMove(box.x + 45, box.y + 10 + i * 25); await p.touchscreen.touchEnd(); await sleep(300);
  st = await S();
  ok('Senkrechtes Wischen (Scrollen) löst nichts aus', !st.log.some(l => l.taskId === ids3[0]));
  // Routine wischen
  const rswipe = async (id, dx) => {
    await p.$eval(`#routineList .r-item[data-id="${id}"]`, e => e.scrollIntoView({ block: 'center' })); await sleep(150);
    const bx = await (await p.$(`#routineList .r-item[data-id="${id}"] .r-title`)).boundingBox();
    const x = bx.x + bx.width / 2 - (dx > 0 ? 60 : -60), y = bx.y + bx.height / 2;
    await p.touchscreen.touchStart(x, y); for (let i = 1; i <= 8; i++) await p.touchscreen.touchMove(x + dx * i / 8, y + i); await p.touchscreen.touchEnd();
  };
  const rids = await p.$$eval('#routineList .r-item[data-id]', els => els.map(e => e.dataset.id));
  await rswipe(rids[0], 140); await sleep(800);
  st = await S();
  ok('Routine: nach rechts wischen erledigt', st.log.some(l => l.taskId === rids[0] && l.type === 'done') && await p.$$eval('#routineList .r-item.is-done', els => els.length) >= 1);
  await rswipe(rids[1], -140); await sleep(500);
  st = await S();
  ok('Routine: nach links heute auslassen', st.tasks.find(t => t.id === rids[1]).due === await p.evaluate(() => addDays(today(), 1)) && !(await p.$(`#routineList .r-item[data-id="${rids[1]}"]`)));
  ok('Routine: kein Menü nach dem Wischen', !(await p.evaluate(() => document.querySelector('#sheet').classList.contains('open'))));
  // Antippen öffnet weiterhin das Menü
  await p.$eval(`#focusList .task[data-id="${ids3[0]}"] .task-body`, e => e.click()); await sleep(300);
  ok('Antippen öffnet weiter das Menü', await p.evaluate(() => document.querySelector('#sheet').classList.contains('open')));
  /* ---------- Waschtage ---------- */
  await p.evaluate(() => { closeSheet(); state.tasks = state.tasks.filter(t => !/waschtag/i.test(t.title)); state.tasks.push({ id: 'w1', title: 'Waschtag', roomId: null, minutes: 15, minVersion: 'x', priority: 2, recur: { type: 'weekly', weekday: 6, interval: 1 }, due: today(), notes: '', products: [], applianceIds: [] }, { id: 'w2', title: 'Zweiter Waschtag', roomId: null, minutes: 15, minVersion: 'x', priority: 2, recur: { type: 'weekly', weekday: 2, interval: 1 }, due: today(), notes: '', products: [], applianceIds: [] }); save(); location.hash = '#/haushalt/waesche'; }); await sleep(400);
  const on0 = await p.$$eval('[data-a="washDay"].on', els => els.map(e => e.dataset.d).join(','));
  ok('Waschtage zeigen bestehende Tage (Di, Sa)', on0 === '2,6', on0);
  await p.$eval('[data-a="washDay"][data-d="1"]', e => e.click()); await sleep(200);
  let ws = await p.evaluate(() => state.tasks.filter(t => /waschtag/i.test(t.title)).map(t => ({ id: t.id, title: t.title, days: t.recur.days, wd: t.recur.weekday, due: t.due })));
  ok('Montag dazu: eine Aufgabe für Mo, Di, Sa', ws.length === 1 && ws[0].id === 'w1' && JSON.stringify(ws[0].days) === '[1,2,6]', JSON.stringify(ws));
  ok('Nächster Termin auf einem Waschtag', [1, 2, 6].includes(new Date(ws[0].due + 'T12:00').getDay()));
  for (const d of ['2', '6']) { await p.$eval(`[data-a="washDay"][data-d="${d}"]`, e => e.click()); await sleep(150); }
  ws = await p.evaluate(() => state.tasks.filter(t => /waschtag/i.test(t.title)).map(t => ({ days: t.recur.days, wd: t.recur.weekday })));
  ok('Nur noch Montag', ws.length === 1 && ws[0].wd === 1 && !ws[0].days, JSON.stringify(ws));
  await p.$eval('[data-a="washDay"][data-d="1"]', e => e.click()); await sleep(150);
  ok('Alle abgewählt: kein Waschtag mehr', await p.evaluate(() => !state.tasks.some(t => /waschtag/i.test(t.title))));
  await p.$eval('#toastBtn', e => e.click()); await sleep(200);
  ok('Rückgängig bringt Montag zurück', await p.evaluate(() => state.tasks.filter(t => /waschtag/i.test(t.title)).length === 1));
  await p.evaluate(() => { state.tasks = state.tasks.filter(t => !/waschtag/i.test(t.title)); save(); render(); }); await sleep(150);
  ok('Ohne Waschtag: Hinweis', /Noch kein fester Waschtag/.test(await p.$eval('.wash-days', e => e.textContent)));
  await p.$eval('[data-a="washDay"][data-d="4"]', e => e.click()); await sleep(200);
  const nw = await p.evaluate(() => state.tasks.find(t => t.title === 'Waschtag'));
  ok('Neuer Waschtag am Donnerstag angelegt', nw && nw.recur.weekday === 4 && nw.minutes === 15 && nw.minVersion.length > 0);
  ok('Sonntag bei freiem Sonntag nicht wählbar', !(await p.$('[data-a="washDay"][data-d="0"]')));
  await p.screenshot({ path: ENV.OUT + '/waschtage.png' });
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
