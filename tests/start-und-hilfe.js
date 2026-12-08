const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const OUT = ENV.OUT;
const URL = ENV.URL;
const IOS_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const AND_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
const results = []; const errors = [];
const ok = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? '  — ' + info : ''}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function newPage(browser, { ua, standalone = false, mocks = true } = {}) {
  const page = await browser.newPage();
  page.on('pageerror', e => { if (!/Testfehler|Absichtlich/.test(e.message)) errors.push('pageerror: ' + e.message); });
  page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|Testfehler|Absichtlich|JSHandle@error/.test(m.text())) errors.push('console: ' + m.text()); });
  if (ua) await page.setUserAgent(ua);
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await page.evaluateOnNewDocument((standalone, mocks) => {
    if (standalone) Object.defineProperty(navigator, 'standalone', { value: true });
    if (mocks) {
      window.__shared = []; window.__persist = 0;
      navigator.share = d => { window.__shared.push(d); return Promise.resolve(); };
      navigator.canShare = d => !!d;
      if (navigator.storage) { navigator.storage.persisted = () => Promise.resolve(false); navigator.storage.persist = () => { window.__persist++; return Promise.resolve(true); }; }
    }
  }, standalone, mocks);
  return page;
}
const click = async (page, sel) => { await page.$eval(sel, el => el.click()); await sleep(220); };
const has = (page, sel) => page.$(sel).then(Boolean);
const S = page => page.evaluate(() => JSON.parse(localStorage.getItem('artofhome.v1')));

