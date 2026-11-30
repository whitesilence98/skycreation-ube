// Round-trip check for scripts/export_skeleton.cjs (both modes).
//   node scripts/check_exported_skeleton.cjs [file] [--app]
// Loads the GLB with three's GLTFLoader and confirms every bone it carries kept
// its name and landed on the rest recorded in docs/reference/xp32_blender.json.
// The `--app` export is a subset of that fixture, so missing names are expected
// there and the count is read from the file instead of assumed.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const THREE = require('three');
const { GLTFLoader } = require('three-stdlib');

const APP = process.argv.includes('--app');
const rig = JSON.parse(fs.readFileSync('docs/reference/xp32_blender.json', 'utf8'));

/* Blender z-up metres -> glTF y-up metres, i.e. what the loader will report. */
const toGltf = ([x, y, z]) => new THREE.Vector3(x, z, -y);

const file =
  process.argv[2] && !process.argv[2].startsWith('--')
    ? process.argv[2]
    : path.join(os.homedir(), 'Desktop', APP ? 'cckit-skeleton-app.glb' : 'cckit-skeleton.glb');
const bytes = fs.readFileSync(file);
const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);

new GLTFLoader()
  .parseAsync(ab, '')
  .then((gltf) => {
    gltf.scene.updateMatrixWorld(true);
    const nodes = new Map();
    gltf.scene.traverse((n) => n.name && nodes.set(n.name, n));
    /* `GLTFLoader` renames nodes through `PropertyBinding.sanitizeNodeName`
       (`NPC L Hand [LHnd]` -> `NPC_L_Hand__LHnd_`), so match the sanitized form.
       The GLB on disk keeps the original names; only this loader mangles them. */
    const sanitize = (name) => THREE.PropertyBinding.sanitizeNodeName(name);

    const skins = [];
    gltf.scene.traverse((n) => n.isSkinnedMesh && skins.push(n));
    assert.equal(skins.length, 1, 'one skinned mesh');
    const joints = skins[0].skeleton.bones.length;
    assert.equal(joints, APP ? 37 : 149, 'skeleton joint count');

    let worst = 0;
    let worstAt = '';
    let checked = 0;
    let notInFixture = [];
    for (const bone of skins[0].skeleton.bones) {
      const name = Object.keys(rig).find((n) => sanitize(n) === bone.name);
      if (!name) {
        notInFixture.push(bone.name);
        continue;
      }
      checked++;
      const got = bone.getWorldPosition(new THREE.Vector3());
      const err = got.distanceTo(toGltf(rig[name].head));
      if (err > worst) {
        worst = err;
        worstAt = name;
      }
    }
    assert.equal(checked, joints, `${notInFixture.length} joints absent from the fixture`);
    assert.ok(worst < 1e-3, `worst bone error ${worst.toExponential(2)}m (${worstAt})`);
    if (!APP) assert.equal(nodes.size, 151, 'node count');

    console.log(
      `round trip ok: ${path.basename(file)}, ${joints} joints, ` +
        `worst bone error ${worst.toExponential(2)}m (${worstAt})`,
    );
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
