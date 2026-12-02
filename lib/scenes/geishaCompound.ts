import type { SceneDefinition } from '@/lib/scenes/types';

/**
 * Ryokan compound assembled from the updated
 * `C:\Users\kenko\Desktop\geisha_room_scene\.mygamesasset_nif` pack by
 * `scripts/build_geisha_compound.py`.
 *
 * The kit's authored module is 6.24 m square; this tiles it into a 19 x 19 m
 * walled courtyard zoned as a ryokan: tatami hall at the centre, vanity alcove
 * west, katana display east, bath north-east, garden south-west, and a gated
 * approach the character enters through.
 */
export const GEISHA_COMPOUND_SCENE: SceneDefinition = {
  id: 'geisha_compound',
  title: 'Ryokan — Geisha Compound',
  subtitle: 'Tatami Courtyard',
  glbUrl: '/assets/rooms/geisha_compound.glb',
  roomFloorY: 0,
  hiddenNodes: [],
  // Spawn just inside the south gate, facing the shoji window across the hall.
  spawn: {
    position: [0, 0, 8.2],
    yaw: Math.PI,
  },
  // Inside the 9.36 m wall line, minus a body radius so the camera cannot clip
  // through the ring.
  walkBounds: {
    minX: -8.6,
    maxX: 8.6,
    minZ: -8.6,
    maxZ: 8.6,
  },
  cameraWallBounds: {
    minX: -9.36,
    maxX: 9.36,
    minZ: -9.36,
    maxZ: 9.36,
  },
  colliders: [
    // Back console + shoji dais
    { id: 'console', minX: -1.2, maxX: 1.2, minZ: -4.3, maxZ: -3.5 },
    // Vanity alcove
    { id: 'vanity', minX: -4.2, maxX: -2.8, minZ: 0.1, maxZ: 1.1 },
    // Katana display
    { id: 'katana', minX: 2.9, maxX: 4.2, minZ: -1.7, maxZ: -0.5 },
    // Bath
    { id: 'bath', minX: 5.3, maxX: 7.9, minZ: 0.4, maxZ: 2.2 },
    // Garden planters
    { id: 'garden', minX: -8.2, maxX: -5.6, minZ: -3.0, maxZ: 3.4 },
    // Standing lanterns
    { id: 'lantern_1', minX: -2.9, maxX: -2.3, minZ: -2.9, maxZ: -2.3 },
    { id: 'lantern_2', minX: 2.3, maxX: 2.9, minZ: -2.85, maxZ: -2.25 },
    { id: 'lantern_3', minX: -3.0, maxX: -2.4, minZ: 2.2, maxZ: 2.8 },
    { id: 'lantern_4', minX: 2.4, maxX: 3.0, minZ: 2.2, maxZ: 2.8 },
  ],
  hotspots: [
    {
      id: 'vanity',
      label: 'Vanity & Mirror',
      hint: 'Touch up makeup, hair, or facial features',
      position: [-3.5, 0, 1.6],
      radius: 1.5,
      action: {
        kind: 'creator',
        category: 'styling',
        label: 'Open Makeup & Hair in Creator',
      },
    },
    {
      id: 'dais',
      label: 'Geisha Relics',
      hint: 'Inspect the headdress & pearl necklace on the dais',
      position: [0, 0, -3.2],
      radius: 1.6,
      action: {
        kind: 'inspect',
        title: 'Ryokan Heirloom Dais',
        description:
          'Ceremonial kanzashi headdress and an Akoya pearl necklace resting beneath the shoji window.',
        cameraOffset: [0.8, 1.5, -2.2],
        lookAt: [0, 0.6, -4.0],
      },
    },
    {
      id: 'katana',
      label: 'Katana Display',
      hint: 'Strike a ceremonial pose beside the rack',
      position: [3.5, 0, -0.2],
      radius: 1.4,
      action: {
        kind: 'pose',
        animationId: 'selfie',
        label: 'Toggle Signature Pose',
      },
    },
    {
      id: 'garden',
      label: 'Bamboo Garden',
      hint: 'Inspect the planted courtyard',
      position: [-6.6, 0, 3.2],
      radius: 1.6,
      action: {
        kind: 'inspect',
        title: 'Courtyard Garden',
        description:
          'Bamboo, boxwood and a stone lantern kept inside the compound wall — the only greenery in the ryokan.',
        cameraOffset: [-4.2, 2.0, 3.0],
        lookAt: [-7.2, 1.1, 0.4],
      },
    },
    {
      id: 'gate',
      label: 'Compound Gate',
      hint: 'Travel to another scene',
      position: [0, 0, 8.0],
      radius: 1.8,
      action: { kind: 'scene-switch', label: 'Open Scene Travel' },
    },
  ],
  accentLights: [
    { position: [-2.6, 1.1, -2.6], color: '#ffbe7b', intensity: 3.0, distance: 8 },
    { position: [2.62, 1.1, -2.55], color: '#ffbe7b', intensity: 3.0, distance: 8 },
    { position: [-2.7, 1.1, 2.5], color: '#ffd19c', intensity: 2.4, distance: 7 },
    { position: [2.7, 1.1, 2.5], color: '#ffd19c', intensity: 2.4, distance: 7 },
    { position: [0, 2.2, -4.0], color: '#a9c8ff', intensity: 2.6, distance: 10 },
  ],
  defaultEnvMode: 'tavern',
  thumbnailSwatch: 'linear-gradient(135deg, #3a2a1c 0%, #0d0a08 100%)',
};
