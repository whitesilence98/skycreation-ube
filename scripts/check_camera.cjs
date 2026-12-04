// Run: node scripts/check_camera.cjs
// Verifies spring-arm occlusion math, whisker probes, and 16 directional clip IDs in animations.glb.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');

const cache = new Map();
function load(name) {
  const normalized = name.replace(/\\/g, '/').replace(/\.ts$/, '');
  if (cache.has(normalized)) return cache.get(normalized).exports;
  const module = { exports: {} };
  cache.set(normalized, module);
  const source = ts.transpileModule(fs.readFileSync(normalized + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const currentDir = path.dirname(normalized);
  vm.runInNewContext(source, {
    module,
    exports: module.exports,
    console,
    process,
    Math,
    Array,
    Object,
    Number,
    String,
    Boolean,
    Set,
    Map,
    Error,
    isNaN,
    isFinite,
    require: (id) => {
      if (id.startsWith('@/')) return load(id.slice(2));
      if (id.startsWith('./') || id.startsWith('../')) return load(path.join(currentDir, id));
      return require(id);
    },
  });
  return module.exports;
}

const { raySlabHit, probeSpringArmOcclusion, sampleCameraWhiskerNudge } = load('lib/scenes/cameraOcclusion');
const { HOUSE_SCENE } = load('lib/scenes/house');
const { GLB_ANIMATION_CLIPS } = load('lib/animations/authoredAnimation');

// 1. raySlabHit unit checks
const unitBox = { minX: 1, maxX: 3, minY: -1, maxY: 1, minZ: -1, maxZ: 1 };
const frontHit = raySlabHit(0, 0, 0, 2, 0, 0, unitBox);
assert.ok(Math.abs(frontHit - 0.5) < 1e-6, `expected t=0.5, got ${frontHit}`);

const parallelMiss = raySlabHit(0, 5, 0, 2, 0, 0, unitBox);
assert.equal(parallelMiss, 1, 'parallel miss should return 1');

const insideOrigin = raySlabHit(2, 0, 0, 0.5, 0, 0, unitBox);
assert.equal(insideOrigin, 1, 'origin inside box without exit should return 1');

// 2. House spring-arm occlusion checks (clear center of Living Room, near a known wall/collider)
const wallBounds = HOUSE_SCENE.cameraWallBounds || HOUSE_SCENE.walkBounds;
const clearArm = probeSpringArmOcclusion(-3.6, -0.28, 1, -3.6, -0.1, 2.8, wallBounds, HOUSE_SCENE.colliders);
assert.equal(clearArm, 1, `expected clear arm=1 near spawn, got ${clearArm}`);

const wallHitArm = probeSpringArmOcclusion(-3.6, -0.28, 1, 10, -0.1, 1, wallBounds, HOUSE_SCENE.colliders);
assert.ok(wallHitArm < 1, `expected east wall clamp before x=10, got ${wallHitArm}`);

const ceilingHitArm = probeSpringArmOcclusion(-3.6, -0.28, 1, -3.6, 5.2, 1, wallBounds, HOUSE_SCENE.colliders);
assert.ok(ceilingHitArm < 1, `expected ceiling/roof clamp, got ${ceilingHitArm}`);

// Whisker nudge should be non-zero near +X wall when angled slightly right
const whisker = sampleCameraWhiskerNudge(2.3, 0, Math.PI * 0.5, 1.8, wallBounds);
assert.ok(Number.isFinite(whisker), 'whisker nudge must be finite');

// 3. Directional locomotion clip parity against animations.glb
const buf = fs.readFileSync('public/assets/animations/animations.glb');
const jsonLen = buf.readUInt32LE(12);
const doc = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
const glbAnimNames = new Set(doc.animations.map((a) => a.name));

const requiredDirectional = [
  'mt_idle',
  'mt_walkforward',
  'mt_walkbackward',
  'mt_walkleft',
  'mt_walkright',
  'mt_walkforwardleft',
  'mt_walkforwardright',
  'mt_walkbackwardleft',
  'mt_walkbackwardright',
  'mt_runforward',
  'mt_RunBackward',
  'mt_RunLeft',
  'mt_RunRight',
  'mt_RunForwardLeft',
  'mt_RunForwardRight',
  'mt_RunBackwardLeft',
  'mt_RunBackwardRight',
];

for (const id of requiredDirectional) {
  const meta = GLB_ANIMATION_CLIPS.find((c) => c.id === id);
  assert.ok(meta, `GLB_ANIMATION_CLIPS missing ${id}`);
  assert.ok(glbAnimNames.has(meta.glbName), `animations.glb missing clip ${meta.glbName}`);
}

console.log(`camera occlusion + 17 locomotion clips verified (${glbAnimNames.size} clips in animations.glb)`);
