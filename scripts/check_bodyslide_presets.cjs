/**
 * scripts/check_bodyslide_presets.cjs
 *
 * Verification suite for BodySlide preset parser and legacy silhouette mappings.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

// 1. Verify XML Preset Parsing
const presetDir = path.join(__dirname, '..', 'public', 'assets', 'bodyslide', 'presets');

const v1Path = path.join(presetDir, 'UBE Necoco V1.xml');
const v2Path = path.join(presetDir, 'UBE Necoco V2.xml');
const outfitsPath = path.join(presetDir, 'UBE Necoco for Converting Outfits.xml');
const slimCurvy2Path = path.join(presetDir, 'UBE Slim Curvy2.xml');

assert(fs.existsSync(v1Path), 'V1 preset file missing');
assert(fs.existsSync(v2Path), 'V2 preset file missing');
assert(fs.existsSync(outfitsPath), 'Converting Outfits preset file missing');
assert(fs.existsSync(slimCurvy2Path), 'UBE Slim Curvy2 preset file missing');

// Load TS/compiled or mock parser function matching presetParser.ts
function unescapeXml(str) {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseBodySlidePresetXml(xml) {
  const presets = [];
  const presetRegex = /<Preset\s+([^>]+)>([\s\S]*?)<\/Preset>/gi;
  let match;

  while ((match = presetRegex.exec(xml)) !== null) {
    const attrString = match[1];
    const bodyString = match[2];

    const nameMatch = /name\s*=\s*["']([^"']+)["']/i.exec(attrString);
    const setMatch = /set\s*=\s*["']([^"']+)["']/i.exec(attrString);

    const name = nameMatch ? unescapeXml(nameMatch[1]) : 'Unnamed Preset';
    const set = setMatch ? unescapeXml(setMatch[1]) : 'UBE SE 2.0 - Necoco Body';

    const groups = [];
    const groupRegex = /<Group\s+name\s*=\s*["']([^"']+)["']/gi;
    let groupMatch;
    while ((groupMatch = groupRegex.exec(bodyString)) !== null) {
      groups.push(unescapeXml(groupMatch[1]));
    }

    const smallSliders = {};
    const bigSliders = {};

    const sliderRegex = /<SetSlider\s+([^>]+)\/?>/gi;
    let sliderMatch;
    while ((sliderMatch = sliderRegex.exec(bodyString)) !== null) {
      const sAttrs = sliderMatch[1];
      const sNameMatch = /name\s*=\s*["']([^"']+)["']/i.exec(sAttrs);
      const sValueMatch = /value\s*=\s*["']([^"']+)["']/i.exec(sAttrs);
      const sSizeMatch = /size\s*=\s*["']([^"']+)["']/i.exec(sAttrs);

      if (!sNameMatch || !sValueMatch) continue;

      const sName = unescapeXml(sNameMatch[1]);
      const sValue = parseFloat(sValueMatch[1]);
      if (Number.isNaN(sValue)) continue;

      const size = sSizeMatch ? sSizeMatch[1].toLowerCase() : 'big';

      if (size === 'small') {
        smallSliders[sName] = sValue;
      } else {
        bigSliders[sName] = sValue;
      }
    }

    const hasSmall = Object.keys(smallSliders).length > 0;
    const sliders = hasSmall ? { ...smallSliders } : { ...bigSliders };

    presets.push({ name, set, groups, sliders, smallSliders, bigSliders });
  }

  return presets;
}

// Test V1
const v1 = parseBodySlidePresetXml(fs.readFileSync(v1Path, 'utf8'));
assert.strictEqual(v1.length, 1, 'V1 should have 1 preset');
assert.strictEqual(v1[0].name, 'UBE Necoco V1');
assert.strictEqual(v1[0].sliders['Necoco_Boob_Base'], 100);
assert.strictEqual(v1[0].sliders['Necoco_Body_Addon_Belly'], 100);
assert.strictEqual(v1[0].sliders['Necoco_Body_Addon_Butt'], 100);

// Test V2
const v2 = parseBodySlidePresetXml(fs.readFileSync(v2Path, 'utf8'));
assert.strictEqual(v2.length, 1, 'V2 should have 1 preset');
assert.strictEqual(v2[0].name, 'UBE Necoco V2');
assert.strictEqual(v2[0].sliders['Necoco_Boob_Addon_Bom39'], 65);

// Test Outfits
const outfits = parseBodySlidePresetXml(fs.readFileSync(outfitsPath, 'utf8'));
assert.strictEqual(outfits.length, 1);
assert.strictEqual(outfits[0].name, 'UBE Necoco for Converting Outfits');
assert(Object.keys(outfits[0].sliders).length > 50, 'Converting outfits small should have >50 sliders');
assert.strictEqual(outfits[0].sliders['BreastsZero'], undefined, 'big-only BreastsZero must NOT leak into weight-0');
assert.strictEqual(outfits[0].sliders['BreastUnderCurve'], undefined, 'big-only BreastUnderCurve must NOT leak into weight-0');
assert.strictEqual(outfits[0].sliders['Necoco_Boob_Base_For_Body_with_Boob'], undefined, 'big-only Necoco_Boob_Base_For_Body_with_Boob must NOT leak into weight-0');
assert.strictEqual(outfits[0].bigSliders['BreastsZero'], -153, 'bigSliders still preserves BreastsZero');

// The inline map in lib/bodyslide/convertingOutfitsPreset.json must equal the
// weight-0 (size="small") reading of the XML, not the weight-100 rows.
const inlineOutfits = require('../lib/bodyslide/convertingOutfitsPreset.json');
const outfitsBig = {};
for (const m of fs.readFileSync(outfitsPath, 'utf8').matchAll(/<SetSlider\s+([^>]+)\/?>/gi)) {
  const a = m[1];
  const n = /name\s*=\s*["']([^"']+)["']/i.exec(a)?.[1];
  const v = parseFloat(/value\s*=\s*["']([^"']+)["']/i.exec(a)?.[1]);
  const s = (/size\s*=\s*["']([^"']+)["']/i.exec(a)?.[1] || 'big').toLowerCase();
  if (!Number.isFinite(v)) continue;
  if (s === 'big') outfitsBig[n] = v;
}
const stale = Object.entries(inlineOutfits).filter(([n, v]) => n in outfitsBig && v === outfitsBig[n] && n in outfits[0].smallSliders && outfits[0].smallSliders[n] !== v);
assert.strictEqual(stale.length, 0, `convertingOutfitsPreset.json holds weight-100 values for: ${stale.slice(0, 5).map(([n]) => n).join(', ')}`);
assert.strictEqual(inlineOutfits['Juicy_breasts'], 44, 'inline map must hold the weight-0 value');

// Test UBE Slim Curvy2
const slimCurvy2 = parseBodySlidePresetXml(fs.readFileSync(slimCurvy2Path, 'utf8'));
assert.strictEqual(slimCurvy2.length, 1, 'Slim Curvy2 should have 1 preset');
assert.strictEqual(slimCurvy2[0].name, 'UBE Slim Curvy Preset2');
assert.strictEqual(Object.keys(slimCurvy2[0].sliders).length, 88, 'Slim Curvy2 should expose 88 weight-0 (small) sliders');
assert.strictEqual(slimCurvy2[0].set, 'UBE SE 2.0 Release Body');
assert.strictEqual(slimCurvy2[0].sliders['Juicy_breasts'], 6, 'weight-0 (small) row must win');
assert.strictEqual(slimCurvy2[0].sliders['BreastsBigger'], undefined, 'big-only row must NOT leak into weight-0');
assert.strictEqual(slimCurvy2[0].bigSliders['BreastsBigger'], 30, 'bigSliders still holds big-only row');
assert.strictEqual(slimCurvy2[0].sliders['HipSize p|n'], -30, 'weight-0 (small) row must win');

// Test the rendered body base is the *neutral* BodySlide source, not a
// previously-built output. The Necoco OSP builds `femalebody_tangent` from
// `UBE SE 2.0 - Necoco Body.nif` (26.5 cm bust); a NIF that already holds a
// built preset is ~36 cm and double-morphs on top of every preset applied here.
// ponytail: skipped when the generated pack is absent (it is gitignored); run
// `python scripts/sync_pack_assets.py` first if the guard reports nothing.
const manifestPath = path.join(__dirname, '..', 'public', 'assets', 'preset-pack', 'manifest.json');
if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const bodyRow = (manifest.assets?.bodyMesh ?? [])[0];
  assert(bodyRow, 'manifest must expose bodyMesh[0]');

  const w0Path = bodyRow.weightVariants?.w0 ?? bodyRow.meshUrl;
  assert(w0Path, 'body row must expose meshUrl (or weightVariants.w0)');
  const w0File = path.join(__dirname, '..', 'public', w0Path.replace(/^\//, ''));
  assert(fs.existsSync(w0File), `body mesh missing on disk: ${w0Path}`);

  // Bust forward extent in the 74-86% height band, as a fraction of height.
  const mesh = JSON.parse(fs.readFileSync(w0File, 'utf8'));
  const pos = mesh.positions;
  let minY = Infinity, maxY = -Infinity, minZ = Infinity;
  for (let i = 0; i < pos.length; i += 3) {
    if (pos[i + 1] < minY) minY = pos[i + 1];
    if (pos[i + 1] > maxY) maxY = pos[i + 1];
    if (pos[i + 2] < minZ) minZ = pos[i + 2];
  }
  const height = maxY - minY;
  let bust = 0;
  for (let v = 0; v < pos.length / 3; v++) {
    const h = (pos[v * 3 + 1] - minY) / height;
    if (h < 0.74 || h > 0.86) continue;
    if (Math.abs(pos[v * 3]) > 0.25) continue;
    bust = Math.max(bust, (pos[v * 3 + 2] - minZ) / height);
  }
  assert(bust > 0.17 && bust < 0.23,
    `body w0 is not the neutral Necoco source: bust depth ${(bust * 100).toFixed(1)}% of height (expect 20.0%). ` +
    `Repoint manifest.assets.bodyMesh[0].weightVariants.w0 at a neutral 32512-vert bake.`);
}

// Test Legacy Silhouette Mapping
const LEGACY_SILHOUETTE_MAPPING = {
  'body.chestSize': 'Necoco_Overall_Boob',
  'body.waistSize': 'Necoco_Body_Addon_Belly',
  'body.buttSize': 'Necoco_Body_Addon_Butt',
  'body.belly': 'Necoco_Body_Addon_Belly',
  'body.thighWidth': 'Necoco_Body_Addon_Leg',
  'body.fat': 'Necoco_Body_Addon_Upper_Body_Smooth',
  'body.hipWidth': 'Upper_Outer_Thighs_Width',
};

function mapLegacySilhouetteToBodySlide(legacyAnatomy = {}) {
  const result = {};
  for (const [legacyKey, morphKey] of Object.entries(LEGACY_SILHOUETTE_MAPPING)) {
    const val = legacyAnatomy[legacyKey];
    if (typeof val === 'number' && Number.isFinite(val)) {
      result[morphKey] = Math.max(0, Math.min(100, val));
    }
  }
  return result;
}

const legacyTest = {
  'body.chestSize': 85,
  'body.waistSize': 40,
  'body.buttSize': 95,
  'body.heightCm': 175, // Should not map to morph
};

const mapped = mapLegacySilhouetteToBodySlide(legacyTest);
assert.strictEqual(mapped['Necoco_Overall_Boob'], 85);
assert.strictEqual(mapped['Necoco_Body_Addon_Belly'], 40);
assert.strictEqual(mapped['Necoco_Body_Addon_Butt'], 95);
assert.strictEqual(mapped['Necoco_Body_Addon_Leg'], undefined);
assert.strictEqual(mapped['body.heightCm'], undefined);

console.log('ALL BODYSLIDE PRESET & STORE VERIFICATION TESTS PASSED!');
