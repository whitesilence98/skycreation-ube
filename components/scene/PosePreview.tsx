'use client';

import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import { FrameRateCap } from '@/components/scene/FrameRateCap';
import { Suspense, useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { HeadModel } from '@/components/scene/HeadModel';
import { PoseStage } from '@/components/hud/PoseStage';
import type { Mo2Manifest } from '@/lib/head/faceTexture';
import { resolveManifest } from '@/lib/manifestSelect';
import { useAssetCatalogues } from '@/lib/mo2/useAssetCatalogues';
import { useCharacter } from '@/lib/store';

/**
 * Frames by the store's `cameraFraming`, which `PosePanel` sets whenever a
 * full-body clip is chosen. The previous fixed 0.80 m head close-up put the
 * feet roughly two metres below the frame, so every XP32 pose played off
 * screen — the same trap `PosePanel` documents for the studio camera.
 *
 * Written through `OrbitControls` rather than straight onto `camera`: the
 * controls recompute the camera from their own spherical offset every frame,
 * so a direct `camera.position.set` is overwritten before the next draw.
 * `update()` after the write re-derives that offset from the new position and
 * target, which is what makes the framing stick.
 *
 * `'body'` is fit to the pack's outfit extents (toes near y = -1.4); `'auto'`
 * keeps the original head framing and its orbit target.
 */
function Framing() {
  const { camera, controls } = useThree();
  const framing = useCharacter((s) => s.cameraFraming);
  useEffect(() => {
    if (!(camera instanceof THREE.PerspectiveCamera)) return;
    const orbit = controls as unknown as { target: THREE.Vector3; update: () => void } | null;
    if (framing === 'body') {
      camera.position.set(0, -0.72, 2.45);
      orbit?.target.set(0, -0.72, 0.02);
    } else {
      camera.position.set(0, -0.012, 0.8);
      orbit?.target.set(0, -0.012, 0.02);
    }
    orbit?.update();
  }, [camera, controls, framing]);
  return null;
}

/**
 * Full-screen pose studio.
 *
 * Deliberately not `CharacterScene`: that component owns the room backdrop,
 * the key/fill/rim rig and the whole post-processing chain. This route keeps
 * the bare canvas it has always had — four lights, flat `#14100e` clear
 * colour, no composer — and only changes what is drawn inside it: the real
 * `HeadModel` instead of the procedural loft. `HeadModel` mounts
 * `AnimationDirector` and the physics passes itself, so the character is
 * posable the moment it appears.
 */
export function PosePreview() {
  const [manifest, setManifest] = useState<Mo2Manifest | null>(null);
  const [settled, setSettled] = useState(false);
  const selection = useCharacter((s) => s.assetSelection);
  const equipment = useCharacter((s) => s.equipment);
  const catalogues = useAssetCatalogues();
  const unrestrictedSlots = useCharacter((s) => s.unrestrictedSlots);

  /* The same resolve path the editor uses, so the studio poses the character
     the user is actually building rather than the default skin. */
  useEffect(() => {
    let cancelled = false;
    fetch('/api/mo2/manifest', { cache: 'no-store' })
      .then(async (r) => {
        const raw = (await r.json().catch(() => null)) as Mo2Manifest | null;
        if (cancelled) return;
        setManifest(r.ok && raw?.available ? raw : null);
      })
      .catch(() => {
        if (!cancelled) setManifest(null);
      })
      .finally(() => {
        if (!cancelled) setSettled(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const resolved = useMemo(
    () => resolveManifest(manifest, selection, catalogues, equipment, { unrestrictedSlots }),
    [manifest, selection, catalogues, equipment, unrestrictedSlots],
  );

  /* `CharacterScene` passes no-ops for both; nothing on this route consumes
     the handles or the dirty signal. */
  const onReady = useMemo(() => () => {}, []);
  const onDirty = useMemo(() => () => {}, []);

  return (
    <>
      <Canvas
        frameloop="never"
        /* R3F measures the wrapper and copies the size onto the canvas inline;
           `inset: 0` alone left the canvas at its first-measured size after a
           viewport change, so both axes are stated explicitly here. */
        style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', background: '#14100e' }}
        camera={{ fov: 26, near: 0.01, far: 8, position: [0, -0.012, 0.8] }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
      >
        <FrameRateCap maxFps={60} />
        <color attach="background" args={['#14100e']} />

        {/* The four lights this route has always used. Unchanged: no key/fill
            rig, no environment map, no composer pass. */}
        <ambientLight intensity={0.55} color="#ffe6d2" />
        <directionalLight position={[-0.5, 0.65, 0.9]} intensity={2.6} color="#ffd9b8" />
        <directionalLight position={[0.8, 0.05, 0.35]} intensity={0.85} color="#9fbcd8" />
        <directionalLight position={[0.2, 0.4, -0.8]} intensity={1.2} color="#8fb0c4" />

        <Framing />
        {/* `makeDefault` publishes these controls as `useThree().controls`, which
            is how `Framing` writes the camera — see its comment. Bounds stop a
            full-body framing from dollying inside the head; `0.3`–`4` matches
            the studio's unbounded-tab range. */}
        <OrbitControls
          makeDefault
          target={[0, -0.02, 0.03]}
          minDistance={0.3}
          maxDistance={4}
          enablePan={false}
          enableDamping
          dampingFactor={0.07}
        />

        {/* No stand-in before the manifest settles: the same rule the old
            route and the editor both follow. */}
        <Suspense fallback={null}>
          {settled && manifest ? <HeadModel manifest={resolved} onReady={onReady} onDirty={onDirty} /> : null}
        </Suspense>
      </Canvas>
      {settled && manifest ? <PoseStage manifest={resolved} /> : null}
    </>
  );
}
