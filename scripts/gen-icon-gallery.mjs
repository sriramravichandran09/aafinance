// Renders every cel-shaded CatIcon glyph onto coloured orbs and writes design/icon-gallery.html
// so the icon set can be eyeballed without launching the app. Run: node scripts/gen-icon-gallery.mjs
import { readFileSync, writeFileSync } from "fs";
import { dirname, resolve } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const __dirname = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const cache = new Map();
function load(absPath) {
  let file = absPath;
  if (!file.endsWith(".jsx") && !file.endsWith(".js")) file += ".jsx";
  if (cache.has(file)) return cache.get(file);
  const { outputText: js } = ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    fileName: file,
  });
  const module = { exports: {} };
  const localRequire = (spec) => {
    if (spec === "react") return React;
    if (spec === "react/jsx-runtime") return require("react/jsx-runtime");
    if (spec.startsWith(".")) return load(resolve(dirname(file), spec));
    return require(spec);
  };
  new Function("require", "module", "exports", js)(localRequire, module, module.exports);
  cache.set(file, module.exports);
  return module.exports;
}

const CatIcon = load(resolve(__dirname, "../src/components/CatIcon.jsx")).default;
const { GLYPHS } = load(resolve(__dirname, "../src/components/CatIcon.jsx"));
const ORB = ["#9b7ff4","#14b8a6","#ffb84d","#ff5f72","#5b9bff","#f471b5","#34d399","#a78bfa"];

const ids = Object.keys(GLYPHS);
const cells = ids.map((id, i) => {
  const svg = renderToStaticMarkup(React.createElement(CatIcon, { code: id, size: 30 }));
  return `<div class="cell"><div class="orb" style="background:${ORB[i % ORB.length]};box-shadow:0 0 14px ${ORB[i % ORB.length]}66">${svg}</div><div class="lbl">${id}</div></div>`;
}).join("");

const html = `<!doctype html><html><head><meta charset="utf-8"><title>ZyncFin · Cel-shaded icon set</title>
<style>
 body{margin:0;background:#07080f;color:#e8eaf6;font-family:Inter,system-ui,sans-serif;padding:40px 24px 80px}
 h1{text-align:center;font-weight:900;letter-spacing:-.5px;margin:0 0 4px}
 .sub{text-align:center;color:rgba(232,234,246,.55);font-size:13px;margin-bottom:34px}
 .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:18px;max-width:920px;margin:0 auto}
 .cell{text-align:center}
 .orb{width:54px;height:54px;border-radius:50%;display:flex;align-items:center;justify-content:center;margin:0 auto 8px}
 .lbl{font-size:10.5px;color:rgba(232,234,246,.6);font-weight:600}
</style></head><body>
 <h1>Cel-shaded category icons</h1>
 <div class="sub">${ids.length} glyphs · white ink-outlined glyph on the category orb colour (same as in-app)</div>
 <div class="grid">${cells}</div>
</body></html>`;

writeFileSync(resolve(__dirname, "../design/icon-gallery.html"), html);
console.log(`✅ wrote design/icon-gallery.html (${ids.length} glyphs)`);
