// audit.mjs — repo-wide architectural sanitation audit (REPORT ONLY, deletes nothing).
//  1. Import/export resolution: every named import from a local module must match a real export.
//  2. Unused exports: exported symbols never imported anywhere in src/.
//  3. Unused local imports: imported names never referenced in the file body.
// Heuristic (regex) static analysis — flags candidates for human review, not a type checker.

import { readFileSync, readdirSync, statSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join, resolve, relative } from "path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SRC = join(ROOT, "src");

function walk(dir, out = []) {
  for (const e of readdirSync(dir)) {
    const p = join(dir, e);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(jsx?|mjs)$/.test(e)) out.push(p);
  }
  return out;
}
const files = walk(SRC);

// Parse exports + imports per file.
const exportsOf = {}; // file -> Set(names)
const importsOf = {}; // file -> [{ from, names:[] }]
for (const f of files) {
  const src = readFileSync(f, "utf8");
  const ex = new Set();
  for (const m of src.matchAll(/export\s+(?:default\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g)) ex.add(m[1]);
  for (const m of src.matchAll(/export\s+(?:const|let|var|class)\s+([A-Za-z_$][\w$]*)/g)) ex.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) m[1].split(",").forEach(n => { const id = n.trim().split(/\s+as\s+/).pop().trim(); if (id) ex.add(id); });
  if (/export\s+default\s+(?!function)/.test(src)) ex.add("default");
  if (/export\s+default\s+function\s+/.test(src)) ex.add("default");
  exportsOf[f] = ex;

  const imps = [];
  for (const m of src.matchAll(/import\s+([\s\S]*?)\s+from\s+["']([^"']+)["']/g)) {
    const clause = m[1], spec = m[2];
    if (!spec.startsWith(".")) continue; // only local modules
    const names = [];
    const named = clause.match(/\{([^}]*)\}/);
    if (named) named[1].split(",").forEach(n => { const id = n.trim().split(/\s+as\s+/)[0].trim(); if (id) names.push(id); });
    if (/^\s*[A-Za-z_$]/.test(clause)) names.push("default");
    imps.push({ from: spec, names });
  }
  importsOf[f] = imps;
}

function resolveImport(fromFile, spec) {
  const base = resolve(dirname(fromFile), spec);
  const cands = [base, base + ".js", base + ".jsx", base + ".mjs", join(base, "index.js"), join(base, "index.jsx")];
  return cands.find(c => files.includes(c)) || null;
}

// 1 + 3
const unresolved = [], unusedImports = [];
for (const f of files) {
  const src = readFileSync(f, "utf8");
  for (const imp of importsOf[f]) {
    const target = resolveImport(f, imp.from);
    if (!target) { unresolved.push(`${relative(ROOT, f)} → "${imp.from}" (path not found)`); continue; }
    for (const n of imp.names) {
      if (n === "default") continue;
      if (!exportsOf[target].has(n)) unresolved.push(`${relative(ROOT, f)} imports {${n}} from ${imp.from} — NOT exported by ${relative(ROOT, target)}`);
    }
    // unused import: name not referenced in body (outside the import line)
    const body = src.replace(/import\s+[\s\S]*?from\s+["'][^"']+["'];?/g, "");
    for (const n of imp.names) {
      if (n === "default") continue;
      if (!new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(body)) unusedImports.push(`${relative(ROOT, f)}: unused import {${n}} from ${imp.from}`);
    }
  }
}

// 2. unused exports (named, non-default) — never imported anywhere
const importedNames = new Set();
for (const f of files) for (const imp of importsOf[f]) { const t = resolveImport(f, imp.from); if (t) imp.names.forEach(n => importedNames.add(t + "::" + n)); }
const unusedExports = [];
for (const f of files) {
  for (const n of exportsOf[f]) {
    if (n === "default") continue;
    if (!importedNames.has(f + "::" + n)) unusedExports.push(`${relative(ROOT, f)}: export ${n} — never imported`);
  }
}

const sec = (title, arr) => { console.log(`\n=== ${title} (${arr.length}) ===`); arr.slice(0, 60).forEach(x => console.log("  • " + x)); if (arr.length > 60) console.log(`  …and ${arr.length - 60} more`); };
sec("UNRESOLVED imports (broken export/path) — MUST FIX", unresolved);
sec("UNUSED local imports — safe to remove", unusedImports);
sec("UNUSED exports (never imported) — candidate dead code", unusedExports);

console.log(`\nFiles scanned: ${files.length}`);
if (unresolved.length) { console.log("\n❌ unresolved imports present"); process.exit(1); }
console.log("✅ all local imports resolve to real exports");
