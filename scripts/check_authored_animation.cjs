// Run: node scripts/check_authored_animation.cjs
// Asserts the authored XP32 clips actually move the registry and stay clear of the hip.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');

const cache = new Map();
function load(name) {
  const normalized = name.replace(/\\/g, '/').replace(/\.ts$/, '');
  if (normalized.endsWith('.json')) return JSON.parse(fs.readFileSync(normalized, 'utf8'));
  if (cache.has(normalized)) return cache.get(normalized).exports;
  const module = { exports: {} }; cache.set(normalized, module);
  const source = ts.transpileModule(fs.readFileSync(normalized + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const currentDir = path.dirname(normalized);
  vm.runInNewContext(source, {
    module, exports: module.exports, console, process, URLSearchParams, Symbol, Math, Date, Map, Set, WeakMap, Array, Object, Float32Array, Number, JSON, Error, TypeError, RangeError, isNaN, isFinite,
    require: (id) => {
      if (id === 'three') return require('three');
      if (id.endsWith('.json')) {
        const p = id.startsWith('@/') ? id.slice(2) : path.join(currentDir, id);
        const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
        return { default: parsed, ...parsed };
      }
      if (id.startsWith('@/')) return load(id.slice(2));
      if (id.startsWith('./') || id.startsWith('../')) return load(path.join(currentDir, id));
      return require(id);
    },
  });
  return module.exports;
}

const THREE = require('three');
const { SkeletonRegistry } = load('lib/character/skeleton');
const { buildAuthoredClip, AUTHORED_ANIMATION_IDS } = load('lib/animations/authoredAnimation');
const { AUTHORED_CLIPS } = load('lib/character/authoredClips');

const mesh = JSON.parse(fs.readFileSync('public/assets/preset-pack/cache/clothingMesh/clothingMesh-12830012ce1848c0-mesh.json', 'utf8'));
const registry = new SkeletonRegistry('head');
registry.register(mesh.bones);
assert.ok(registry.byName.size > 250, 'registry has the full bone set');

// 1. Every authored bone exists in the registry; a typo would silently do nothing.
for (const [id, def] of Object.entries(AUTHORED_CLIPS)) {
  for (const motion of def.motions) {
    assert.ok(registry.byName.has(motion.bone), `${id}: unknown bone ${motion.bone}`);
    assert.ok(registry.restPose(motion.bone), `${id}: no rest pose for ${motion.bone}`);
  }
}

// 2. Both clips bake to real tracks.
const probe = ['NPC L Hand [LHnd]', 'NPC Head [Head]', 'NPC L UpperArm [LUar]', 'NPC L Forearm [LLar]'];
const worldPos = (name) => {
  const bone = registry.byName.get(name);
  if (!bone) return null;
  return bone.getWorldPosition(new THREE.Vector3());
};

for (const id of AUTHORED_ANIMATION_IDS) {
  const clip = buildAuthoredClip(id, registry);
  assert.ok(clip, `${id}: clip built`);
  assert.ok(clip.tracks.length >= 5, `${id}: ${clip.tracks.length} tracks (expected >= 5)`);
  assert.ok(clip.duration > 0.5, `${id}: duration ${clip.duration}`);
  for (const track of clip.tracks) {
    assert.ok(track.name.endsWith('.quaternion'), `${id}: only quaternion tracks, got ${track.name}`);
    assert.equal(track.times.length, track.values.length / 4, `${id}: ${track.name} stride`);
  }

  // 3. Playback actually moves the rig and hands stay clear of the hip.
  const mixer = new THREE.AnimationMixer(registry.group);
  const action = mixer.clipAction(clip);

  /* Rest reference: frame 0 of a clip already holds its constant pose, so
     comparing frames to frame 0 would only measure the oscillation. Deviation
     from rest is what proves the pose itself applied. */
  const restAt = new Map();
  registry.reset();
  registry.updateWorld();
  for (const n of probe) {
    const p = worldPos(n);
    if (p) restAt.set(n, p.clone());
  }

  action.play();

  const samples = 24;
  const deltas = new Map(probe.map((n) => [n, 0]));
  let minHandToPelvis = Infinity;

  for (let i = 0; i <= samples; i++) {
    mixer.setTime((i / samples) * clip.duration);
    registry.updateWorld();
    const pel = worldPos('NPC Pelvis [Pelv]');
    const hand = worldPos('NPC L Hand [LHnd]');
    if (pel && hand) minHandToPelvis = Math.min(minHandToPelvis, hand.distanceTo(pel));
    for (const n of probe) {
      const p = worldPos(n);
      const rest = restAt.get(n);
      if (p && rest) deltas.set(n, Math.max(deltas.get(n), p.distanceTo(rest)));
    }
  }
  mixer.stopAllAction();
  registry.reset();
  registry.updateWorld();

  const moved = [...deltas.entries()].filter(([, d]) => d > 0.02);
  assert.ok(moved.length > 0, `${id}: no probe deviated >2cm from rest (${[...deltas].map(([n, d]) => `${n}=${d.toFixed(3)}`).join(', ')})`);
  assert.ok(minHandToPelvis > 0.12, `${id}: left hand reaches ${minHandToPelvis.toFixed(3)}m from the pelvis`);
  assert.ok(isFinite(minHandToPelvis), `${id}: hand/pelvis measured`);

  console.log(`  ${id}: tracks=${clip.tracks.length} dur=${clip.duration}s vsRest=${moved.map(([n, d]) => `${n.split('[')[0].trim()}:${d.toFixed(2)}m`).join(' ')} minHandToPelvis=${minHandToPelvis.toFixed(3)}m`);

  /* The selfie stance only reads as a selfie if the phone hand is up at the
     face. Anything further than 0.30 m from head centre is a different pose. */
  if (id === 'selfie') {
    const mixer2 = new THREE.AnimationMixer(registry.group);
    mixer2.clipAction(clip).play();
    mixer2.setTime(0);
    registry.updateWorld();
    const hand = worldPos('NPC L Hand [LHnd]');
    const head = worldPos('NPC Head [Head]');
    assert.ok(hand && head, 'selfie: hand and head bones exist');
    assert.ok(hand.y > head.y - 0.30, `selfie: hand at y=${hand.y.toFixed(2)}, head y=${head.y.toFixed(2)} — arm is not raised`);
    assert.ok(hand.distanceTo(head) < 0.30, `selfie: hand is ${hand.distanceTo(head).toFixed(3)}m from head centre`);
    assert.ok(hand.z > head.z, `selfie: hand must be in front of the face (hand z=${hand.z.toFixed(2)}, head z=${head.z.toFixed(2)})`);
    mixer2.stopAllAction();
    registry.reset();
    registry.updateWorld();
  }
}

console.log('authored XP32 animation clips: ok');
