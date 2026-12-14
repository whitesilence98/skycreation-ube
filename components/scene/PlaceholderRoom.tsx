'use client';

/**
 * Throwaway stand-in for the real bedroom asset, purely so RoomCameraRig has
 * geometry and bounds to navigate against for manual verification.
 *
 * NOT the real room — delete once an actual bedroom scene is imported.
 * Sized to match RoomCameraRig's ROOM_BOUNDARY (7x7m footprint, 2.8m tall).
 */
import * as THREE from 'three';

export function PlaceholderRoom() {
  return (
    <group name="PROP_PlaceholderRoom">
      {/* Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[7, 7]} />
        <meshStandardMaterial color="#3a3a42" />
      </mesh>
      {/* Back wall */}
      <mesh position={[0, 1.4, -3.5]}>
        <planeGeometry args={[7, 2.8]} />
        <meshStandardMaterial color="#55555f" side={THREE.DoubleSide} />
      </mesh>
      {/* Front wall */}
      <mesh position={[0, 1.4, 3.5]} rotation={[0, Math.PI, 0]}>
        <planeGeometry args={[7, 2.8]} />
        <meshStandardMaterial color="#55555f" side={THREE.DoubleSide} />
      </mesh>
      {/* Left wall */}
      <mesh position={[-3.5, 1.4, 0]} rotation={[0, Math.PI / 2, 0]}>
        <planeGeometry args={[7, 2.8]} />
        <meshStandardMaterial color="#4c4c55" side={THREE.DoubleSide} />
      </mesh>
      {/* Right wall */}
      <mesh position={[3.5, 1.4, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[7, 2.8]} />
        <meshStandardMaterial color="#4c4c55" side={THREE.DoubleSide} />
      </mesh>
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 3, 2]} intensity={0.8} />
    </group>
  );
}
