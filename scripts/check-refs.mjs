// check-refs.mjs — catches dangling `_helper(...)` calls that build/smoke miss because
// they're runtime globals (e.g. `_shuffleSeeded`, `periodsPerYear`) and the chat UI isn't
// rendered in the smoke test. For each source file, every called identifier matching
// /_?[a-zA-Z][\w]*\(/ that *looks* like a local helper must be either defined in-file or
// imported. Reports unresolved underscore-prefixed helper calls.

import { readFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const FILES = ["src/chat/ChatTab.jsx", "src/chat/botEngine.js"];

let problems = 0;
for (const rel of FILES) {
  const src = readFileSync(join(ROOT, rel), "utf8");
  // Imported names across all import statements.
  const imported = new Set();
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from/g)) {
    m[1].split(",").forEach((n) => imported.add(n.trim().split(/\s+as\s+/).pop().trim()));
  }
  // Locally defined names: function decls, const/let assignments, destructuring from ctx.
  const defined = new Set();
  for (const m of src.matchAll(/\bfunction\s+([A-Za-z_$][\w$]*)/g)) defined.add(m[1]);
  for (const m of src.matchAll(/\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/g)) defined.add(m[1]);
  // names pulled out of `const { a, b, c } = ...` (covers ctx destructuring in botEngine)
  for (const m of src.matchAll(/\b(?:const|let)\s*\{([^}]*)\}\s*=/g)) {
    m[1].split(",").forEach((n) => { const id = n.trim().split(":").pop().trim().replace(/\s.*/, ""); if (id) defined.add(id); });
  }
  // Underscore-prefixed helper CALLS (our convention for module helpers).
  const called = new Set();
  for (const m of src.matchAll(/\b(_[A-Za-z][\w$]*)\s*\(/g)) called.add(m[1]);

  const unresolved = [...called].filter((n) => !defined.has(n) && !imported.has(n));
  if (unresolved.length) {
    problems += unresolved.length;
    console.log(`❌ ${rel}: unresolved helper call(s): ${unresolved.join(", ")}`);
  } else {
    console.log(`✅ ${rel}: all _helper calls resolve`);
  }
}

if (problems) { console.log(`\n${problems} unresolved reference(s) — would crash at runtime.`); process.exit(1); }
console.log("\n✅ check-refs: no dangling helper references");
