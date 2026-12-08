const ENV = require('./_env');
const puppeteer = require('puppeteer-core');
const URL = ENV.URL;

const PROFILES = {
  'Single, kleine Wohnung, wenig Zeit, ohne Trockner': {
    household: '1', floors: '1', rooms: { kueche: 1, bad: 1, schlaf: 1, wohn: 1 }, weekday: '10', saturday: '30', sunday: 'free',
    style: 'spread', tidiness: 'pile', equipment: ['washer', 'vacuum'], laundry: 'asneeded', bedding: '2', shopDay: '', trashDay: '', extras: [], hotspots: ['clothes', 'dishes'], missing: []
  },
  'Paar, 2 Ebenen, Katze, Pflanzen, gebündelt': {
    household: '2', floors: '2', rooms: { kueche: 1, bad: 2, schlaf: 1, wohn: 1, buero: 1, flur: 1, treppe: 1, balkon: 1 }, weekday: '15', saturday: '90', sunday: 'reset',
    style: 'weekend', tidiness: 'ok', equipment: ['washer', 'dryer', 'dishwasher', 'robot', 'vacuum', 'coffee', 'oven'], robots: 2, laundry: 'fixed', laundryDay: '6', bedding: '2', shopDay: '5', trashDay: '2', extras: ['cat', 'plants'], hotspots: ['paper'], missing: ['Badreiniger']
  },
  'Familie, 4 Personen, Hund, Kinder, Allergie': {
    household: '3-4', floors: '2', rooms: { kueche: 1, bad: 2, wc: 1, schlaf: 1, kinder: 2, wohn: 1, ess: 1, flur: 1, treppe: 1, wasch: 1, garten: 1 }, weekday: '45', saturday: '120', sunday: 'reset',
    style: 'spread', tidiness: 'pile', equipment: ['washer', 'dryer', 'dishwasher', 'vacuum', 'mop', 'iron', 'oven', 'microwave', 'freezer', 'hood'], laundry: 'fixed', laundryDay: '1', bedding: '1', shopDay: '6', trashDay: '4', extras: ['dog', 'kids', 'allergy'], hotspots: ['shoes', 'bags', 'laundrypile', 'counter'], missing: []
  },
  'WG-Zimmer + Bad, Sonntag normal, Saugroboter': {
    household: '1', floors: '1', rooms: { schlaf: 1, bad: 1 }, weekday: '20', saturday: '0', sunday: 'normal',
    style: 'spread', tidiness: 'tidy', equipment: ['robot'], robots: 1, laundry: 'asneeded', bedding: '4', shopDay: '', trashDay: '', extras: [], hotspots: [], missing: []
  },
  'Großfamilie 5+, 3 Ebenen, sehr wenig Zeit': {
    household: '5+', floors: '3', rooms: { kueche: 1, bad: 3, wc: 1, schlaf: 1, kinder: 3, wohn: 1, ess: 1, buero: 1, flur: 1, treppe: 1, wasch: 1, abstell: 1, balkon: 1, garten: 1 }, weekday: '15', saturday: '30', sunday: 'free',
    style: 'weekend', tidiness: 'pile', equipment: ['washer', 'dryer', 'dishwasher', 'vacuum', 'handheld', 'mop'], laundry: 'asneeded', bedding: '2', shopDay: '6', trashDay: '1', extras: ['dog', 'cat', 'kids', 'plants'], hotspots: ['paper', 'shoes', 'clothes'], missing: []
  }
};

