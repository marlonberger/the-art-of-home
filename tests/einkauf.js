const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const OUT = ENV.OUT;
const results = []; const errors = [];
const ok = (n, c, i = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errors.push(m.text()); });
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(ENV.URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => { localStorage.clear(); const s = defaults(); s.rooms = [{ id: 'r1', name: 'Küche' }]; s.inventory = [{ id: 'i1', name: 'Spülmittel', category: 'Küche', kind: 'consumable', qty: 1, min: 1, unit: 'Flasche' }]; localStorage.setItem('artofhome.v1', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle0' });
  const exp = { 'Äpfel': 'obst', 'Tomaten': 'obst', 'Tomatenmark': 'vorrat', 'Kartoffelchips': 'vorrat', 'Reis': 'vorrat', 'Eis': 'tk', 'TK Spinat': 'tk', 'Pizza': 'tk', 'Orangensaft': 'getraenke', 'Mineralwasser': 'getraenke', 'Milch': 'kuehl', 'Eier': 'kuehl', 'Butter': 'kuehl', 'Gouda Käse': 'kuehl',
    'Hackfleisch': 'fleisch', 'Lachs': 'fleisch', 'Brot': 'brot', 'Brötchen': 'brot', 'Spülmittel': 'drogerie', 'Klopapier': 'drogerie', 'Zahnpasta': 'drogerie', 'Katzenfutter': 'drogerie', 'Kaffee': 'vorrat', 'Tee': 'vorrat', 'Nudeln': 'vorrat', 'Olivenöl': 'vorrat', 'Salz': 'vorrat', 'Bier': 'getraenke', 'Geschenkpapier': 'misc', 'Steaks': 'fleisch', 'Zwiebeln': 'obst', 'Joghurt': 'kuehl' };
  const got = await p.evaluate(names => Object.fromEntries(names.map(n => [n, groceryCat(n)])), Object.keys(exp));
  const wrong = Object.keys(exp).filter(k => got[k] !== exp[k]).map(k => `${k}: ${got[k]} statt ${exp[k]}`);
  ok(`Kategorien erkannt (${Object.keys(exp).length - wrong.length}/${Object.keys(exp).length})`, wrong.length === 0, wrong.join('; '));
  // Liste befüllen über Diktat
  await p.evaluate(() => { location.hash = '#/haushalt/lebensmittel'; }); await sleep(300);
  await p.evaluate(() => { addShoppingItems(parseShopping('Zwei Liter Milch, Brot, Äpfel, Spülmittel, Hackfleisch, Nudeln, Mineralwasser, TK Spinat und Klopapier')); }); await sleep(200);
  const heads = await p.$$eval('.g-cat-head span:first-child', els => els.map(e => e.textContent));
  ok('Kategorien in Laufreihenfolge', JSON.stringify(heads) === JSON.stringify(['Obst & Gemüse', 'Brot & Backwaren', 'Kühlregal', 'Fleisch & Fisch', 'Vorrat & Konserven', 'Tiefkühl', 'Getränke', 'Drogerie & Haushalt']), heads.join(' → '));
  await p.screenshot({ path: `${OUT}/g_list.png`, fullPage: true });
  // Teilen
  await p.evaluate(() => { window.__shared = []; navigator.share = d => { window.__shared.push(d.text); return Promise.resolve(); }; });
  await p.$eval('[data-a="grocShare"]', e => e.click()); await sleep(200);
  const txt = await p.evaluate(() => window.__shared[0] || '');
  ok('Teilen: Text nach Kategorien', /Einkaufsliste/.test(txt) && /Kühlregal\n– Milch \(2 Liter\)/.test(txt), txt.slice(0, 120).replace(/\n/g, ' / '));
  // Einkaufsmodus
  await p.evaluate(() => { window.__wl = 0; Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request: () => { window.__wl++; return Promise.resolve({ addEventListener() {}, release: () => Promise.resolve() }); } } }); });
  await p.$eval('[data-a="shopStart"]', e => e.click()); await sleep(300);
  ok('Einkaufsmodus startet', !!(await p.$('.shop-head')) && /0 von 9/.test(await p.$eval('.shop-head', e => e.textContent)));
  ok('Bildschirm bleibt an (Wake Lock)', await p.evaluate(() => window.__wl) === 1);
  ok('Reiter ausgeblendet im Laden', !(await p.$('.seg-fit')));
  const milkId = await p.evaluate(() => state.groceries.list.find(g => g.name === 'Milch').id);
  const spId = await p.evaluate(() => state.groceries.list.find(g => g.name === 'Spülmittel').id);
  await p.$eval(`input[data-id="${milkId}"]`, e => e.click()); await sleep(150);
  await p.$eval(`input[data-id="${spId}"]`, e => e.click()); await sleep(150);
  ok('Fortschritt 2 von 9', /2 von 9/.test(await p.$eval('.shop-head', e => e.textContent)));
  ok('Vorrat beim Abhaken erhöht (Spülmittel 1 → 2)', await p.evaluate(() => state.inventory[0].qty === 2));
  await p.screenshot({ path: `${OUT}/g_shop.png`, fullPage: true });
  await p.type('form[data-f="grocAdd"] input[name="name"]', 'Bananen'); await p.$eval('form[data-f="grocAdd"]', f => f.requestSubmit()); await sleep(200);
  ok('Im Laden etwas Vergessenes ergänzen', /2 von 10/.test(await p.$eval('.shop-head', e => e.textContent)));
  await p.$eval('[data-a="shopDone"]', e => e.click()); await sleep(250);
  let st = await p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')).groceries);
  ok('Fertig entfernt Abgehaktes', st.list.length === 8 && !st.list.some(g => g.name === 'Milch'));
  ok('Zuletzt gekauft gefüllt', st.recent.some(r => r.name === 'Milch') && st.recent.some(r => r.name === 'Spülmittel'));
  ok('Einkaufsmodus beendet', !(await p.$('.shop-head')) && await p.evaluate(() => !ui.shopMode));
  // Zuletzt gekauft wieder hinzufügen
  await p.$eval('[data-a="grocRecent"][data-name="Milch"]', e => e.click()); await sleep(200);
  st = await p.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')).groceries);
  ok('Ein Tipp setzt Milch wieder drauf (Kategorie Kühlregal)', st.list.some(g => g.name === 'Milch' && g.cat === 'kuehl'));
  ok('Chip verschwindet, solange Milch auf der Liste steht', !(await p.$('[data-a="grocRecent"][data-name="Milch"]')));
  // Kategorie ändern und merken
  const gpId = await p.evaluate(() => { addToShopping('Geschenkpapier'); save(); render(); return state.groceries.list.find(g => g.name === 'Geschenkpapier').id; }); await sleep(150);
  await p.$eval(`[data-a="grocEdit"][data-id="${gpId}"]`, e => e.click()); await sleep(300);
  await p.screenshot({ path: `${OUT}/g_edit.png` });
  await p.$eval('#sheet input[name="cat"][value="drogerie"]', e => e.click());
  await p.$eval('#sheet form[data-f="grocEdit"]', f => f.requestSubmit()); await sleep(250);
  ok('Kategorie geändert', await p.evaluate(id => state.groceries.list.find(g => g.id === id).cat === 'drogerie', gpId));
  ok('Kategorie gelernt', await p.evaluate(() => groceryCat('geschenkpapier') === 'drogerie'));
  // Rückwärtskompatibel: alte Einträge ohne Kategorie
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('artofhome.v1')); s.groceries = { list: [{ id: 'old', name: 'Joghurt', qty: '', done: false }], stock: [] }; localStorage.setItem('artofhome.v1', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle0' }); await p.evaluate(() => { location.hash = '#/haushalt/lebensmittel'; }); await sleep(300);
  ok('Alte Einträge ohne Kategorie werden einsortiert', /Kühlregal/.test(await p.$eval('.g-cat-head', e => e.textContent)));
  await p.evaluate(() => { state.settings.theme = 'dark'; applyTheme(); addShoppingItems(parseShopping('Äpfel, Brot, Käse, Kaffee und Spülmittel')); }); await sleep(200);
  await p.screenshot({ path: `${OUT}/g_list_dark.png`, fullPage: true });
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
