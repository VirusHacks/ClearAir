// node scripts/geo/build-city-lab.mjs after installing the repo and cloud dev tools.
import { build } from "../../cloud/node_modules/esbuild/lib/main.js";
import { writeFileSync } from "node:fs";
const bundle = await build({
  entryPoints: ["scripts/geo/city-lab.ts"],
  bundle: true,
  legalComments: "inline",
  format: "esm",
  external: ["three", "three/*"],
  write: false,
});
const page = `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>City blocks · ClearAir studio</title>
<style>
*{box-sizing:border-box}body{margin:0;font:14px system-ui;color:#f4f9f8;background:#102631}canvas{display:block}
form{position:fixed;left:16px;top:16px;width:min(342px,100% - 32px);background:#102631f7;border:1px solid #ffffff25;border-radius:19px;padding:16px;box-shadow:0 12px 38px #08182435}
h1{font-size:21px;letter-spacing:-.05em;margin:0 0 8px}small,output{color:#c9dedf;font-size:12px}
div{display:flex;gap:8px;margin:12px 0}label{display:flex;align-items:center;gap:6px}div label{display:grid;flex:1;font-size:12px}
input,button{min-height:42px;font:inherit;color:inherit;padding:6px 10px;border:1px solid #6a858d;background:#203a45;border-radius:10px;min-width:0;width:100%}button{cursor:pointer}button:first-child{background:#72e9df;color:#102631;font-weight:600}
input[type=checkbox]{width:18px;accent-color:#72e9df}summary{cursor:pointer}button:focus-visible,input:focus-visible{outline:3px solid white}
</style>
<canvas aria-hidden="true"></canvas>
<form id="form"><h1>City blocks</h1><output id="stats"></output>
<details open><summary>Illustrative model · 1 km²</summary>
<div><label>Seed<input id="seed" type="number" min="1" max="4294967295" required></label>
<label>Block size<input id="size" type="number" value="80" min="48" max="96" required></label>
<label>Road width<input id="width" type="number" value="12" min="8" max="18" required></label></div>
<div><button>Regenerate</button><button type="button" id="night">Night</button><button type="button" id="reset">Reset</button></div>
<label><input id="orbit" type="checkbox">Orbit camera</label>
<small>Drag to orbit · Pinch to zoom · Two fingers to pan</small></details></form>
<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.186.1/build/three.module.js","three/":"https://cdn.jsdelivr.net/npm/three@0.186.1/"}}</script>
<script type="module">
${bundle.outputFiles[0].text.replace("var SEED = 4242;", "const SEED = 4242;")}
</script></html>`;
writeFileSync("showcase/city/index.html", page);
