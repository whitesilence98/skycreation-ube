// Run: node scripts/export_skeleton.cjs [outfile] [--app]
//
// Two skeletons, same writer, so they can sit side by side in Blender:
//
//   default  the authentic 149-bone XP32 rig, read from
//            `docs/reference/xp32_blender.json` — dumped from Blender's own
//            `XP32_Skeleton`. This is the one to animate against.
//
//   --app    all clothing-backed SkeletonRegistry bones, actual parents, full rest axes.
//            Not the union of every asynchronously loaded part.
//
// Written by hand rather than with `GLTFExporter`: the exporter runs every node
// name through `PropertyBinding.sanitizeNodeName`, turning `NPC L Hand [LHnd]`
// into `NPC_L_Hand__LHnd_`. A skeleton reference whose names no longer match is
// useless for comparison or retargeting.
//
// Frame: both sources are converted to Blender world (z-up, metres) first, then
// the one transform Blender's glTF importer inverts is applied, (x,y,z) ->
// (x, z, -y). Round-tripping through the importer therefore lands a bone exactly
// where the source put it.
//
// ponytail: fixture mode has heads only; use --app for full source axes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const APP = process.argv.includes('--app');
/* `--all` (implies --app): also register every bone-bearing preset mesh, so the
   registry covers body/hands/feet/head/eyes/hair, not just one clothing mesh. */
const ALL = process.argv.includes('--all');
/* `--constants`: keep only the names the four skeleton.ts tables mention
   (XP32_CANONICAL_PARENTS keys+values, SKELETON_WEIGHT_SCALES keys,
   HEAD_BONE, FOOT_BONES). Registry still supplies rest transforms. */
const CONSTANTS = process.argv.includes('--constants');
/* `--drop-clothing`: register every part mesh, then remove the names the
   clothing mesh supplies. Those 297 names are all shared with body/hands/feet,
   so skipping the clothing file alone changes nothing. */
const DROP_CLOTHING = process.argv.includes('--drop-clothing');
/* `--body`: build from the base body mesh alone — the app's "no clothing"
   skeleton. Clothing NIFs restate body bone names, so they add none. */
const BODY = process.argv.includes('--body');
const CLOTHING = 'public/assets/preset-pack/cache/clothingMesh/clothingMesh-12830012ce1848c0-mesh.json';
function clothingNames() {
  const json = JSON.parse(fs.readFileSync(CLOTHING, 'utf8'));
  return new Set(json.bones.map((b) => b.name || b.n));
}
const FIXTURE = 'docs/reference/xp32_blender.json';

/* `meshFrameMatrix('head')` constants. Render space -> Blender world:
     bx = tx                      bz = ty + CZ*S
     by = -(tz + CY*S)
   The Y negation is the NIF reflection; the two constants restore the NIF
   authoring centre the frame subtracted. */
const S = 0.01288;
const CY = 1.0;
const CZ = 120.73;

const toGltf = ([x, y, z]) => [x, z, -y];

function orderedFrom(rig, names) {
  /* Parents before children. */
  const ordered = [];
  const placed = new Set();
  while (ordered.length < names.length) {
    const before = ordered.length;
    for (const name of names) {
      if (placed.has(name)) continue;
      const parent = rig[name].parent;
      if (parent && rig[parent] && !placed.has(parent)) continue;
      placed.add(name);
      ordered.push(name);
    }
    assert.ok(ordered.length > before, 'parent graph has a cycle');
  }
  return ordered;
}

function fixtureRig() {
  const rig = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
  const names = Object.keys(rig);
  assert.equal(names.length, 149, `fixture bone count ${names.length}`);
  for (const name of names) {
    const b = rig[name];
    assert.ok(Array.isArray(b.head) && b.head.every(Number.isFinite), `${name} head`);
    if (b.parent) assert.ok(rig[b.parent], `${name} parent ${b.parent} missing`);
  }
  return { rig, names };
}

/* XP32_CANONICAL_PARENTS and SKELETON_WEIGHT_SCALES come from the module;
   HEAD_BONE and FOOT_BONES are module-private, so scrape their literals with
   anchored patterns rather than duplicating the strings. */
function constantNames(parents, scales) {
  const src = fs.readFileSync('lib/character/skeleton.ts', 'utf8');
  const head = src.match(/const HEAD_BONE = '([^']+)'/);
  const feet = src.match(/const FOOT_BONES = (\[[\s\S]*?\]) as const/);
  assert.ok(head && feet, 'HEAD_BONE / FOOT_BONES literal not found');
  return new Set([
    ...Object.keys(parents),
    ...Object.values(parents),
    ...Object.keys(scales),
    head[1],
    ...[...feet[1].matchAll(/'([^']+)'/g)].map((m) => m[1]),
  ]);
}

