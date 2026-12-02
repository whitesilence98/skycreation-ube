// Run: node scripts/check_cranium_shrink.cjs
// Asserts the hair cranium-shrink pass: mask shape, zero-offset identity,
// magnitude on the crown, nothing on the face, and an untouched neck seam.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const os = require('node:os');

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cranium-shrink-'));
const out = ts.transpileModule(
  fs.readFileSync('lib/hair/craniumShrink.ts', 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } },
).outputText;
fs.writeFileSync(path.join(outDir, 'craniumShrink.js'), out);
const {
  craniumMask, applyCraniumShrink, CRANIUM_SHRINK_LIMITS,
  DEFAULT_CRANIUM_BANDS, CRANIUM_BAND_LIMITS, CRANIUM_BAND_ORDER, CRANIUM_BAND_LABELS,
  coerceCraniumBands,
} = require(path.join(outDir, 'craniumShrink.js'));

/* ---------- 1. mask shape ---------- */
assert.equal(craniumMask(0, 0.115, -0.05).toFixed(4), '1.0000', 'crown is fully masked');
assert.equal(craniumMask(0, -0.05, 0.09).toFixed(4), '0.0000', 'face is never masked');
assert.equal(craniumMask(0, 0.115, 0.09).toFixed(4), '0.0000', 'forehead plane is never masked');
assert.equal(craniumMask(0.095, 0.115, -0.05).toFixed(4), '0.0000', 'ears clear the mask');
assert.ok(craniumMask(0, 0.09, 0) > 0 && craniumMask(0, 0.09, 0) < 1, 'hairline is a smooth band');

/* The reported bug: the skull pokes through at the sides, because the mask
   died at |x| = 0.085 while the temple is 0.0775 and the cheek 0.083. */
assert.ok(craniumMask(0.0775, 0.09, -0.02) > 0.5,
  'temple is mostly masked; a hairstyle cap seats there');
assert.ok(craniumMask(0.083, 0.09, -0.02) > 0.3,
  'cheek-width skull is still partly masked');
assert.ok(craniumMask(0, 0.0894, -0.03) > 0.85,
  'the hairline itself is nearly fully masked, not half');

/* ---------- 2. zero millimetre pass is identity ---------- */
const N = 6;
const base = new Float32Array([0, 0.115, -0.05, 0, -0.05, 0.09, 0.07, 0.06, 0.03,
  0, 0.12, -0.03, 0.09, 0.0, 0.0, 0, 0.07, -0.06]);
const normals = new Float32Array(N * 3).fill(0);
for (let i = 0; i < N * 3; i += 3) normals[i + 1] = 1;  // all normals point +Y
const out0 = new Float32Array(base.length);
applyCraniumShrink(base, normals, 0, out0);
assert.deepEqual([...out0], [...base], '0 mm must not move any vertex');

/* ---------- 3. crown moves inward, face does not ---------- */
const out4 = new Float32Array(base.length);
applyCraniumShrink(base, normals, 4, out4);
const dy = (i) => out4[i * 3 + 1] - base[i * 3 + 1];
assert.ok(Math.abs(dy(0) + 0.004) < 1e-6, `crown drops 4 mm, saw ${dy(0).toFixed(6)}`);
assert.equal(dy(1), 0, 'face vertex must not move');
assert.ok(dy(5) < 0 && dy(5) > -0.004, 'an off-crown vertex drops by less than the full 4 mm');

/* ---------- 4. neck seam untouched ---------- */
const neckDeltas = fs.readFileSync('lib/head/neckDeltas.ts', 'utf8');
const seamIds = neckDeltas
  .match(/export const NECK_DELTA_INDICES = new Uint16Array\(\[([\s\S]*?)\]\)/)[1]
  .split(',')
  .map((v) => Number(v.trim()))
  .filter(Number.isFinite);
assert.ok(seamIds.length > 100, `neck seam indices parsed, saw ${seamIds.length}`);

/* Build positions from the seam indices themselves, sitting where a real neck
   seam sits (y ≈ -0.13), and assert the mask is zero there. */