(async () => {
  const browser = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });

  /* ---------- iPhone im Safari-Tab ---------- */
  let p = await newPage(browser, { ua: IOS_UA });
  await p.goto(URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' });
  const wTxt = await p.$eval('#installHint', el => el.textContent).catch(() => '');
  ok('iPhone: Willkommen zeigt Home-Bildschirm-Tipp', /Zum Home-Bildschirm/.test(wTxt) && /eigenen Speicher/.test(wTxt));
  ok('iPhone: Willkommens-Tipp ohne Später/Backup-Knöpfe', !(await has(p, '#installHint [data-a="snoozeInstall"]')) && !(await has(p, '#installHint [data-a="copyBackupQuick"]')));
  await p.screenshot({ path: `${OUT}/n_ios_welcome.png`, fullPage: true });
  ok('App meldet sich bereit', await p.evaluate(() => window.__aohReady === true));
  await click(p, '[data-a="onbEmpty"]'); await sleep(300);
  ok('iPhone: Heute zeigt Installations-Hinweis', await has(p, '#installHint [data-a="copyBackupQuick"]'));
  ok('Dauerhafte Speicherung wird angefragt', await p.evaluate(() => window.__persist) >= 1);
  await p.screenshot({ path: `${OUT}/n_ios_today.png`, fullPage: false });
  // Backup kopieren
  await p.evaluate(() => { window.__clip = null; navigator.clipboard.writeText = t => { window.__clip = t; return Promise.resolve(); }; });
  await click(p, '[data-a="copyBackupQuick"]');
  const clip = await p.evaluate(() => window.__clip);
  ok('Backup kopieren legt gültiges JSON ab', !!clip && Array.isArray(JSON.parse(clip).tasks));
  ok('Backup kopieren merkt Sicherungsdatum', !!(await S(p)).meta.lastBackup);
  await click(p, '[data-a="snoozeInstall"]');
  ok('Später blendet Hinweis aus', !(await has(p, '#installHint')));
  ok('Später merkt sich 3 Tage', (await S(p)).meta.installSnooze > (await S(p)).meta.created);
  // Backup-Erinnerung
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('artofhome.v1')); const d = new Date(); d.setDate(d.getDate() - 20); const ds = d.toISOString().slice(0, 10); s.meta.created = ds; delete s.meta.lastBackup; localStorage.setItem('artofhome.v1', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle0' });
  const bTxt = await p.$eval('#backupHint', el => el.textContent).catch(() => '');
  ok('Backup-Erinnerung nach 14 Tagen ohne Sicherung', /noch keine Sicherung/.test(bTxt), bTxt.slice(0, 80));
  await p.screenshot({ path: `${OUT}/n_backup_hint.png`, fullPage: false });
  await click(p, '#backupHint [data-a="exportFile"]'); await sleep(200);
  const sh = await p.evaluate(() => window.__shared.map(d => d.files ? d.files.map(f => f.name + '|' + f.type) : d.text));
  ok('Jetzt sichern teilt eine JSON-Datei', sh.length === 1 && /art-of-home-backup-\d{4}-\d{2}-\d{2}\.json\|application\/json/.test(sh[0]), JSON.stringify(sh));
  ok('Nach Sicherung verschwindet Erinnerung', !(await has(p, '#backupHint')) && !!(await S(p)).meta.lastBackup);
  // Erinnerung kommt nach 14 Tagen wieder, Später verschiebt 7 Tage
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('artofhome.v1')); const d = new Date(); d.setDate(d.getDate() - 15); s.meta.lastBackup = d.toISOString().slice(0, 10); localStorage.setItem('artofhome.v1', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle0' });
  const bTxt2 = await p.$eval('#backupHint', el => el.textContent).catch(() => '');
  ok('Erinnerung nennt Tage seit letzter Sicherung', /15 Tage her/.test(bTxt2), bTxt2.slice(0, 90));
  await click(p, '[data-a="snoozeBackup"]');
  ok('Später verschiebt Backup-Erinnerung', !(await has(p, '#backupHint')));
  // Abbruch im Teilen-Menü zählt nicht als Sicherung
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('artofhome.v1')); delete s.meta.lastBackup; localStorage.setItem('artofhome.v1', JSON.stringify(s)); });
  await p.reload({ waitUntil: 'networkidle0' });
  await p.evaluate(() => { navigator.share = () => Promise.reject(Object.assign(new Error('abgebrochen'), { name: 'AbortError' })); });
  await p.evaluate(() => { location.hash = '#/einstellungen'; }); await sleep(250);
  await click(p, '[data-a="exportFile"]'); await sleep(200);
  ok('Abgebrochenes Teilen setzt kein Sicherungsdatum', !(await S(p)).meta.lastBackup);
  ok('Einstellungen zeigen Version', /Version \d+/.test(await p.$eval('#main', el => el.textContent)));

  /* ---------- Feedback ---------- */
  await p.evaluate(() => { window.__shared = []; navigator.share = d => { window.__shared.push(d); return Promise.resolve(); }; });
  await p.evaluate(() => { location.hash = '#/mehr'; }); await sleep(250);
  ok('Mehr enthält Feedback geben', await has(p, '.more-list [data-a="feedback"]'));
  await click(p, '.more-list [data-a="feedback"]'); await sleep(300);
  ok('Feedback-Sheet öffnet', await has(p, '#sheet form[data-f="feedback"]'));
  await p.screenshot({ path: `${OUT}/n_feedback.png`, fullPage: false });
  await p.$eval('#sheet form[data-f="feedback"]', f => f.requestSubmit()); await sleep(200);
  ok('Leeres Feedback wird abgelehnt', /Schreib kurz/.test(await p.$eval('[data-err="text"]', el => el.textContent)));
  await p.type('#fb-text', 'Der Kalender ist super, die Wäsche-Liste verwirrt mich.');
  await p.$eval('#sheet form[data-f="feedback"]', f => f.requestSubmit()); await sleep(300);
  const fb = await p.evaluate(() => window.__shared[0] && window.__shared[0].text) || '';
  ok('Feedback wird geteilt', /Wäsche-Liste verwirrt/.test(fb));
  ok('Feedback enthält technische Infos', /Version: \d+/.test(fb) && /Als App installiert: nein/.test(fb) && /iPhone/.test(fb));
  const st = await S(p);
  ok('Feedback enthält keine Haushaltsdaten', !st.tasks.some(t => fb.includes(t.title)) && !fb.includes('"tasks"'));
  ok('Sheet schließt nach dem Senden', !(await p.evaluate(() => document.querySelector('#sheet').classList.contains('show'))));
  // ohne technische Infos
  await click(p, '.more-list [data-a="feedback"]'); await sleep(300);
  await p.type('#fb-text', 'Nur Text');
  await p.$eval('#sheet input[name="diag"]', el => el.click());
  await p.$eval('#sheet form[data-f="feedback"]', f => f.requestSubmit()); await sleep(300);
  const fb2 = await p.evaluate(() => window.__shared[1] && window.__shared[1].text) || '';
  ok('Feedback ohne technische Infos', /Nur Text/.test(fb2) && !/Version:/.test(fb2));
  // Fallback Zwischenablage, wenn kein Teilen
  await p.evaluate(() => { navigator.share = undefined; window.__clip = null; navigator.clipboard.writeText = t => { window.__clip = t; return Promise.resolve(); }; });
  await click(p, '.more-list [data-a="feedback"]'); await sleep(300);
  await p.type('#fb-text', 'Kopieren bitte');
  await p.$eval('#sheet form[data-f="feedback"]', f => f.requestSubmit()); await sleep(300);
  ok('Ohne Teilen-Menü wird kopiert', /Kopieren bitte/.test(await p.evaluate(() => window.__clip) || '') && /Kopiert/.test(await p.$eval('#toastMsg', el => el.textContent)));

  /* ---------- Fehler zur Laufzeit ---------- */
  await p.evaluate(() => { navigator.share = d => { window.__shared.push(d); return Promise.resolve(); }; const sc = document.createElement('script'); sc.textContent = "setTimeout(function () { throw new Error('Testfehler zur Laufzeit'); }, 0);"; document.body.appendChild(sc); }); await sleep(300);
  ok('Laufzeitfehler zeigt Hinweis mit Melden', /schiefgelaufen/.test(await p.$eval('#toastMsg', el => el.textContent)) && await p.$eval('#toastBtn', el => !el.classList.contains('hidden') && el.textContent === 'Melden'));
  await click(p, '#toastBtn'); await sleep(300);
  ok('Melden öffnet Feedback', await has(p, '#sheet form[data-f="feedback"]'));
  await p.type('#fb-text', 'Absturz');
  await p.$eval('#sheet form[data-f="feedback"]', f => f.requestSubmit()); await sleep(300);
  const fb3 = await p.evaluate(() => window.__shared[window.__shared.length - 1].text);
  ok('Fehlerbericht enthält den Fehler', /Testfehler zur Laufzeit/.test(fb3));
  // Fehler in einer Aktion
  await p.evaluate(() => { actions.__boom = () => { throw new Error('Absichtlich in Aktion'); }; const b = document.createElement('button'); b.dataset.a = '__boom'; b.id = 'boom'; document.body.appendChild(b); });
  await click(p, '#boom');
  ok('Fehler in Aktion: Toast mit Melden', await p.$eval('#toastBtn', el => el.textContent === 'Melden') && await p.evaluate(() => window.__aohErrors.some(e => /Absichtlich in Aktion/.test(e.msg))));
  // Fehler in einer Ansicht
  await p.evaluate(() => { window.__origSettings = viewSettings; });
  await p.evaluate(() => { state.settings = null; location.hash = '#/einstellungen'; }); await sleep(300);
  ok('Kaputte Ansicht zeigt Fehler melden', await has(p, '#main [data-a="feedback"]') && /schiefgelaufen/.test(await p.$eval('#main', el => el.textContent)));
  await p.close();

  /* ---------- Absturz beim Start ---------- */
  p = await newPage(browser, { ua: IOS_UA });
  await p.goto(URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => localStorage.setItem('artofhome.v1', JSON.stringify({ tasks: [], rooms: [], settings: { theme: 'auto' }, meta: { created: '2026-11-01' } })));
  await p.evaluateOnNewDocument(() => { window.matchMedia = () => { throw new Error('Absichtlich beim Start'); }; });
  await p.reload({ waitUntil: 'networkidle0' }); await sleep(600);
  const fatal = await p.$eval('#aohFatal', el => el.textContent).catch(() => '');
  ok('Startfehler zeigt Notfall-Seite', /Da ist etwas schiefgelaufen/.test(fatal) && /Absichtlich beim Start/.test(fatal));
  await p.screenshot({ path: `${OUT}/n_fatal.png`, fullPage: false });
  await click(p, '#aohData'); await sleep(200);
  const fd = await p.evaluate(() => window.__shared.map(d => d.text));
  ok('Notfall-Seite: Daten sichern teilt Rohdaten', fd.length === 1 && /"created":"2026-11-01"/.test(fd[0]));
  await click(p, '#aohReport'); await sleep(200);
  ok('Notfall-Seite: Fehlerbericht teilen', /Fehlerbericht/.test(await p.evaluate(() => window.__shared[1] && window.__shared[1].text)));
  await p.close();

  /* ---------- Syntaxfehler: Startschutz greift trotzdem ---------- */
  p = await newPage(browser, { ua: IOS_UA });
  await p.setBypassServiceWorker(true);
  await p.setRequestInterception(true);
  p.on('request', r => {
    if (r.url().endsWith('/index.html')) {
      const html = fs.readFileSync(require('path').join(__dirname, '..', 'index.html'), 'utf8').replace("'use strict';", "'use strict'; const kaputt = ;");
      r.respond({ status: 200, contentType: 'text/html', body: html });
    } else r.continue();
  });
  errors.length; const before = errors.length;
  await p.goto(URL, { waitUntil: 'networkidle0' }); await sleep(700);
  ok('Syntaxfehler zeigt Notfall-Seite', await has(p, '#aohFatal'));
  errors.splice(before); // erwartete Fehler entfernen
  await p.close();

  /* ---------- Installiert (Home-Bildschirm) ---------- */
  p = await newPage(browser, { ua: IOS_UA, standalone: true });
  await p.goto(URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' });
  ok('Installiert: kein Tipp beim Willkommen', !(await has(p, '#installHint')));
  await click(p, '[data-a="onbEmpty"]'); await sleep(300);
  ok('Installiert: kein Hinweis auf Heute', !(await has(p, '#installHint')));
  // Datei-Import in Einstellungen
  const st2 = await S(p); st2.settings.name = 'Importtest';
  const fpath = (ENV.OUT + '/import.json'); fs.writeFileSync(fpath, JSON.stringify(st2));
  await p.evaluate(() => { location.hash = '#/einstellungen'; }); await sleep(250);
  const inp = await p.$('form[data-f="import"] input[type="file"]');
  await inp.uploadFile(fpath); await sleep(400);
  ok('Datei wählen öffnet Import-Bestätigung', /Backup importieren\?/.test(await p.$eval('#sheet', el => el.textContent)));
  await click(p, '[data-a="confirmYes"]'); await sleep(200);
  ok('Datei-Import übernimmt Daten', (await S(p)).settings.name === 'Importtest');
  await p.screenshot({ path: `${OUT}/n_settings.png`, fullPage: true });
  await p.close();

  /* ---------- Datei-Import in der Einrichtung ---------- */
  p = await newPage(browser, { ua: IOS_UA, standalone: true });
  await p.goto(URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' });
  await click(p, '[data-a="onbShowImport"]');
  const inp2 = await p.$('form[data-f="onbImport"] input[type="file"]');
  await inp2.uploadFile(fpath); await sleep(500);
  ok('Einrichtung: Backup-Datei laden', !(await p.evaluate(() => document.body.classList.contains('onb'))) && (await S(p)).settings.name === 'Importtest');
  await p.close();

  /* ---------- Android ---------- */
  p = await newPage(browser, { ua: AND_UA });
  await p.goto(URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' });
  const aTxt = await p.$eval('#installHint', el => el.textContent).catch(() => '');
  ok('Android: Tipp nennt Browser-Menü oder Installieren', /App installieren/.test(aTxt) || /Installieren/.test(aTxt), aTxt.slice(0, 160));
  await p.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = true; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e); }); await sleep(250);
  ok('Android: Installieren-Knopf erscheint', await has(p, '#installHint [data-a="installApp"]'));
  await click(p, '#installHint [data-a="installApp"]'); await sleep(200);
  ok('Android: Installieren ruft Browser-Dialog', await p.evaluate(() => window.__prompted === true));
  await click(p, '[data-a="onbEmpty"]'); await sleep(300);
  ok('Android: kein Backup-Kopieren-Knopf (gleicher Speicher)', !(await has(p, '[data-a="copyBackupQuick"]')));
  await p.close();

  /* ---------- Desktop: kein Hinweis, Download statt Teilen ---------- */
  p = await browser.newPage();
  p.on('pageerror', e => errors.push('pageerror: ' + e.message));
  await p.setViewport({ width: 1280, height: 860 });
  await p.goto(URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => localStorage.clear()); await p.reload({ waitUntil: 'networkidle0' });
  ok('Desktop: kein Installations-Tipp', !(await has(p, '#installHint')));
  await click(p, '[data-a="onbEmpty"]'); await sleep(300);
  const cdp = await p.target().createCDPSession(); await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: (ENV.OUT + '/dl') });
  await p.evaluate(() => { location.hash = '#/einstellungen'; }); await sleep(250);
  await click(p, '[data-a="exportFile"]'); await sleep(600);
  ok('Desktop: Datei-Download setzt Sicherungsdatum', !!(await S(p)).meta.lastBackup);
  await p.close();

  await browser.close();
  console.log(results.join('\n'));
  console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.log(errors); console.error('TESTABBRUCH', e); process.exit(1); });
