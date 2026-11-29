// Run: node scripts/check_animation_switch.cjs
// The untested link: AnimationDirector's swap path. Same mixer call the effect
// makes (`clipAction` on a clip built from the live registry) must move the rig.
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
    Array, Object, Float32Array, Number, JSON, Error, TypeError, RangeError, isNaN, isFinite,
    require: (id) => (id === 'three' ? require('three')
      : id.startsWith('@/') ? load(id.slice(2))
        : id.startsWith('.') ? load(path.join(dir, id))
          : require(id)),
  });
  return module.exports;
}

const THREE = require('three');
const { SkeletonRegistry } = load('lib/character/skeleton');
const { buildAuthoredClip } = load('lib/animations/authoredAnimation');

const mesh = JSON.parse(fs.readFileSync('public/assets/preset-pack/cache/clothingMesh/clothingMesh-12830012ce1848c0-mesh.json', 'utf8'));
const registry = new SkeletonRegistry('head');
registry.register(mesh.bones);

const hand = registry.byName.get('NPC L Hand [LHnd]');
const worldHand = () => hand.getWorldPosition(new THREE.Vector3());

/* Mirror AnimationDirector: mixer holds a base pose action, then the user
   switches to an authored clip. Both weights must be exclusive, exactly as
   the effect sets them (pose 0, locomotion 1). */
const mixer = new THREE.AnimationMixer(registry.group);
const basePose = new THREE.AnimationClip('Pose_rest', 1, []);
const poseAction = mixer.clipAction(basePose);
poseAction.play();
poseAction.setEffectiveWeight(1);
mixer.update(0);
registry.updateWorld();

const switchTo = (id) => {
  const clip = buildAuthoredClip(id, registry);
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

const a = switchTo('selfie');
assert.ok(a.moved.distanceTo(restHand) > 0.3,
  `selfie failed to move the hand: ${a.moved.distanceTo(restHand).toFixed(3)}m`);
assert.ok(a.clip.tracks.length >= 5, `selfie tracks ${a.clip.tracks.length}`);

const b = switchTo('idle-clip');
assert.ok(b.clip.tracks.length >= 5, `idle-clip tracks ${b.clip.tracks.length}`);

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
