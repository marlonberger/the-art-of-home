/* Gemeinsame Einstellungen für alle Tests. Überschreibbar per Umgebungsvariable. */
const path = require('path');
const fs = require('fs');
const OUT = process.env.AOH_OUT || path.join(__dirname, '.ausgabe');
fs.mkdirSync(OUT, { recursive: true });
const chromes = [process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];
module.exports = {
  URL: process.env.AOH_URL || 'http://127.0.0.1:8765/index.html',
  CHROME: chromes.find(p => p && fs.existsSync(p)),
  OUT
};
