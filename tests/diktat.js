const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const results = []; const errors = [];
const ok = (n, c, i = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) errors.push(m.text()); });
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  // Nachbau der iPhone-Erkennung: jede Sitzung liefert einen Satz und endet dann von selbst
  await p.evaluateOnNewDocument(() => {
    window.__script = []; window.__starts = 0;
    window.SpeechRecognition = undefined;
    window.webkitSpeechRecognition = function () {
      const r = this;
      r.start = () => {
        window.__starts++;
        const step = window.__script.shift();
        setTimeout(() => {
          if (step && step.interim) r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: step.interim }], { isFinal: false })] });
          setTimeout(() => {
            if (step && step.final) r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: step.final }], { isFinal: true })] });
            if (!step) r.onerror({ error: 'no-speech' });
            r.onend();
          }, 150);
        }, 100);
      };
      r.stop = () => {};
    };
  });
  await p.goto(ENV.URL, { waitUntil: 'networkidle0' });
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('artofhome.v1', JSON.stringify(defaults())); });
  await p.reload({ waitUntil: 'networkidle0' });
  await p.evaluate(() => { location.hash = '#/haushalt/lebensmittel'; }); await sleep(300);
  // 1) Mit Pausen sprechen, Ende durch Stille
  await p.evaluate(() => { window.__script = [{ interim: 'Ich brauche Dinkel', final: 'Ich brauche Dinkeltoast' }, { interim: 'Äpfel', final: 'Äpfel Bananen' }, { final: 'und Proteinwraps' }]; });
  await p.$eval('[data-a="grocDictate"]', e => e.click()); await sleep(250);
  ok('Knopf zeigt „Fertig“ beim Zuhören', /Fertig/.test(await p.$eval('[data-a="laundryMic"][data-ta="gl-text"]', e => e.textContent)));
  await sleep(1200);
  const live = await p.$eval('#gl-text', e => e.value).catch(() => '');
  ok('Text erscheint live, Pausen als Komma', live.startsWith('Ich brauche Dinkeltoast, Äpfel Bananen'), live);
  ok('Nach Abbruch durch das Gerät wird neu gestartet', await p.evaluate(() => window.__starts) >= 3);
  ok('Noch nicht abgeschickt während Pausen', !!(await p.$('#gl-text')));
  await sleep(5200);
  let list = await p.evaluate(() => state.groceries.list.map(g => g.name));
  ok('Nach Stille wird alles übernommen', JSON.stringify(list) === JSON.stringify(['Dinkeltoast', 'Äpfel', 'Bananen', 'Proteinwraps']), list.join(' | '));
  ok('Zuhören beendet', await p.evaluate(() => laundryRecog === null));
  // 2) „Fertig“ mitten im Sprechen
  await p.evaluate(() => { state.groceries.list = []; save(); render(); window.__starts = 0; window.__script = [{ final: 'Milch' }, { final: 'Eier' }, { final: 'Butter' }, { final: 'Käse' }, { final: 'Quark' }]; });
  await sleep(100);
  await p.$eval('[data-a="grocDictate"]', e => e.click()); await sleep(700);
  await p.$eval('[data-a="laundryMic"][data-ta="gl-text"]', e => e.click()); await sleep(400);
  list = await p.evaluate(() => state.groceries.list.map(g => g.name));
  ok('„Fertig“ beendet sofort und übernimmt Gehörtes', list.length >= 1 && list[0] === 'Milch' && await p.evaluate(() => laundryRecog === null), list.join(' | '));
  const startsAfter = await p.evaluate(() => window.__starts); await sleep(1000);
  ok('Nach „Fertig“ kein Neustart mehr', await p.evaluate(() => window.__starts) === startsAfter);
  // 3) Gar nichts gesagt
  await p.evaluate(() => { state.groceries.list = []; save(); render(); window.__script = []; });
  await p.$eval('[data-a="grocDictate"]', e => e.click()); await sleep(9800);
  ok('Ohne Sprache endet es nach ein paar Sekunden mit Hinweis', await p.evaluate(() => laundryRecog === null) && /Nichts gehört/.test(await p.$eval('#toastMsg', e => e.textContent)));
  // 4) Mikrofon verboten
  await p.evaluate(() => { window.webkitSpeechRecognition = function () { const r = this; r.start = () => setTimeout(() => { r.onerror({ error: 'not-allowed' }); r.onend(); }, 50); r.stop = () => {}; }; render(); });
  await p.$eval('[data-a="laundryMic"][data-ta="gl-text"]', e => e.click()); await sleep(400);
  ok('Mikrofon verboten: klarer Hinweis, kein Endlos-Neustart', /Mikrofon nicht erlaubt/.test(await p.$eval('#toastMsg', e => e.textContent)) && await p.evaluate(() => laundryRecog === null));
  // 5) Wäsche nutzt dasselbe
  await p.evaluate(() => { location.hash = '#/haushalt/waesche'; window.__script = [{ final: 'Bettwäsche' }, { final: 'Handtücher' }]; window.webkitSpeechRecognition = undefined; }); await sleep(200);
  await p.evaluate(() => { window.webkitSpeechRecognition = function () { const r = this; r.start = () => { const st = window.__script.shift(); setTimeout(() => { if (st) r.onresult({ resultIndex: 0, results: [Object.assign([{ transcript: st.final }], { isFinal: true })] }); r.onend(); }, 100); }; r.stop = () => {}; }; render(); });
  await p.$eval('[data-a="laundryMic"]', e => e.click()); await sleep(5200);
  ok('Wäsche-Diktat mit Pause: beide Stücke erkannt', await p.evaluate(() => (ui.laundryDraft || []).length === 2), JSON.stringify(await p.evaluate(() => ui.laundryDraft)));
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})().catch(e => { console.log(results.join('\n')); console.error('TESTABBRUCH', e); process.exit(1); });
