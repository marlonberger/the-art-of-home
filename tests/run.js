/* Startet einen lokalen Server für die App und führt alle Testreihen nacheinander aus.
   Aufruf: npm test            (alle)
           npm test -- einkauf (nur Reihen, deren Dateiname „einkauf“ enthält) */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SUITES = ['basis', 'start-und-hilfe', 'saugroboter', 'design', 'kalender', 'rhythmus', 'einkauf-diktat', 'einkauf', 'diktat', 'vorschau', 'alltag', 'assistent', 'neustart', 'winterpause', 'schnell', 'urlaub', 'lernen', 'feiertage', 'verse', 'geburtstag'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json' };

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(req.url.split('?')[0]);
  const file = path.join(ROOT, p === '/' ? 'index.html' : p);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(file).pipe(res);
});

server.listen(0, '127.0.0.1', async () => {
  const url = `http://127.0.0.1:${server.address().port}/index.html`;
  const filter = process.argv[2];
  const list = SUITES.filter(s => !filter || s.includes(filter));
  let pass = 0, fail = 0, broken = 0;
  for (const name of list) {
    const out = await new Promise(resolve => {
      let buf = '';
      const child = spawn(process.execPath, [path.join(__dirname, name + '.js')], { env: { ...process.env, AOH_URL: url } });
      child.stdout.on('data', d => { buf += d; });
      child.stderr.on('data', d => { buf += d; });
      child.on('close', code => resolve({ buf, code }));
    });
    const p = (out.buf.match(/^PASS/gm) || []).length;
    const f = (out.buf.match(/^FAIL.*$/gm) || []);
    const errs = /Fehler: keine/.test(out.buf) ? '' : (out.buf.match(/Fehler:[\s\S]*$/) || [''])[0].trim();
    const aborted = /TESTABBRUCH/.test(out.buf);
    pass += p; fail += f.length; if (aborted || errs) broken++;
    console.log(`${f.length || aborted || errs ? '✗' : '✓'} ${name.padEnd(18)} ${String(p).padStart(3)} bestanden${f.length ? `, ${f.length} fehlgeschlagen` : ''}`);
    f.forEach(l => console.log('    ' + l));
    if (errs) console.log('    ' + errs.split('\n').slice(0, 6).join('\n    '));
    if (aborted) console.log('    ' + (out.buf.match(/TESTABBRUCH[^\n]*/) || [''])[0]);
  }
  console.log(`\n${pass} bestanden, ${fail} fehlgeschlagen${broken ? `, ${broken} Reihe(n) mit Fehlern` : ''}. Screenshots: ${path.relative(ROOT, require('./_env').OUT)}/`);
  server.close();
  process.exit(fail || broken ? 1 : 0);
});
