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
  const cases = {
    'Zwei Liter Milch, Brot, sechs Eier und Spülmittel': 'Milch (2 Liter) | Brot | Eier (6) | Spülmittel',
    'Ich brauche noch Butter und wir haben keine Milch mehr': 'Butter | Milch',
    'eine Packung Kaffee, 500 Gramm Hackfleisch und 2 Dosen Tomaten': 'Kaffee (1 Packung) | Hackfleisch (500 g) | Tomaten (2 Dosen)',
    'Futter für die Katze': 'Futter für die Katze',
    'Tomaten oder Paprika, Klopapier bitte': 'Tomaten / Paprika | Klopapier',
    'Äpfel kaufen. Bananen holen!': 'Äpfel | Bananen',
    '500g Mehl, 2x Butter, 1,5 l Wasser': 'Mehl (500 g) | Butter (2) | Wasser (1,5 Liter)',
    'ein Brot': 'Brot',
    'Salz und Pfeffer': 'Salz | Pfeffer',
    'Ich brauche Dinkeltoast Äpfel Bananen Proteinwraps': 'Dinkeltoast | Äpfel | Bananen | Proteinwraps',
    'Ich brauche Dinkel Toast. Doch Bananen Äpfel Tomaten Gurken Protein Wraps': 'Dinkeltoast | Bananen | Äpfel | Tomaten | Gurken | Proteinwraps',
    'Hafer Milch Kidney Bohnen Klopapier': 'Hafermilch | Kidneybohnen | Klopapier',
    'zwei Liter Milch drei Bananen ein Brot': 'Milch (2 Liter) | Bananen (3) | Brot',
    'Wir brauchen noch Milch Eier Butter und Käse': 'Milch | Eier | Butter | Käse',
    'frische Milch': 'Frische Milch',
    'Geschenkpapier Kerzen': 'Geschenkpapier | Kerzen',
    'TK Spinat Pommes Brot': 'TK Spinat | Pommes | Brot'
  };
  for (const [inp, exp] of Object.entries(cases)) {
    const got = await p.evaluate(t => parseShopping(t).map(x => x.name + (x.qty ? ` (${x.qty})` : '')).join(' | '), inp);
    ok(`„${inp}“`, got === exp, got);
  }
  // Oberfläche
  await p.evaluate(() => { localStorage.clear(); const s = defaults(); s.rooms = [{ id: 'r1', name: 'Küche' }]; s.groceries.list = [{ id: 'g0', name: 'Brot', qty: '', done: false }]; localStorage.setItem('artofhome.v1', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle0' });
  await p.evaluate(() => { location.hash = '#/haushalt/lebensmittel'; }); await sleep(300);
  ok('Einzeln eintragen bleibt', !!(await p.$('form[data-f="grocAdd"] input[name="name"]')) && !!(await p.$('form[data-f="grocAdd"] input[name="qty"]')));
  await p.type('form[data-f="grocAdd"] input[name="name"]', 'Joghurt'); await p.type('form[data-f="grocAdd"] input[name="qty"]', '4 Becher');
  await p.$eval('form[data-f="grocAdd"]', f => f.requestSubmit()); await sleep(250);
  let st = await p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')).groceries.list);
  ok('Einzelner Artikel mit Menge', st.some(g => g.name === 'Joghurt' && g.qty === '4 Becher'));
  await p.type('form[data-f="grocAdd"] input[name="name"]', 'Gurke, Zwiebeln, Brot');
  await p.$eval('form[data-f="grocAdd"]', f => f.requestSubmit()); await sleep(250);
  st = await p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')).groceries.list);
  ok('Komma im Feld: mehrere Artikel', st.some(g => g.name === 'Gurke') && st.some(g => g.name === 'Zwiebeln') && st.filter(g => g.name === 'Brot').length === 1);
  ok('Hinweis auf Doppeltes', /Brot war schon drauf/.test(await p.$eval('#toastMsg', e => e.textContent)), await p.$eval('#toastMsg', e => e.textContent));
  // Diktier-Feld
  await p.evaluate(() => { window.SpeechRecognition = undefined; window.webkitSpeechRecognition = undefined; });
  await p.$eval('[data-a="grocDictate"]', e => e.click()); await sleep(250);
  ok('„Mehrere einsprechen“ öffnet Feld', !!(await p.$('#gl-text')));
  await p.screenshot({ path: (ENV.OUT + '/shop.png'), fullPage: false });
  await p.type('#gl-text', 'Zwei Liter Milch, Käse und eine Packung Nudeln');
  await p.$eval('form[data-f="grocParse"]', f => f.requestSubmit()); await sleep(250);
  st = await p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')).groceries.list);
  ok('Diktat landet auf der Liste', st.some(g => g.name === 'Milch' && g.qty === '2 Liter') && st.some(g => g.name === 'Käse') && st.some(g => g.name === 'Nudeln' && g.qty === '1 Packung'));
  ok('Feld schließt nach dem Übernehmen', !(await p.$('#gl-text')));
  const n = st.length;
  await p.$eval('#toastBtn', e => e.click()); await sleep(250);
  st = await p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')).groceries.list);
  ok('Rückgängig entfernt die diktierten Artikel', st.length === n - 3 && !st.some(g => g.name === 'Käse'));
  // Spracherkennung simuliert
  await p.evaluate(() => {
    window.SpeechRecognition = undefined; let n1 = 0; window.webkitSpeechRecognition = function () { const r = this; r.start = () => setTimeout(() => { if (!n1++) r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'Wir brauchen noch Kaffee und sechs Eier' }], { isFinal: true })] }); r.onend(); }, 50); r.stop = () => {}; };
  });
  await p.evaluate(() => render()); await sleep(100);
  await p.$eval('[data-a="grocDictate"]', e => e.click()); await sleep(5000);
  st = await p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')).groceries.list);
  ok('Sprechen: erkennt und trägt direkt ein', st.some(g => g.name === 'Kaffee') && st.some(g => g.name === 'Eier' && g.qty === '6'), st.map(g => g.name + ':' + g.qty).join(', '));
  // Wäsche-Mikrofon funktioniert weiterhin
  await p.evaluate(() => { location.hash = '#/haushalt/waesche'; window.SpeechRecognition = undefined; let n2 = 0; window.webkitSpeechRecognition = function () { const r = this; r.start = () => setTimeout(() => { if (!n2++) r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: 'Bettwäsche und Handtücher' }], { isFinal: true })] }); r.onend(); }, 50); r.stop = () => {}; }; }); await sleep(300);
  await p.evaluate(() => render()); await sleep(100);
  await p.$eval('[data-a="laundryMic"]', e => e.click()); await sleep(5000);
  ok('Wäsche-Diktat unverändert', await p.evaluate(() => (ui.laundryDraft || []).length === 2));
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})();