function appRig() {
  /* Minimal .ts loader: the registry module is TypeScript and imports `three`. */
  const ts = require('typescript');
  const vm = require('node:vm');
  const cache = new Map();
  const load = (name) => {
    const normalized = name.replace(/\\/g, '/').replace(/\.ts$/, '');
    if (cache.has(normalized)) return cache.get(normalized).exports;
    const module = { exports: {} };
    cache.set(normalized, module);
    const source = ts.transpileModule(fs.readFileSync(normalized + '.ts', 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const currentDir = path.dirname(normalized);
    const sandbox = {
      module, exports: module.exports, console, process, URLSearchParams, Symbol, Math, Date,
      Map, Set, WeakMap, Array, Object, Float32Array, Float64Array, Uint8Array, Uint16Array,
      Uint32Array, Number, JSON, Error, TypeError, RangeError, isNaN, isFinite, parseFloat,
      require: (id) => {
        if (id === 'three') return require('three');
        if (id.startsWith('@/')) return load(id.slice(2));
        if (id.startsWith('./') || id.startsWith('../')) return load(path.join(currentDir, id));
        return require(id);
      },
    };
    vm.runInNewContext(source, sandbox);
    return module.exports;
  };

  const THREE = require('three');
  const skeletonModule = load('lib/character/skeleton');
  const { SkeletonRegistry, XP32_CANONICAL_PARENTS, SKELETON_WEIGHT_SCALES } = skeletonModule;
  const registry = new SkeletonRegistry('head');
  const registerFile = (file) =>
    registry.register(JSON.parse(fs.readFileSync(file, 'utf8')).bones);
  /* `--body` starts from a base body mesh instead of clothing: that is what
     "no clothing" means to the app, since the clothing NIF repeats bone names
     the body already declares and contributes none of its own. */
  const MESH_DIR = 'public/assets/preset-pack/meshes';
  if (BODY) {
    const file = fs.readdirSync(MESH_DIR).filter((f) => /^bodyMesh.*\.json$/.test(f)).sort()[0];
    assert.ok(file, 'no body mesh found');
    registerFile(path.join(MESH_DIR, file));
    console.log('body mesh: ' + file);
  } else {
    registerFile(
      'public/assets/preset-pack/cache/clothingMesh/clothingMesh-12830012ce1848c0-mesh.json',
    );
  }
  if (ALL || CONSTANTS) {
    /* Every preset mesh that carries bone data. The registry shares bones by
       name, so the union adds only what the clothing mesh lacked (fingers,
       breast chain, anatomy, hair helpers). */
    let n = 0;
    for (const file of fs.readdirSync(MESH_DIR).sort()) {
      if (!file.endsWith('.json')) continue;
      const json = JSON.parse(fs.readFileSync(path.join(MESH_DIR, file), 'utf8'));
      if (!Array.isArray(json.bones) || json.bones.length === 0) continue;
      registry.register(json.bones);
      n++;
    }
    console.log('union meshes: ' + n + ' extra part meshes');
  }

  /* The four tables are not all exported: HEAD_BONE / FOOT_BONES are module
     locals, so read them from source rather than duplicating the strings. */
  /* `keep` is an allow-list (constants mode). `drop` is the opposite:
     keep everything the registry has except these names. */
  const keep = CONSTANTS ? constantNames(XP32_CANONICAL_PARENTS, SKELETON_WEIGHT_SCALES) : null;
  const drop = DROP_CLOTHING ? clothingNames() : null;
  const wanted = (name) => (keep ? keep.has(name) : true) && !(drop && drop.has(name));
  if (keep) {
    const present = [...keep].filter((n) => registry.byName.has(n));
    console.log('constants: ' + keep.size + ' names, ' + present.length + ' present in registry');
    const absent = [...keep].filter((n) => !registry.byName.has(n));
    if (absent.length) console.log('absent: ' + absent.join(', '));
  }
  if (drop) {
    const n = [...drop].filter((name) => registry.byName.has(name)).length;
    console.log('dropping clothing names: ' + n + ' of ' + drop.size);
  }


  // Conjugate the NIF reflected frame on both sides, not position alone.
  const basis = new THREE.Matrix4().set(1/S,0,0,0, 0,0,1/S,0, 0,1/S,0,0, 0,0,0,1);
  const offset = new THREE.Matrix4().makeTranslation(0,CZ*S,CY*S);
  const rig = {};
  let scaled = 0;
  for (const [name,bone] of registry.byName) {
    if (!wanted(name)) continue;
    /* A kept bone whose parent was filtered out re-attaches to its nearest
       kept ancestor, so the hierarchy stays a single connected tree. */
    let parentBone = bone.parent;
    while (parentBone instanceof THREE.Bone && !wanted(parentBone.name)) {
      parentBone = parentBone.parent;
    }
    const matrix = offset.clone().multiply(registry.restWorld(name)).multiply(basis);
    const p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();
    matrix.decompose(p,q,s);
    /* Part meshes beyond the clothing reference can carry authored bone scale
       (e.g. NPC *MagicNode*). glTF nodes here are TRS-only, so the scale is
       dropped; flag it rather than failing the whole export. */
    if (!s.toArray().every(v=>Math.abs(v-1)<1e-4)) scaled++;
    const rigid=new THREE.Matrix4().compose(p,q.normalize(),new THREE.Vector3(1,1,1));
    rig[name]={parent:parentBone instanceof THREE.Bone?parentBone.name:null,
      head:[p.x,-p.z,p.y],world:rigid.toArray()};
  }
  if (scaled) console.log('non-unit rest scale dropped: '+scaled+' bones');
  console.log('app registry: '+registry.byName.size+' bones, full rest orientations');
  return {rig,names:Object.keys(rig)};
}

const THREE = require('three');
const { rig, names } = APP || ALL || CONSTANTS || DROP_CLOTHING || BODY ? appRig() : fixtureRig();
const ordered = orderedFrom(rig, names);
const world = new Map(ordered.map(name=>[name,rig[name].world
  ?new THREE.Matrix4().fromArray(rig[name].world)
  :new THREE.Matrix4().makeTranslation(...toGltf(rig[name].head))]));

/* node 0 = placeholder skinned mesh, node 1 = armature root, then the bones. */
const MESH_NODE = 0;
const ROOT_NODE = 1;
const index = new Map(ordered.map((name, i) => [name, ROOT_NODE + 1 + i]));

const nodes = [
  { name: 'SkeletonProxy', mesh: 0, skin: 0 },
  { name: 'SkeletonRoot', children: [] },
];
for (const name of ordered) {
  const parent = rig[name].parent;
  const w = world.get(name);
  const local=parent?world.get(parent).clone().invert().multiply(w):w;
  const p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();
  local.decompose(p,q,s);
  nodes.push({name,translation:p.toArray(),rotation:q.normalize().toArray()});
  const parentNode = parent ? index.get(parent) : ROOT_NODE;
  (nodes[parentNode].children ??= []).push(index.get(name));
}

/* Full inverse world bind, including rest rotation. */
const ibm = new Float32Array(ordered.length * 16);
ordered.forEach((name, i) => {
  world.get(name).clone().invert().toArray(ibm,i*16);
});

/* One degenerate triangle rather than a point: loaders only build a SkinnedMesh
   for triangle primitives, and glTF only builds an Armature for skin joints —
   without this Blender imports the hierarchy as Empties. */
const bin = [];
const floats = (values) => {
  const buf = Buffer.alloc(values.length * 4);
  values.forEach((v, i) => buf.writeFloatLE(v, i * 4));
  bin.push(buf);
};
const ushorts = (values) => {
  const buf = Buffer.alloc(values.length * 2);
  values.forEach((v, i) => buf.writeUInt16LE(v, i * 2));
  bin.push(buf);
};
floats([0, 0, 0, 0, 0, 0, 0, 0, 0]);          // POSITION, view 0
ushorts(Array(12).fill(0));                   // JOINTS_0, view 1
floats([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]); // WEIGHTS_0, view 2
bin.push(Buffer.from(ibm.buffer, ibm.byteOffset, ibm.byteLength)); // view 3
ushorts([0, 1, 2]);                           // indices, view 4

/* GLB chunks are 4-byte aligned. */
const views = [];
let size = 0;
for (const data of bin) {
  if (size % 4) size += 4 - (size % 4);
  views.push({ buffer: 0, byteOffset: size, byteLength: data.length });
  size += data.length;
}
const binChunk = Buffer.alloc(size + ((4 - (size % 4)) % 4));
for (let i = 0; i < bin.length; i++) bin[i].copy(binChunk, views[i].byteOffset);

const gltf = {
  asset: { version: '2.0', generator: `cckit export_skeleton.cjs${APP ? ' --app' : ''}` },
  scene: 0,
  scenes: [{ nodes: [MESH_NODE, ROOT_NODE] }],
  nodes,
  meshes: [
    {
      name: 'SkeletonProxy',
      primitives: [
        { attributes: { POSITION: 0, JOINTS_0: 1, WEIGHTS_0: 2 }, mode: 4, material: 0, indices: 4 },
      ],
    },
  ],
  materials: [{ name: 'placeholder', pbrMetallicRoughness: {} }],
  skins: [
    {
      name: 'XP32',
      skeleton: ROOT_NODE,
      joints: ordered.map((name) => index.get(name)),
      inverseBindMatrices: 3,
    },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 3, type: 'VEC3', min: [0, 0, 0], max: [0, 0, 0] },
    { bufferView: 1, componentType: 5123, count: 3, type: 'VEC4' },
    { bufferView: 2, componentType: 5126, count: 3, type: 'VEC4' },
    { bufferView: 3, componentType: 5126, count: ordered.length, type: 'MAT4' },
    { bufferView: 4, componentType: 5123, count: 3, type: 'SCALAR' },
  ],
  bufferViews: views,
  buffers: [{ byteLength: binChunk.length }],
};

const jsonChunk = Buffer.from(JSON.stringify(gltf), 'utf8');
const jsonPadded = Buffer.alloc(jsonChunk.length + ((4 - (jsonChunk.length % 4)) % 4), 0x20);
jsonChunk.copy(jsonPadded);
const header = Buffer.alloc(12);
header.write('glTF', 0, 'ascii');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + jsonPadded.length + 8 + binChunk.length, 8);
const jsonHeader = Buffer.alloc(8);
jsonHeader.writeUInt32LE(jsonPadded.length, 0);
jsonHeader.writeUInt32LE(0x4e4f534a, 4);
const binHeader = Buffer.alloc(8);
binHeader.writeUInt32LE(binChunk.length, 0);
binHeader.writeUInt32LE(0x004e4942, 4);
const bytes = Buffer.concat([header, jsonHeader, jsonPadded, binHeader, binChunk]);

