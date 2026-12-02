// Run: node scripts/check_animation_switch.cjs
// The untested link: AnimationDirector's swap path. Same mixer call the effect
// makes (`clipAction` on a clip retargeted from animations.glb onto the live
// registry) must move the rig, and dropping back to the base pose must restore it.
// If this passes, a POSES choice cannot silently render nothing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const vm = require('node:vm');

const cache = new Map();
function load(name) {
  const normalized = name.replace(/\\/g, '/').replace(/\.ts$/, '');
  if (cache.has(normalized)) return cache.get(normalized).exports;
  const module = { exports: {} }; cache.set(normalized, module);
  const source = ts.transpileModule(fs.readFileSync(normalized + '.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const dir = path.dirname(normalized);
  vm.runInNewContext(source, {
    module, exports: module.exports, console, process, Symbol, Math, Date, Map, Set, WeakMap,
    Array, Object, Float32Array, Float64Array, Uint8Array, Uint16Array, Uint32Array,
    Number, JSON, Error, TypeError, RangeError, isNaN, isFinite, Promise, URL,
    require: (id) => (id === 'three' ? require('three')
      : id === 'three-stdlib' ? null
        : id.startsWith('@/') ? load(id.slice(2))
          : id.startsWith('.') ? load(path.join(dir, id))
            : require(id)),
  });
  return module.exports;
}

const THREE = require('three');
const { SkeletonRegistry } = load('lib/character/skeleton');
const { retargetGlbClipToRegistry } = load('lib/animations/glbClipRetarget');

const mesh = JSON.parse(fs.readFileSync('public/assets/preset-pack/cache/clothingMesh/clothingMesh-12830012ce1848c0-mesh.json', 'utf8'));
const registry = new SkeletonRegistry('head');
registry.register(mesh.bones);

/* ---------- animations.glb -> three scene (same parse as check_glb_selfie) ---------- */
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
for (const r of doc.scenes[doc.scene || 0].nodes) scene.add(objects[r]);

/* Tracks bind by uuid: XP32 names contain `[`/`]` syntax. */
function glbClip(name) {
  const anim = doc.animations.find((a) => a.name === name);
  assert.ok(anim, `animations.glb has ${name}`);
  let duration = 0;
  const tracks = [];
  for (const ch of anim.channels) {
    if (ch.target.path !== 'rotation') continue;
    const sampler = anim.samplers[ch.sampler];
    const times = readAccessor(sampler.input);
    const values = readAccessor(sampler.output);
    duration = Math.max(duration, times[times.length - 1]);
    tracks.push(new THREE.QuaternionKeyframeTrack(
      `${objects[ch.target.node].uuid}.quaternion`, Array.from(times), Array.from(values)));
  }
  return new THREE.AnimationClip(name, duration, tracks);
}

const hand = registry.byName.get('NPC L Hand [LHnd]');
const worldHand = () => hand.getWorldPosition(new THREE.Vector3());

/* Mirror AnimationDirector: mixer holds a base pose action, then the user
   switches to a retargeted clip. Both weights must be exclusive, exactly as
   the effect sets them (pose 0, locomotion 1). */
const mixer = new THREE.AnimationMixer(registry.group);
const basePose = new THREE.AnimationClip('Pose_rest', 1, []);
const poseAction = mixer.clipAction(basePose);
poseAction.play();
poseAction.setEffectiveWeight(1);
mixer.update(0);
registry.updateWorld();

const switchTo = (name, id) => {
  const source = glbClip(name);
  const clip = retargetGlbClipToRegistry(scene, source, registry, id);
  assert.ok(clip, `${id}: clip built`);
  poseAction.setEffectiveWeight(0);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopRepeat, Infinity);
  action.enabled = true;
  action.setEffectiveWeight(1);
  action.play();
  mixer.update(0.5);
  registry.updateWorld();
  const moved = worldHand();
  action.stop();
  mixer.uncacheClip(clip);
  return { clip, moved };
};

const restHand = worldHand();

const a = switchTo('Selfie', 'selfie');
assert.ok(a.moved.distanceTo(restHand) > 0.3,
  `selfie failed to move the hand: ${a.moved.distanceTo(restHand).toFixed(3)}m`);
assert.ok(a.clip.tracks.length >= 5, `selfie tracks ${a.clip.tracks.length}`);

const b = switchTo('mt_idle', 'mt_idle');
assert.ok(b.clip.tracks.length >= 5, `mt_idle tracks ${b.clip.tracks.length}`);

const c = switchTo('mt_runforward', 'mt_runforward');
assert.ok(c.moved.distanceTo(restHand) > 0.1,
  `mt_runforward failed to move the hand: ${c.moved.distanceTo(restHand).toFixed(3)}m`);

/* Returning to the base pose must restore the rest hand: a leaked clip weight
   would leave the arm stranded away from the body. */
poseAction.setEffectiveWeight(1);
mixer.update(0.1);
registry.updateWorld();
const back = worldHand();
assert.ok(back.distanceTo(restHand) < 0.005,
  `base pose did not restore after clip (hand off by ${back.distanceTo(restHand).toFixed(3)}m)`);

console.log(`selfie hand displaces ${a.moved.distanceTo(restHand).toFixed(3)}m; base pose restores to ${back.distanceTo(restHand).toFixed(4)}m`);
console.log('animation switch path: ok');
