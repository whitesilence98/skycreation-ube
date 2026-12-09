import * as THREE from 'three';

export type AnchorId = 'eyes' | 'head' | 'lips' | 'jaw' | 'bodyMid' | 'hands' | 'feet';

export interface CharacterAnchors {
  headY: number;
  eyesY: number;
  lipsY: number;
  jawY: number;
  bodyMidY: number;
  handsY: number;
  feetY: number;
}

const DEFAULT_HEAD_Y = -0.008;
const DEFAULT_FLOOR_Y = -1.476;

/**
 * Resolves live world-space Y coordinates for key skeleton bones.
 * Reads directly from the scene graph so height/proportion sliders are always respected.
 */
export function getAnchorWorldY(scene: THREE.Scene): CharacterAnchors {
  const headBone = scene.getObjectByName('NPC Head [Head]');
  const pelvisBone = scene.getObjectByName('NPC Pelvis [Pelv]');
  const handBone = scene.getObjectByName('NPC L Hand [LHnd]');
  const toeBone = scene.getObjectByName('NPC L Toe0 [LToe]');

  let headY = DEFAULT_HEAD_Y;
  let eyesY = DEFAULT_HEAD_Y + 0.025;
  let bodyMidY = -0.65;
  let pelvisY = -0.75;
  let handsY = -0.7;
  let feetY = DEFAULT_FLOOR_Y + 0.18;

  if (headBone) {
    const headPos = new THREE.Vector3();
    headBone.getWorldPosition(headPos);
    headY = headPos.y;
    eyesY = headPos.y + 0.025;
  }

  if (pelvisBone) {
    const pelvisPos = new THREE.Vector3();
    pelvisBone.getWorldPosition(pelvisPos);
    pelvisY = pelvisPos.y;
    bodyMidY = (headY + pelvisY) / 2;
    handsY = pelvisY + 0.04;
  } else {
    bodyMidY = headY - 0.72;
  }

  if (handBone) {
    const handPos = new THREE.Vector3();
    handBone.getWorldPosition(handPos);
    handsY = handPos.y;
  }

  if (toeBone) {
    const toePos = new THREE.Vector3();
    toeBone.getWorldPosition(toePos);
    feetY = toePos.y;
  }

  return {
    headY,
    eyesY,
    lipsY: headY - 0.042,
    jawY: headY - 0.03,
    bodyMidY,
    handsY,
    feetY,
  };
}

const _tmpHead = new THREE.Vector3();
const _tmpPelvis = new THREE.Vector3();

/**
 * Writes the live world-space 3D position of `anchor` into `out` (zero-alloc for useFrame).
 * Includes front-surface Z offsets (e.g. +0.06m for eyes/lips) so optical focus lands on
 * the skin plane rather than inside the skull pivot.
 */
export function getAnchorWorldPosition(
  scene: THREE.Scene,
  anchor: AnchorId,
  out: THREE.Vector3,
): THREE.Vector3 {
  const headBone = scene.getObjectByName('NPC Head [Head]');
  if (headBone) {
    headBone.getWorldPosition(_tmpHead);
  } else {
    _tmpHead.set(0, DEFAULT_HEAD_Y, 0);
  }

  switch (anchor) {
    case 'eyes':
      return out.set(_tmpHead.x, _tmpHead.y + 0.025, _tmpHead.z + 0.06);
    case 'lips':
      return out.set(_tmpHead.x, _tmpHead.y - 0.042, _tmpHead.z + 0.07);
    case 'jaw':
      return out.set(_tmpHead.x, _tmpHead.y - 0.03, _tmpHead.z + 0.04);
    case 'head':
      return out.set(_tmpHead.x, _tmpHead.y, _tmpHead.z + 0.03);
    case 'hands': {
      const handBone = scene.getObjectByName('NPC L Hand [LHnd]');
      if (handBone) {
        handBone.getWorldPosition(out);
        return out;
      }
      const pelvisBone = scene.getObjectByName('NPC Pelvis [Pelv]');
      if (pelvisBone) {
        pelvisBone.getWorldPosition(_tmpPelvis);
        return out.set(_tmpPelvis.x, _tmpPelvis.y + 0.04, _tmpPelvis.z);
      }
      return out.set(0, -0.7, 0);
    }
    case 'feet': {
      const toeBone = scene.getObjectByName('NPC L Toe0 [LToe]');
      if (toeBone) {
        toeBone.getWorldPosition(out);
        return out;
      }
      return out.set(0, DEFAULT_FLOOR_Y + 0.18, 0);
    }
    case 'bodyMid': {
      const pelvisBone = scene.getObjectByName('NPC Pelvis [Pelv]');
      if (pelvisBone) {
        pelvisBone.getWorldPosition(_tmpPelvis);
        return out.set(
          (_tmpHead.x + _tmpPelvis.x) / 2,
          (_tmpHead.y + _tmpPelvis.y) / 2,
          (_tmpHead.z + _tmpPelvis.z) / 2,
        );
      }
      return out.set(_tmpHead.x, _tmpHead.y - 0.72, _tmpHead.z);
    }
  }
}
