// Run: node scripts/check_house_scene.cjs (no browser).
// Verifies the generated house SceneDefinition against the exported GLBs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const root = path.resolve(__dirname, '..'), cache = new Map();
function load(name) {
  const file = path.join(root, name + '.ts');
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} }; cache.set(file, module);
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, { module, exports: module.exports, require: id => id.startsWith('@/') ? load(id.slice(2)) : require(id) }, { filename: file });
  return module.exports;
}

const { HOUSE_SCENE: s } = load('lib/scenes/house');

// 1. Registered
assert.match(fs.readFileSync(path.join(root, 'lib/scenes/registry.ts'), 'utf8'),
  /house:\s*HOUSE_SCENE/, 'house missing from SCENE_REGISTRY');

// 2. GLBs exist and stay inside the web budget
for (const [file, max] of [['house_shell.glb', 40e6], ['house_interactables.glb', 14e6], ['house_ceilings.glb', 1e6]]) {
  const size = fs.statSync(path.join(root, 'public/assets/rooms', file)).size;
  assert.ok(size > 1024 && size < max, `${file} is ${size} bytes`);
}
for (const url of [s.glbUrl, ...(s.extraStages ?? []).map(x => x.url)]) {
  assert.ok(fs.existsSync(path.join(root, 'public', url.replace(/^\//, ''))), 'missing ' + url);
}

// 3. Ceiling toggle is wired to a real stage
assert.ok(s.toggleGroup, 'no toggleGroup');
assert.ok((s.extraStages ?? []).some(x => x.group === s.toggleGroup), 'toggleGroup has no stage');

// 4. Exactly four spawns, inside bounds, clear of every collider
const spawns = [s.spawn, ...(s.extraSpawns ?? [])];
assert.equal(spawns.length, 4);
const MARGIN = 0.24;
for (const { position: [x, , z], yaw } of spawns) {
  assert.ok(Number.isFinite(yaw), 'bad yaw');
  assert.ok(x > s.walkBounds.minX + MARGIN && x < s.walkBounds.maxX - MARGIN, `spawn x ${x} outside bounds`);
  assert.ok(z > s.walkBounds.minZ + MARGIN && z < s.walkBounds.maxZ - MARGIN, `spawn z ${z} outside bounds`);
  for (const c of s.colliders) {
    assert.ok(!(x > c.minX - MARGIN && x < c.maxX + MARGIN && z > c.minZ - MARGIN && z < c.maxZ + MARGIN),
      `spawn ${x},${z} inside collider ${c.id}`);
  }
}

// 5. Hotspots: ids unique, prompt radius never stacks, interact actions complete
const ids = s.hotspots.map(h => h.id);
assert.equal(ids.length, new Set(ids).size, 'duplicate hotspot id');
for (let i = 0; i < s.hotspots.length; i++) {
  for (let j = i + 1; j < s.hotspots.length; j++) {
    const a = s.hotspots[i], b = s.hotspots[j];
    const d = Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]);
    assert.ok(d >= 0.9, `${a.id} and ${b.id} prompts overlap (${d.toFixed(2)} m)`);
  }
  const h = s.hotspots[i];
  if (h.action.kind === 'interact') {
    assert.ok(h.action.interactType && h.action.label, h.id + ' has an empty interact action');
    // A prompt buried inside furniture can never fire: the same AABB pushes the
    // player out, so the ring must sit on clear floor.
    for (const c of s.colliders) {
      assert.ok(!(h.position[0] > c.minX && h.position[0] < c.maxX &&
        h.position[2] > c.minZ && h.position[2] < c.maxZ),
        `${h.id} prompt sits inside collider ${c.id}`);
    }
  }
}
assert.ok(s.hotspots.some(h => h.action.kind === 'interact'), 'no interactable furniture');
assert.ok(s.hotspots.some(h => h.action.kind === 'scene-switch'), 'no scene travel gate');

// 6. Every interact hotspot still names a node that exists in the interactables GLB
const glb = fs.readFileSync(path.join(root, 'public/assets/rooms/house_interactables.glb'));
const names = new Set(JSON.parse(glb.subarray(20, 20 + glb.readUInt32LE(12)).toString('utf8')).nodes.map(n => n.name));
for (const h of s.hotspots) {
  if (h.action.kind === 'interact') assert.ok(names.has(h.id), h.id + ' not in house_interactables.glb');
}

// 7. Flood-fill the 0.1 m grid: every spawn reaches every other spawn
const CELL = 0.1, PAD = 0.22;
const X0 = s.walkBounds.minX, Z0 = s.walkBounds.minZ;
const NX = Math.round((s.walkBounds.maxX - X0) / CELL), NZ = Math.round((s.walkBounds.maxZ - Z0) / CELL);
const blocked = new Uint8Array(NX * NZ);
for (const c of s.colliders) {
  for (let i = 0; i < NX; i++) for (let j = 0; j < NZ; j++) {
    const x = X0 + i * CELL, z = Z0 + j * CELL;
    if (x > c.minX - PAD && x < c.maxX + PAD && z > c.minZ - PAD && z < c.maxZ + PAD) blocked[i * NZ + j] = 1;
  }
}
const cellOf = ([x, , z]) => [Math.round((x - X0) / CELL), Math.round((z - Z0) / CELL)];
function reach(from) {
  const seen = new Uint8Array(NX * NZ), [si, sj] = cellOf(from);
  assert.equal(blocked[si * NZ + sj], 0, 'spawn cell blocked');
  const q = [[si, sj]]; seen[si * NZ + sj] = 1;
  while (q.length) {
    const [i, j] = q.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= NX || nj >= NZ) continue;
      if (seen[ni * NZ + nj] || blocked[ni * NZ + nj]) continue;
      seen[ni * NZ + nj] = 1; q.push([ni, nj]);
    }
  }
  return seen;
}
const from01 = reach(spawns[0].position);
for (const sp of spawns.slice(1)) {
  const [i, j] = cellOf(sp.position);
  assert.equal(from01[i * NZ + j], 1, `spawn ${sp.position[0]},${sp.position[2]} unreachable from spawn 1`);
}

console.log(`PASS: registry, 3 GLBs, ${spawns.length} spawns reachable, ${s.hotspots.length} hotspots, ` +
  `${s.colliders.length} colliders, ceiling group "${s.toggleGroup}"`);
console.log('NOT ASSESSED: rendered appearance, WebP texture decode support in older browsers');
