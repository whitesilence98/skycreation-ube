'use client';

import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { GLTFLoader, SkeletonUtils } from 'three-stdlib';
import type { RefObject } from 'react';
import { useCharacter } from '@/lib/store';
import { createNpcBrain, stepNpcBrain } from '@/lib/scenes/npc';

const IDLE_CLIP_URL = '/assets/animations/animations.glb';
const IDLE_CLIP_NAME = 'mt_idle';

interface NpcActorProps {
  playerGroupRef: RefObject<THREE.Group | null>;
  position: [number, number, number];
  yaw: number;
}

/**
 * Background NPC: a frozen visual clone of the player's current appearance,
 * driven by its own independent `AnimationMixer` playing the idle clip, with
 * a tiny proximity-greet state machine. See house-npc-plan.md — walking was
 * deferred (retargeting onto a live-posed clone is too fragile for now);
 * this plays only the authored `mt_idle` GLB clip via three-stdlib's generic
 * name-matched retarget, independent of whatever the player is doing.
 */
export function NpcActor({ playerGroupRef, position, yaw }: NpcActorProps) {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const brainRef = useRef(createNpcBrain());
  const baseYawRef = useRef(yaw);
  const showToast = useCharacter((s) => s.showToast);
  const [npcRoot, setNpcRoot] = useState<THREE.Group | null>(null);

  /* The player's character mesh mounts async (Suspense inside `HeadModel`),
     so poll a few frames until it exists rather than cloning too early. */
  useEffect(() => {
    if (npcRoot) return;
    let attempts = 0;
    let raf = 0;
    const tryClone = () => {
      const player = playerGroupRef.current?.getObjectByName('character');
      if (player) {
        try {
          setNpcRoot(SkeletonUtils.clone(player) as THREE.Group);
          return;
        } catch {
          /* Rig not ready yet — retry. */
        }
      }
      if (++attempts < 300) raf = requestAnimationFrame(tryClone);
    };
    raf = requestAnimationFrame(tryClone);
    return () => cancelAnimationFrame(raf);
  }, [playerGroupRef, npcRoot]);

  useEffect(() => {
    if (!npcRoot) return;
    let cancelled = false;

    const skinnedMesh = (() => {
      let found: THREE.SkinnedMesh | null = null;
      npcRoot.traverse((n) => {
        if (!found && (n as THREE.SkinnedMesh).isSkinnedMesh) found = n as THREE.SkinnedMesh;
      });
      return found;
    })();
    if (!skinnedMesh) return;

    new GLTFLoader().loadAsync(IDLE_CLIP_URL).then((gltf) => {
      if (cancelled) return;
      const sourceClip = gltf.animations.find((c) => c.name === IDLE_CLIP_NAME);
      if (!sourceClip) return;

      const sourceBones: THREE.Bone[] = [];
      gltf.scene.traverse((n) => {
        if ((n as THREE.Bone).isBone) sourceBones.push(n as THREE.Bone);
      });
      if (sourceBones.length === 0) return;

      try {
        const sourceSkeleton = new THREE.Skeleton(sourceBones);
        const retargeted = SkeletonUtils.retargetClip(skinnedMesh, sourceSkeleton, sourceClip, {});
        const mixer = new THREE.AnimationMixer(npcRoot);
        const action = mixer.clipAction(retargeted);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
        mixerRef.current = mixer;
      } catch {
        /* Idle-only NPC still renders (static pose) if the retarget fails — not fatal. */
      }
    });

    return () => {
      cancelled = true;
      mixerRef.current?.stopAllAction();
      mixerRef.current = null;
    };
  }, [npcRoot]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    mixerRef.current?.update(dt);

    const player = playerGroupRef.current;
    const self = groupRef.current;
    if (!player || !self) return;

    const dx = player.position.x - self.position.x;
    const dz = player.position.z - self.position.z;
    const dist = Math.hypot(dx, dz);

    const prevState = brainRef.current.state;
    const next = stepNpcBrain(brainRef.current, dist);

    if (next.state === 'greet') {
      const targetYaw = Math.atan2(dx, dz);
      self.rotation.y = THREE.MathUtils.lerp(self.rotation.y, targetYaw, 1 - Math.exp(-6 * dt));
      if (!next.greeted) {
        showToast('A familiar face waves hello.');
        next.greeted = true;
      }
    } else if (prevState === 'greet' && next.state === 'idle') {
      self.rotation.y = THREE.MathUtils.lerp(self.rotation.y, baseYawRef.current, 1 - Math.exp(-6 * dt));
    }
    brainRef.current = next;
  });

  if (!npcRoot) return null;

  return (
    <group ref={groupRef} position={position} rotation={[0, yaw, 0]}>
      <primitive object={npcRoot} />
    </group>
  );
}
