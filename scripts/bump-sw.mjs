// Runs before every build (via "prebuild" in package.json).
// Stamps the SW cache name with the current UTC timestamp so the
// browser always detects a new service worker after a deploy.
// Also bumps APP_VERSION in App.jsx to a date-based string (YYYY.MM.DD.HHmm).
import { readFileSync, writeFileSync } from 'fs';

const now     = new Date();
const swVer   = now.toISOString().slice(0, 16).replace(/[-T:]/g, '');
const appVer  = now.toISOString().slice(0, 16).replace('T', '.').replace(/-/g, '.').replace(':', '');
// appVer format: YYYY.MM.DD.HHmm  e.g. 2026.04.16.1800

const swPath  = new URL('../public/sw.js', import.meta.url).pathname;
const appPath = new URL('../src/App.jsx', import.meta.url).pathname;

const swUpdated = readFileSync(swPath, 'utf8')
  .replace(/const CACHE = 'aa-finance-[^']*'/, `const CACHE = 'aa-finance-${swVer}'`);
writeFileSync(swPath, swUpdated);

const appUpdated = readFileSync(appPath, 'utf8')
  .replace(/const APP_VERSION = "[^"]*"/, `const APP_VERSION = "${appVer}"`);
writeFileSync(appPath, appUpdated);

console.log(`[bump-sw] cache version → aa-finance-${swVer}`);
console.log(`[bump-sw] app version   → ${appVer}`);
