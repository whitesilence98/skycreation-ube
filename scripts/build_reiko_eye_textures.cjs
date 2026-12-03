// Converts Blender-baked Reiko eye maps (assets-src/eyes/reiko_bake) into web textures.
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const SRC = path.join(__dirname, '..', 'assets-src', 'eyes', 'reiko_bake');
const OUT = path.join(__dirname, '..', 'public', 'assets', 'eyes', 'reiko');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  for (const name of ['albedo', 'normal', 'specular', 'lightmap', 'irismask']) {
    await sharp(path.join(SRC, `reiko_eye_${name}.png`))
      .webp({ quality: 92, lossless: name === 'normal' })
      .toFile(path.join(OUT, `reiko-eye-${name}.webp`));
  }
  // Roughness (G channel): sclera wet 0.06, iris glossy-rough 0.6 (Blender "Iris Gloss (Roughness)")
  const { data, info } = await sharp(path.join(SRC, 'reiko_eye_irismask.png'))
    .greyscale().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(info.width * info.height * 3);
  for (let i = 0; i < info.width * info.height; i++) {
    const m = Math.min(1, Math.max(0, data[i * info.channels] / 255));
    const r = Math.round((0.06 + 0.54 * m) * 255);
    out[i * 3] = r; out[i * 3 + 1] = r; out[i * 3 + 2] = r;
  }
  await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } })
    .webp({ quality: 92 })
    .toFile(path.join(OUT, 'reiko-eye-roughness.webp'));
  console.log('Reiko eye textures written to', OUT);
})();