(async () => {
  const browser = await puppeteer.launch({ executablePath: ENV.CHROME, headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(URL, { waitUntil: 'networkidle0' });
  await page.evaluate(() => localStorage.clear()); await page.reload({ waitUntil: 'networkidle0' });
  for (const [name, ans] of Object.entries(PROFILES)) {
    const r = await page.evaluate(ans => {
      const a = { ...onbDefaults(), name: '', custom: [], ...ans };
      const { state: plan, info } = buildPlan(a);
      let rec = null; if (info.weekNeed > info.capTotal * 1.05) for (const v of [10, 15, 20, 30, 45, 60].filter(v => v > Number(a.weekday))) { const i2 = buildPlan({ ...a, weekday: String(v) }).info; if (i2.weekNeed <= i2.capTotal * 1.05) { rec = v; break; } }
      const prev = state; state = plan;
      const T = today(); const end = addDays(T, 83);
      const load = projectedLoad(T, end);
      const days = []; let over = 0, worst = { d: '', min: 0, b: 0, pct: 0 }, sum = 0, sumB = 0, sundayBad = [];
      for (let i = 0; i < 84; i++) {
        const d = addDays(T, i); const b = budgetFor(d); const m = load[d] ? load[d].min : 0;
        sum += m; sumB += b;
        if (m > b * 1.15 + 1) over++;
        const pct = b ? m / b : (m ? 99 : 0);
        if (pct > worst.pct) worst = { d, min: m, b, pct: Math.round(pct * 100) };
        if (dow(d) === 0 && load[d]) load[d].tasks.filter(t => t.recur.type !== 'daily' && !t.sundayOk).forEach(t => sundayBad.push(t.title + ' ' + d));
      }
      const titles = plan.tasks.map(t => t.title);
      const eq = new Set(a.equipment); const ex = new Set(a.extras);
      const mism = [];
      const chk = (cond, re, label) => { if (!cond) titles.filter(t => re.test(t)).forEach(t => mism.push(label + ': ' + t)); };
      chk(eq.has('dryer'), /Trockner|Flusensieb/i, 'ohne Trockner');
      chk(eq.has('dishwasher'), /Geschirrspüler|Spülmaschine/i, 'ohne Geschirrspüler');
      chk(eq.has('robot'), /Saugroboter|Roboter/i, 'ohne Roboter');
      chk(eq.has('washer'), /Waschmaschine/i, 'ohne Waschmaschine');
      chk(ex.has('dog'), /Hund|Napf|Gassi/i, 'ohne Hund');
      chk(ex.has('cat'), /Katze|Katzenklo/i, 'ohne Katze');
      chk(ex.has('plants'), /Pflanze|gießen/i, 'ohne Pflanzen');
      chk(eq.has('iron'), /Bügel/i, 'ohne Bügeleisen');
      const daily = plan.tasks.filter(t => t.recur.type === 'daily').reduce((x, t) => x + t.minutes, 0);
      const byType = {}; plan.tasks.forEach(t => byType[t.recur.type] = (byType[t.recur.type] || 0) + 1);
      // Fokusliste der nächsten 7 Tage über planDay
      const focus = [];
      const realToday = window.today;
      state = prev;
      return {
        tasks: plan.tasks.length, rooms: plan.rooms.map(r => r.name).join(', '), daily, byType,
        avgLoadPct: Math.round(sum / sumB * 100), overDays: over, worst, sundayBad: sundayBad.slice(0, 5), mism,
        settings: plan.settings, need: info.weekNeed, cap: info.capTotal, down: info.downgraded, rec, sample: titles.slice(0, 60)
      };
    }, ans);
    console.log('\n=== ' + name + ' ===');
    console.log(`Aufgaben: ${r.tasks}  | tägliche Routine: ${r.daily} Min | Typen: ${JSON.stringify(r.byType)}`);
    console.log(`Räume: ${r.rooms}`);
    console.log(`Rahmen: Mo–Fr ${r.settings.weekdayMinutes}, Sa ${r.settings.saturdayMinutes}, So ${r.settings.sundayMinutes} (frei: ${r.settings.sundayFree})`);
    console.log(`Auslastung 12 Wochen: Ø ${r.avgLoadPct}% | Tage >115%: ${r.overDays}/84 | schlimmster Tag: ${r.worst.d} ${r.worst.min}/${r.worst.b} Min (${r.worst.pct}%)`);
    console.log(`Plan: ${r.need}/${r.cap} Min pro Woche | Vorschlag: ${r.rec ? r.rec + ' Min' : '–'} | seltener: ${r.down.join(', ') || '–'}`);
    console.log(`Sonntag-Verstöße: ${r.sundayBad.length ? r.sundayBad.join('; ') : 'keine'}`);
    console.log(`Unpassende Aufgaben: ${r.mism.length ? r.mism.join('; ') : 'keine'}`);
    
  }
  console.log('\nSeitenfehler:', errors.length ? errors : 'keine');
  await browser.close();
})();