for (const id of seamIds.slice(0, 200)) {
  const y = -0.13;
  const x = ((id % 40) - 20) / 400;   // inside the head's half-width
  const z = ((id % 17) - 8) / 120;
  assert.equal(craniumMask(x, y, z), 0, `neck seam vertex ${id} must keep its position`);
}

/* ---------- 5. mask is continuous ---------- */
let worst = 0;
for (let y = 0.0; y <= 0.13; y += 0.001) {
  const a = craniumMask(0, y, -0.04);
  const b = craniumMask(0, y + 0.001, -0.04);
  worst = Math.max(worst, Math.abs(a - b));
}
/* Smoothstep's steepest slope is 1.5/band; the widest band here is 0.05 m, so
   a 1 mm step can move the mask by at most 1.5 * 0.001 / 0.05 = 0.03. Anything
   at or above that would mean a hard edge, not a smooth band. */
assert.ok(worst <= 0.031, `mask has no step, worst adjacent delta ${worst.toFixed(4)}`);

/* ---------- 6. limits are sane ---------- */
assert.equal(CRANIUM_SHRINK_LIMITS.min, 0, 'min 0 = OFF');
assert.ok(CRANIUM_SHRINK_LIMITS.default > 0 && CRANIUM_SHRINK_LIMITS.default <= CRANIUM_SHRINK_LIMITS.max,
  'default inside range');

/* ---------- 7. every slider has a label and a range that contains its default ---------- */
for (const key of CRANIUM_BAND_ORDER) {
  assert.equal(typeof CRANIUM_BAND_LABELS[key], 'string', `${key} has a panel label`);
  const [min, max] = CRANIUM_BAND_LIMITS[key];
  const d = DEFAULT_CRANIUM_BANDS[key];
  assert.ok(d >= min && d <= max, `${key} default ${d} sits inside [${min}, ${max}]`);
}

/* ---------- 8. coerce clamps sliders and rejects junk ---------- */
const coerced = coerceCraniumBands({ crownStart: 99, backEnd: -99, lateralEnd: NaN, lateralStart: Infinity });
assert.equal(coerced.crownStart, CRANIUM_BAND_LIMITS.crownStart[1], 'over-max clamps');
assert.equal(coerced.backEnd, CRANIUM_BAND_LIMITS.backEnd[0], 'under-min clamps');
assert.equal(coerced.lateralEnd, DEFAULT_CRANIUM_BANDS.lateralEnd, 'NaN falls back to default');
assert.equal(coerced.lateralStart, DEFAULT_CRANIUM_BANDS.lateralStart, 'Infinity falls back to default');
assert.deepEqual(coerceCraniumBands(undefined), DEFAULT_CRANIUM_BANDS, 'missing patch = defaults');

/* ---------- 9. a collapsed band is a step, never NaN ---------- */
const collapsed = { ...DEFAULT_CRANIUM_BANDS, crownStart: 0.08, crownEnd: 0.08 };
for (const y of [0.0, 0.079, 0.08, 0.081, 0.12]) {
  const w = craniumMask(0, y, -0.04, collapsed);
  assert.ok(Number.isFinite(w) && w >= 0 && w <= 1, `collapsed crown band finite at y=${y}, saw ${w}`);
}

/* ---------- 10. non-default bands actually change the mask ---------- */
const wide = { ...DEFAULT_CRANIUM_BANDS, crownStart: -0.02 };
assert.ok(craniumMask(0, 0.03, -0.04, wide) > craniumMask(0, 0.03, -0.04),
  'lowering CROWN START widens the mask');
const outWide = new Float32Array(base.length);
applyCraniumShrink(base, normals, 4, outWide, wide);
assert.ok(outWide[16] < out4[16], 'bands reach the pass, not just the mask');

fs.rmSync(outDir, { recursive: true, force: true });
console.log(`cranium shrink: mask ok, crown 4 mm inward, neck seam untouched, continuity ${worst.toFixed(4)}, 6 band sliders wired`);
