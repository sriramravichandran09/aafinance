// Runs before every build (via "prebuild" in package.json).
// Stamps the SW cache name with the current UTC timestamp so the
// browser always detects a new service worker after a deploy.
import { readFileSync, writeFileSync } from 'fs';

const version = new Date().toISOString().slice(0, 16).replace(/[-T:]/g, '');
const swPath  = new URL('../public/sw.js', import.meta.url).pathname;
const updated = readFileSync(swPath, 'utf8')
  .replace(/const CACHE = 'aa-finance-[^']*'/, `const CACHE = 'aa-finance-${version}'`);

writeFileSync(swPath, updated);
console.log(`[bump-sw] cache version → aa-finance-${version}`);
