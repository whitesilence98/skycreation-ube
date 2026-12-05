'use client';

import { Suspense, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { SkeletonRegistry } from '@/lib/character/skeleton';
import { ANIMATION_HAND_PROPS, type HandPropSpec } from '@/lib/props/handProps';
import { useCharacter } from '@/lib/store';

interface MountedHandPropProps {
  spec: HandPropSpec;
  registry: SkeletonRegistry;
}

/**
 * Renders one `.glb` prop locked rigidly to an XP32 bone using the same
 * right-handed (`det = +1`) rigid-follow transform as `HeadModel.tsx`:
 *
 *   follow = inv(registry.group.matrixWorld) * bone.matrixWorld * inv(restBone)
 *   prop.matrix = follow * propRestMatrix
 *
 * Both `bone.matrixWorld` and `restBone` carry the NIF X-mirror (`det = -1`),
 * so their product has `det = +1` — zero inside-out normals and zero bone-roll
 * mismatch.
 */
function MountedHandProp({ spec, registry }: MountedHandPropProps) {
  const { scene } = useGLTF(spec.url);
  const cloned = useMemo(() => scene.clone(true), [scene]);
  const groupRef = useRef<THREE.Group | null>(null);

  const scratch = useMemo(
    () => ({
      invGroup: new THREE.Matrix4(),
      invRest: new THREE.Matrix4(),
      follow: new THREE.Matrix4(),
      propRest: new THREE.Matrix4(),
      restPos: new THREE.Vector3(),
      restQuat: new THREE.Quaternion(),
      restScale: new THREE.Vector3(),
      handRestPos: new THREE.Vector3(),
    }),
    [],
  );

  useFrame(() => {
    const group = groupRef.current;
    if (!group) return;

    const bone = registry.byName.get(spec.boneName);
    const restBone = registry.restWorld(spec.boneName);
    if (!bone || !restBone) {
      group.visible = false;
      return;
    }

    group.visible = true;
    scratch.handRestPos.setFromMatrixPosition(restBone);
    scratch.restPos.set(
      scratch.handRestPos.x + spec.restDeltaPosition[0],
      scratch.handRestPos.y + spec.restDeltaPosition[1],
      scratch.handRestPos.z + spec.restDeltaPosition[2],
    );
    scratch.restQuat.set(
      spec.restQuaternion[0],
      spec.restQuaternion[1],
      spec.restQuaternion[2],
      spec.restQuaternion[3],
    );
    const s = spec.scale ?? [1, 1, 1];
    scratch.restScale.set(s[0], s[1], s[2]);
    scratch.propRest.compose(scratch.restPos, scratch.restQuat, scratch.restScale);

    scratch.invGroup.copy(registry.group.matrixWorld).invert();
    scratch.invRest.copy(restBone).invert();
    scratch.follow
      .copy(scratch.invGroup)
      .multiply(bone.matrixWorld)
      .multiply(scratch.invRest);

    group.matrixAutoUpdate = false;
    group.matrix.copy(scratch.follow).multiply(scratch.propRest);
    group.updateMatrixWorld(true);
  });

  return (
    <group ref={groupRef} name={`hand-prop:${spec.boneName}`} visible={false}>
      <primitive object={cloned} />
    </group>
  );
}

export interface HandPropAttachmentProps {
  registry: SkeletonRegistry;
}

/**
 * Mounts the active handheld prop for the current `animationId` (if any).
 * Lazily loads the `.glb` only when an animation with a configured prop plays.
 */
export function HandPropAttachment({ registry }: HandPropAttachmentProps) {
  const animationId = useCharacter((s) => s.animationId);
  const spec = ANIMATION_HAND_PROPS[animationId];
  if (!spec) return null;

  return (
    <Suspense fallback={null}>
      <MountedHandProp key={spec.url} spec={spec} registry={registry} />
    </Suspense>
  );
}
