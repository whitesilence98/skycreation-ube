// Run: node scripts/check_eyes.cjs (no browser required).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const root = path.resolve(__dirname, '..');

function loadTs(relPath) {
  const file = path.join(root, relPath);
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(code, { module: mod, exports: mod.exports, require }, { filename: file });
  return mod.exports;
}

const near = (a, b, tol, label) =>
  assert.ok(Math.abs(a - b) <= tol, `${label}: got ${a}, expected ${b} ± ${tol}`);

function checkGlb(filename, requiredMats) {
  const glbPath = path.join(root, 'public', 'assets', 'eyes', filename);
  assert.ok(fs.existsSync(glbPath), `Missing public/assets/eyes/${filename}`);
  const buf = fs.readFileSync(glbPath);
  assert.equal(buf.toString('ascii', 0, 4), 'glTF', `${filename}: invalid GLB magic`);
  const jsonLen = buf.readUInt32LE(12);
  assert.equal(buf.toString('ascii', 16, 20), 'JSON', `${filename}: missing JSON chunk`);
  const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));

  const nodeNames = new Set((gltf.nodes || []).map((n) => n.name));
  for (const req of ['Eye_L', 'Eye_R', 'Eye_L_Inner', 'Eye_L_Cornea', 'Eye_R_Inner', 'Eye_R_Cornea']) {
    assert.ok(nodeNames.has(req), `${filename} missing required node: ${req}`);
  }

  const matNames = new Set((gltf.materials || []).map((m) => m.name));
  for (const req of requiredMats) {
    assert.ok(matNames.has(req), `${filename} missing required material: ${req}`);
  }

  const eyeL = gltf.nodes.find((n) => n.name === 'Eye_L');
  const eyeR = gltf.nodes.find((n) => n.name === 'Eye_R');
  near(eyeL.translation[0], 0.03028, 0.001, `${filename} Eye_L.x`);
  near(eyeL.translation[1], 0.03319, 0.001, `${filename} Eye_L.y`);
  near(eyeL.translation[2], 0.06146, 0.001, `${filename} Eye_L.z`);
  near(eyeR.translation[0], -0.03028, 0.001, `${filename} Eye_R.x`);
  near(eyeR.translation[1], 0.03319, 0.001, `${filename} Eye_R.y`);
  near(eyeR.translation[2], 0.06146, 0.001, `${filename} Eye_R.z`);

  const innerLNode = gltf.nodes.find((n) => n.name === 'Eye_L_Inner');
  const innerLMesh = gltf.meshes[innerLNode.mesh];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const prim of innerLMesh.primitives) {
    const acc = gltf.accessors[prim.attributes.POSITION];
    if (acc.min && acc.max) {
      minX = Math.min(minX, acc.min[0]);
      maxX = Math.max(maxX, acc.max[0]);
      minY = Math.min(minY, acc.min[1]);
      maxY = Math.max(maxY, acc.max[1]);
    }
  }
  near((maxX - minX) / 2, 0.01538, 0.0012, `${filename} Eye_L_Inner radiusX`);
  near((maxY - minY) / 2, 0.01538, 0.0012, `${filename} Eye_L_Inner radiusY`);
}

// 1. Validate both Reiko G8F and Davlet GLB rigs
checkGlb('eyes_reiko.glb', ['Mat_Eye', 'Mat_Cornea']);
checkGlb('eyes_davlet.glb', ['Mat_Iris', 'Mat_Cornea']);

// 2. Verify Reiko textures & all registered Davlet pattern WebPs exist
for (const rel of ['assets/eyes/reiko/luna-eye-d.webp', 'assets/eyes/reiko/g8f-eye-bump.webp']) {
  assert.ok(fs.existsSync(path.join(root, 'public', rel)), `Missing ${rel}`);
}
const settings = loadTs('lib/eye/settings.ts');
for (const pat of settings.EYE_PATTERNS) {
  const full = path.join(root, 'public', pat.url.replace(/^\//, ''));
  assert.ok(fs.existsSync(full), `Missing iris pattern texture: ${pat.url}`);
}

// 3. Verify coerceEye validation
assert.deepEqual(settings.coerceEye(null), settings.DEFAULT_EYE);
assert.deepEqual(settings.coerceEye('garbage'), settings.DEFAULT_EYE);
const clamped = settings.coerceEye({
  useGlbEye: false,
  eyeModel: 'invalid',
  patternId: 'nonexistent',
  irisColorL: 'not-a-hex',
  irisColorR: '#ff0000',
  heterochromia: true,
  irisSize: 99,
  pupilSize: -5,
  gazePitch: 45,
  gazeYaw: -90,
  corneaGloss: 5,
  scleraTint: '#123',
  irisGlow: 10,
});
assert.equal(clamped.useGlbEye, false);
assert.equal(clamped.eyeModel, settings.DEFAULT_EYE.eyeModel);
assert.equal(clamped.patternId, settings.DEFAULT_EYE.patternId);
assert.equal(clamped.irisColorL, settings.DEFAULT_EYE.irisColorL);
assert.equal(clamped.irisColorR, '#ff0000');
assert.equal(clamped.irisSize, settings.EYE_LIMITS.irisSize[1]);
assert.equal(clamped.pupilSize, settings.EYE_LIMITS.pupilSize[0]);
assert.equal(clamped.gazePitch, settings.EYE_LIMITS.gazePitch[1]);
assert.equal(clamped.gazeYaw, settings.EYE_LIMITS.gazeYaw[0]);
assert.equal(clamped.corneaGloss, settings.EYE_LIMITS.corneaGloss[1]);
assert.equal(clamped.scleraTint, settings.DEFAULT_EYE.scleraTint);
assert.equal(clamped.irisGlow, settings.EYE_LIMITS.irisGlow[1]);

console.log('PASS: eyes_reiko.glb + eyes_davlet.glb hierarchy/pivots/radius, textures, coerceEye validation');
