const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const results = []; const errors = [];
const ok = (n, c, i = '') => results.push(`${c ? 'PASS' : 'FAIL'}  ${n}${i ? '  — ' + i : ''}`);
(async () => {
  const b = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  const p = await b.newPage(); p.on('pageerror', e => errors.push(e.message));
  await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await p.goto(ENV.URL, { waitUntil: 'networkidle0' });
  const r = await p.evaluate(() => {
    const base = { ...onbDefaults(), rooms: { kueche: 1, bad: 1, schlaf: 1, wohn: 1 }, equipment: ['washer', 'vacuum', 'oven'], weekday: '15', saturday: '30' };
    const plan = a => buildPlan({ ...base, ...a }).state.tasks;
    const f = (ts, title) => { const t = ts.find(x => x.title === title); return t ? t.recur.type + (t.recur.interval > 1 ? '/' + t.recur.interval : '') : '–'; };
    const out = {};
    for (const w of ['biweekly', 'monthly', 'quarterly', 'halfyear']) out['Fenster ' + w] = f(plan({ winFreq: w }), 'Fenster putzen');
    for (const m of ['weekly', 'biweekly', 'monthly']) out['Wischen ' + m] = f(plan({ mopFreq: m }), 'Böden wischen');
    for (const k of ['monthly', 'quarterly', 'halfyear']) { out['Kühlschrank ' + k] = f(plan({ fridgeFreq: k }), 'Kühlschrank gründlich reinigen'); out['Backofen ' + k] = f(plan({ ovenFreq: k }), 'Backofen reinigen'); }
    for (const d of ['quarterly', 'halfyear', 'yearly']) out['Grund ' + d] = f(plan({ deepFreq: d }), 'Grundreinigung');
    out['Bett 1 bei knapper Zeit'] = f(plan({ bedding: '1', weekday: '10', saturday: '0' }), 'Bettwäsche wechseln');
    out['Wischen weekly bei knapper Zeit'] = f(plan({ mopFreq: 'weekly', weekday: '10', saturday: '0' }), 'Böden wischen');
    out['Default Fenster'] = f(plan({}), 'Fenster putzen');
    // Schritt-Ansicht
    ui.onb = { step: ONB_STEPS.indexOf('rhythm'), ans: { ...base } }; const h1 = onbStepHtml('rhythm').body;
    ui.onb.ans = { ...base, equipment: ['robot'], robotMop: 'manual', rooms: { bad: 1 } }; const h2 = onbStepHtml('rhythm').body; ui.onb = null;
    out.h1 = ['winFreq', 'mopFreq', 'bedding', 'fridgeFreq', 'ovenFreq', 'deepFreq'].every(k => h1.includes(`data-k="${k}"`));
    out.h2 = !h2.includes('data-k="mopFreq"') && !h2.includes('data-k="ovenFreq"') && !h2.includes('data-k="fridgeFreq"') && !h2.includes('data-k="bedding"');
    return out;
  });
  const exp = { 'Fenster biweekly': 'weekly/2', 'Fenster monthly': 'monthly', 'Fenster quarterly': 'quarterly', 'Fenster halfyear': 'halfyear', 'Wischen weekly': 'weekly', 'Wischen biweekly': 'weekly/2', 'Wischen monthly': 'weekly/4',
    'Kühlschrank monthly': 'monthly', 'Kühlschrank quarterly': 'quarterly', 'Kühlschrank halfyear': 'halfyear', 'Backofen monthly': 'monthly', 'Backofen quarterly': 'quarterly', 'Backofen halfyear': 'halfyear',
    'Grund quarterly': 'quarterly', 'Grund halfyear': 'halfyear', 'Grund yearly': 'yearly', 'Bett 1 bei knapper Zeit': 'weekly', 'Wischen weekly bei knapper Zeit': 'weekly', 'Default Fenster': 'monthly' };
  for (const [k, v] of Object.entries(exp)) ok(k, r[k] === v, r[k]);
  ok('Schritt zeigt alle Fragen', r.h1); ok('Schritt blendet Unpassendes aus (Roboter wischt, kein Backofen, keine Küche/Schlafzimmer)', r.h2);
  // Durch die Oberfläche
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('artofhome.onboarding', JSON.stringify({ step: ONB_STEPS.indexOf('routines'), ans: { ...onbDefaults(), rooms: { kueche: 1, schlaf: 1 }, equipment: ['oven', 'washer'] } })); });
  await p.reload({ waitUntil: 'networkidle0' });
  await p.$eval('[data-a="onbNext"]', e => e.click()); await new Promise(r => setTimeout(r, 250));
  ok('UI: Rhythmus nach Gewohnheiten', /Wie oft soll das sein/.test(await p.$eval('.onb-q', e => e.textContent)));
  await p.screenshot({ path: (ENV.OUT + '/rhythm.png'), fullPage: true });
  await b.close();
  console.log(results.join('\n')); console.log('\nFehler:', errors.length ? errors.join('\n') : 'keine');
})();
