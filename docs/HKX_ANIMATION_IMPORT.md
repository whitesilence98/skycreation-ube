# Importing Skyrim `.hkx` Animations into `XP32_Skeleton` (Blender)

Pipeline used to convert Skyrim SE 64-bit `.hkx` animations into Blender Actions on `XP32_Skeleton` (`rigged.blend`).

## 1. Convert 64-bit `.hkx` → 32-bit `.hkx` → `.kf`

`hkxcmd.exe` only reads 32-bit LE `.hkx`, so run `hkxc.exe` first:

```powershell
# 1. 64-bit SE .hkx -> 32-bit LE .hkx
.\tools\poser\hkxc.exe convert -i "<input_hkx_dir>" -o "<win32_dir>" -v win32

# 2. 32-bit .hkx -> Gamebryo .kf (using the female reference skeleton)
.\tools\poser\hkxcmd.exe ExportKF .\tools\poser\skeleton_female_win32.hkx "<win32_dir>" "<kf_dir>"

# 3. Dump reference skeleton rest pose (for rest-pose subtraction + axis conjugation)
.\tools\poser\hkxc.exe convert -i .\tools\poser\skeleton_female_win32.hkx -o skel_ref.json -v json
```

## 2. Extract `.kf` Keyframes (Python + `pyffi`)

`pyffi` on Python 3.8+ needs `time.clock = time.perf_counter` before import:

```python
import time
time.clock = time.perf_counter
import pyffi.formats.nif as nif
```

Each `NiControllerSequence.controlled_blocks` entry gives `node_name` and `interpolator.data.quaternion_keys` (`[time, w, x, y, z]`).

## 3. Apply Keyframes to `XP32_Skeleton` in Blender

Skyrim `.kf` quaternions are **total local rotations in NIF bone space** (`+Y` forward), whereas Blender's `pose.bone.rotation_quaternion` is a **delta from Blender's rest pose** (`-Y` forward).

For each bone:
1. Subtract the NIF rest local rotation from `skel_ref.json`:
   $$q_{\Delta} = q_{\text{nif\_rest}}^{-1} \cdot q_{\text{kf}}$$
2. Rotate the NIF world rest frame by $180^\circ$ around $Z$ to match Blender's `-Y` forward rig:
   $$M_{\text{nif\_in\_bl}} = R_z(180^\circ) \cdot M_{\text{nif\_world}}$$
3. Conjugate by the bone-axis transform $C = M_{\text{bl\_world}}^{-1} \cdot M_{\text{nif\_in\_bl}}$:
   $$R_{\text{bl}} = C \cdot R(q_{\Delta}) \cdot C^{-1}$$
4. Keyframe `pb.rotation_quaternion = R_bl.to_quaternion()` at `frame = 1.0 + time * fps`, with `act.use_fake_user = True` so Actions are kept when switching.
