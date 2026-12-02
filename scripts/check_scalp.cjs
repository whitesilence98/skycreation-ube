// Run: node scripts/check_scalp.cjs
//
// The reported bug: the skull pokes through a hairstyle, and the hairline reads
// wrong. Two contracts fix it — the cranium mask must reach the temple and the
// hairline, and only ONE scalp may be drawn. Asserted against the shipped GLBs,
// not fixtures, so a new export that reintroduces `alphaMode: BLEND` on hair
// cards fails the build.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ts = require('typescript');
const Root = path.resolve(__dirname, '..');
const transpiled = new Map();

function load(rel) {
  if (transpiled.has(rel)) return require(transpiled.get(rel));
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'scalp-')), 'm.js');
  fs.writeFileSync(out, ts.transpileModule(fs.readFileSync(path.join(Root, rel), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText);
  transpiled.set(rel, out);
  return require(out);
}

/** Materials of a .glb, read straight from its JSON chunk. */
function readGlb(rel) {
  const buf = fs.readFileSync(path.join(Root, rel));
  const jsonLen = buf.readUInt32LE(12);
  const json = JSON.parse(buf.slice(20, 20 + jsonLen).toString('utf8'));
  return { materials: json.materials ?? [], nodes: json.nodes ?? [] };
}

const { hairMaterialState, hairAuthoredBlend } = load('lib/hair/material.ts');
const { hairStyleTuning } = load('lib/hair/settings.ts');
const { craniumMask, DEFAULT_CRANIUM_BANDS, CRANIUM_BAND_LIMITS } =
  load('lib/hair/craniumShrink.ts');

/* ---------- 1. a hair card never blends, even when the GLB says BLEND ---------- */
const reiko = readGlb('public/assets/hair/reiko_hair.glb');
assert.ok(
  reiko.materials.some((m) => m.alphaMode === 'BLEND'),
  'reiko_hair.glb still ships alphaMode BLEND (the case this guards)',
);
for (const mat of reiko.materials) {
  const isScalpLike = /scalp|cap/i.test(mat.name);
  const state = hairMaterialState(
    1, undefined, hairAuthoredBlend(mat.alphaMode === 'BLEND', isScalpLike),
  );
  if (isScalpLike) continue;
  assert.equal(state.transparent, false, `${mat.name}: hair card must not blend`);
  assert.ok(state.alphaTest > 0, `${mat.name}: hair card must cut out`);
}

/* ---------- 2. an embedded scalp is hidden unless a style opts in ---------- */
const camila = readGlb('public/assets/hair/camila_hair.glb');
assert.ok(
  camila.materials.some((m) => /scalp|cap/i.test(m.name)),
  'camila_hair.glb embeds its own scalp',
);
assert.equal(
  hairStyleTuning('/assets/hair/camila_hair.glb')?.hideEmbeddedScalp ?? true,
  true,
  'the embedded scalp is hidden unless a style opts in',
);

/* ---------- 3. the underlay scalp exists as the single source ---------- */
const scalp = JSON.parse(
  fs.readFileSync(path.join(Root, 'public/assets/hair/hairline-scalp.json'), 'utf8'),
);
assert.ok(scalp.vertexCount > 0 && scalp.triangleCount > 0, 'underlay scalp has geometry');
assert.equal(scalp.positions.length, scalp.vertexCount * 3, 'positions match the vertex count');

/* ---------- 4. the mask reaches the temple, the cheek and the hairline ---------- */
const B = DEFAULT_CRANIUM_BANDS;
for (const key of Object.keys(B)) {
  const [min, max] = CRANIUM_BAND_LIMITS[key];
  assert.ok(B[key] >= min && B[key] <= max, `${key} default stays inside its slider`);
}
assert.ok(craniumMask(0.0775, 0.09, -0.02, B) > 0.5, 'temple is mostly masked');
assert.ok(craniumMask(0.083, 0.09, -0.02, B) > 0.3, 'cheek-width skull is still masked');
assert.ok(craniumMask(0, 0.0894, -0.03, B) > 0.85, 'hairline is nearly fully masked');
assert.equal(craniumMask(0, -0.05, 0.09, B), 0, 'the face is untouched');
assert.equal(craniumMask(0.095, 0.115, -0.05, B), 0, 'the ear line clears the mask');

console.log('scalp: one source, cards cut out, mask covers temple + hairline');
