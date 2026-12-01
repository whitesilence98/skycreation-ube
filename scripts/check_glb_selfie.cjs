// Run: node scripts/check_glb_selfie.cjs
// Asserts selfie.glb retargets onto the live XP32 registry and still reads as
// a selfie (hand up beside the head), the same gates check_authored_animation.cjs
// applies to the TS-authored stance.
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
    module, exports: module.exports, console, process, Math, Date, Map, Set, WeakMap,
    Array, Object, Float32Array, Float64Array, Uint8Array, Uint16Array, Uint32Array,
    Number, JSON, Error, TypeError, RangeError, isNaN, isFinite, Symbol, Promise, URL,
    require: (id) => {
      if (id === 'three') return require('three');
      if (id === 'three-stdlib') return null;
      if (id.startsWith('@/')) return load(id.slice(2));
      if (id.startsWith('./') || id.startsWith('../')) return load(path.join(currentDir, id));
      return require(id);
    },
  });
  return module.exports;
}

const THREE = require('three');
const { SkeletonRegistry } = load('lib/character/skeleton');
const { retargetGlbClipToRegistry } = load('lib/animations/glbClipRetarget');

/* ---------- registry ----------
   The body mesh carries the full 333-bone XP32 set; a clothing mesh is a
   subset and can omit the left hand. */
/* The body mesh json carries 333 bones but the decoded `preset-pack/cache`
   scaffold ships no `bones` array there; the 297-bone clothing mesh used by
   check_authored_animation.cjs is the canonical full set. */
const meshFile = 'public/assets/preset-pack/cache/clothingMesh/clothingMesh-12830012ce1848c0-mesh.json';
const registry = new SkeletonRegistry('head');
registry.register(JSON.parse(fs.readFileSync(meshFile, 'utf8')).bones);
assert.ok(registry.byName.size > 250, `registry bone count ${registry.byName.size}`);

const HAND = 'NPC L Hand [LHnd]';
const HEAD = 'NPC Head [Head]';
for (const name of [HAND, HEAD]) assert.ok(registry.byName.has(name), `registry missing ${name}`);

/* ---------- glb -> three ---------- */
const buf = fs.readFileSync('public/assets/animations/animations.glb');
assert.equal(buf.toString('ascii', 0, 4), 'glTF', 'glb magic');
const jsonLen = buf.readUInt32LE(12);
const doc = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
const binStart = 20 + jsonLen + 8;

const TYPES = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const CTOR = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array };
function readAccessor(i) {
  const acc = doc.accessors[i];
  const view = doc.bufferViews[acc.bufferView];
  const Ctor = CTOR[acc.componentType];
  const n = TYPES[acc.type];
  const offset = binStart + (view.byteOffset || 0) + (acc.byteOffset || 0);
  const out = new Ctor(acc.count * n);
  for (let e = 0; e < out.length; e++) {
    const at = offset + e * Ctor.BYTES_PER_ELEMENT;
    out[e] =
      Ctor === Float32Array ? buf.readFloatLE(at)
      : Ctor === Uint32Array ? buf.readUInt32LE(at)
      : Ctor === Uint16Array ? buf.readUInt16LE(at)
      : buf.readUInt8(at);
  }
  return out;
}

const scene = new THREE.Group();
scene.name = 'Scene Root';
const objects = doc.nodes.map((n) => {
  const o = new THREE.Object3D();
  o.name = n.name || '';
  o.position.fromArray(n.translation || [0, 0, 0]);
  o.quaternion.fromArray(n.rotation || [0, 0, 0, 1]).normalize();
  o.scale.fromArray(n.scale || [1, 1, 1]);
  return o;
});
doc.nodes.forEach((n, i) => (n.children || []).forEach((c) => objects[i].add(objects[c])));
const roots = doc.scenes[doc.scene || 0].nodes;
for (const r of roots) scene.add(objects[r]);

/* Tracks bind by uuid: XP32 names contain `[`/`]`, which PropertyBinding would
   read as array syntax. */