const fallback = BODY ? 'cckit-skeleton-body.glb'
  : DROP_CLOTHING ? 'cckit-skeleton-noclothing.glb'
  : CONSTANTS ? 'cckit-skeleton-constants.glb'
  : ALL ? 'cckit-skeleton-all.glb'
  : APP ? 'cckit-skeleton-app.glb' : 'cckit-skeleton.glb';
const out = process.argv[2] && !process.argv[2].startsWith('--')
  ? process.argv[2]
  : path.join(os.homedir(), 'Desktop', fallback);
fs.writeFileSync(out, bytes);

/* Re-read and assert the properties that make it loadable and matchable. */
const doc = JSON.parse(bytes.toString('utf8', 20, 20 + jsonPadded.length));
assert.equal(doc.skins[0].joints.length, ordered.length, 'skin joint count');
assert.equal(doc.scenes[0].nodes.length, 2, 'two scene roots');
assert.deepEqual(doc.nodes.slice(2).map((n) => n.name), ordered, 'names diverge from source');
assert.equal(doc.nodes.filter((n) => n.scale).length, 0, 'a node carries scale');

/* Compose each joint's world from its TRS chain and compare to the source. */
const parentOf = new Map();
doc.nodes.forEach((n, i) => (n.children || []).forEach((c) => parentOf.set(c, i)));
let worst = 0;
let worstAt = '';
for (const name of ordered) {
  const chain = [];
  for (let at = index.get(name); at !== undefined; at = parentOf.get(at)) chain.push(at);
  const got=new THREE.Matrix4();
  for(const at of chain.reverse()){
    const n=doc.nodes[at];
    got.multiply(new THREE.Matrix4().compose(
      new THREE.Vector3().fromArray(n.translation??[0,0,0]),
      new THREE.Quaternion().fromArray(n.rotation??[0,0,0,1]),new THREE.Vector3(1,1,1)));
  }
  const expected=world.get(name);
  const err=Math.max(...got.elements.map((v,i)=>Math.abs(v-expected.elements[i])));
  const bind=got.clone().multiply(new THREE.Matrix4().fromArray(ibm,index.get(name)*16-32));
  assert.ok(Math.max(...bind.elements.map((v,i)=>Math.abs(v-(i%5===0?1:0))))<1e-5,
    name+' bind matrix mismatch');
  if (err > worst) {
    worst = err;
    worstAt = name;
  }
}
assert.ok(worst < 1e-6, `bone ${worstAt} off source by ${worst.toExponential(2)}m`);

const usingRegistry = APP || ALL || CONSTANTS || DROP_CLOTHING;
if (!usingRegistry) {
  const headZ = rig['NPC Head [Head]'].head[2];
  assert.ok(headZ > 1.2 && headZ < 2.0, `head height ${headZ.toFixed(3)}m — not metric`);
} else if (APP) {
  assert.equal(ordered.length,297,'all clothing-backed registry bones exported');
}

console.log(
  `${path.basename(out)}: ${doc.nodes.length} nodes, ${ordered.length} joints, ` +
    `max error ${worst.toExponential(1)}m, ${(bytes.length / 1024).toFixed(0)}KB -> ${out}`,
);
