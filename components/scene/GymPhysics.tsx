'use client';

import type { ReactNode } from 'react';
import { CuboidCollider, Physics, RigidBody } from '@react-three/rapier';

export interface GymPhysicsProps {
  children: ReactNode;
  enabled?: boolean;
}

export function GymPhysics({ children, enabled = true }: GymPhysicsProps) {
  return (
    <Physics gravity={[0, -9.81, 0]} paused={!enabled}>
      {children}
    </Physics>
  );
}

export interface GymStaticCollidersProps {
  roomWidth?: number;
  roomDepth?: number;
  floorY?: number;
}

const FLOOR_HALF_THICKNESS = 0.25;
const WALL_HEIGHT = 4;
const WALL_HALF_HEIGHT = WALL_HEIGHT / 2;
const WALL_HALF_THICKNESS = 0.25;

export function GymStaticColliders({
  roomWidth = 5.9,
  roomDepth = 5.9,
  floorY = 0,
}: GymStaticCollidersProps) {
  const halfW = roomWidth / 2;
  const halfD = roomDepth / 2;
  const wallY = floorY + WALL_HALF_HEIGHT;

  return (
    <RigidBody type="fixed" colliders={false} name="gym-static-colliders">
      {/* Floor: top surface aligned with floorY */}
      <CuboidCollider
        args={[halfW + WALL_HALF_THICKNESS * 2, FLOOR_HALF_THICKNESS, halfD + WALL_HALF_THICKNESS * 2]}
        position={[0, floorY - FLOOR_HALF_THICKNESS, 0]}
      />
      {/* North wall (-Z) */}
      <CuboidCollider
        args={[halfW + WALL_HALF_THICKNESS * 2, WALL_HALF_HEIGHT, WALL_HALF_THICKNESS]}
        position={[0, wallY, -(halfD + WALL_HALF_THICKNESS)]}
      />
      {/* South wall (+Z) */}
      <CuboidCollider
        args={[halfW + WALL_HALF_THICKNESS * 2, WALL_HALF_HEIGHT, WALL_HALF_THICKNESS]}
        position={[0, wallY, halfD + WALL_HALF_THICKNESS]}
      />
      {/* West wall (-X) */}
      <CuboidCollider
        args={[WALL_HALF_THICKNESS, WALL_HALF_HEIGHT, halfD]}
        position={[-(halfW + WALL_HALF_THICKNESS), wallY, 0]}
      />
      {/* East wall (+X) */}
      <CuboidCollider
        args={[WALL_HALF_THICKNESS, WALL_HALF_HEIGHT, halfD]}
        position={[halfW + WALL_HALF_THICKNESS, wallY, 0]}
      />
    </RigidBody>
  );
}