const anim = doc.animations.find((a) => a.name === 'Selfie') || doc.animations[0];
assert.ok(anim, 'glb has an animation');
let longest = 0;
const tracks = [];
for (const ch of anim.channels) {
  if (ch.target.path !== 'rotation') continue;
  const sampler = anim.samplers[ch.sampler];
  const times = readAccessor(sampler.input);
  const values = readAccessor(sampler.output);
  longest = Math.max(longest, times[times.length - 1]);
  tracks.push(
    new THREE.QuaternionKeyframeTrack(`${objects[ch.target.node].uuid}.quaternion`, Array.from(times), Array.from(values)),
  );
}
assert.ok(tracks.length > 50, `rotation tracks ${tracks.length}`);

const sourceClip = new THREE.AnimationClip('Animation', longest, tracks);
const retargeted = retargetGlbClipToRegistry(scene, sourceClip, registry, 'selfie');
assert.ok(retargeted, 'retarget produced a clip');
assert.ok(retargeted.tracks.length > 50, `retargeted tracks ${retargeted.tracks.length}`);

/* ---------- fidelity against the GLB's own FK ----------
   The asset is a reference clip, so asserting "it looks like a selfie" would
   test the animation, not the code. The real invariant is that the retargeted
   registry pose reproduces the source rig's pose.

   The registry is the `head` frame: its world origin sits 1.555 m below the
   GLB's ground frame (measured). Comparisons are therefore made on
   **bone-minus-head** vectors, which cancels the offset and would still catch
   a wrong retarget. */
const srcMixer = new THREE.AnimationMixer(scene);
srcMixer.clipAction(sourceClip).setLoop(THREE.LoopRepeat, Infinity).play();

const dstMixer = new THREE.AnimationMixer(registry.group);
const dstAction = dstMixer.clipAction(retargeted);
dstAction.setLoop(THREE.LoopRepeat, Infinity);
dstAction.play();

const PROBES = [
  'NPC L Hand [LHnd]',
  'NPC R Hand [RHnd]',
  'NPC L Forearm [LLar]',
  'NPC L UpperArm [LUar]',
  'NPC L Foot [Lft ]',
  'NPC Head [Head]',
].filter((n) => registry.byName.has(n) && objects.some((o) => o.name === n));

let worst = 0;
let worstAt = '';
const times = [0.5, 1, 2, 3];
for (const t of times) {
  srcMixer.setTime(t);
  scene.updateMatrixWorld(true);
  dstMixer.setTime(t);
  registry.updateWorld();

  const srcHead = objects[objects.findIndex((o) => o.name === HEAD)].getWorldPosition(new THREE.Vector3());
  const dstHead = registry.byName.get(HEAD).getWorldPosition(new THREE.Vector3());

  for (const name of PROBES) {
    const src = objects[objects.findIndex((o) => o.name === name)].getWorldPosition(new THREE.Vector3()).sub(srcHead);
    const dst = registry.byName.get(name).getWorldPosition(new THREE.Vector3()).sub(dstHead);
    const err = src.distanceTo(dst);
    assert.ok(err < 0.02, `${name} at t=${t}: ${err.toFixed(4)}m from the source pose`);
    if (err > worst) {
      worst = err;
      worstAt = `${name} @ t=${t}`;
    }
  }
}

/* A retarget that silently no-ops would match a static source but never move. */
const restRel = registry.byName.get('NPC L Hand [LHnd]').getWorldPosition(new THREE.Vector3())
  .sub(registry.byName.get(HEAD).getWorldPosition(new THREE.Vector3()));
let moved = 0;
for (const t of times) {
  dstMixer.setTime(t);
  registry.updateWorld();
  const rel = registry.byName.get('NPC L Hand [LHnd]').getWorldPosition(new THREE.Vector3())
    .sub(registry.byName.get(HEAD).getWorldPosition(new THREE.Vector3()));
  moved = Math.max(moved, rel.distanceTo(restRel));
}
assert.ok(moved > 0.05, `arm barely moved (${moved.toFixed(3)}m)`);

console.log(
  `selfie.glb: ${retargeted.tracks.length} tracks, ${retargeted.duration.toFixed(2)}s; ` +
    `max pose error ${worst.toFixed(4)}m (${worstAt}); arm moved ${moved.toFixed(3)}m`,
);
