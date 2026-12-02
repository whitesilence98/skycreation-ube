import type { SceneDefinition } from '@/lib/scenes/types';

export const GEISHA_SCENE: SceneDefinition = {
  id: 'geisha',
  title: 'Okiya — Geisha Room',
  subtitle: 'Tatami Sanctuary',
  glbUrl: '/assets/rooms/geisha_room.glb',
  roomFloorY: 0.019,
  hiddenNodes: ['Wall_Front_Wood', 'Geisha_Ceiling', 'Geisha_Main_Cam'],
  spawn: {
    position: [0, 0, 1.35],
    yaw: Math.PI,
  },
  walkBounds: {
    minX: -2.55,
    maxX: 2.55,
    minZ: -2.45,
    maxZ: 2.55,
  },
  cameraWallBounds: {
    minX: -3.02,
    maxX: 3.02,
    minZ: -3.02,
    maxZ: 3.02,
  },
  colliders: [
    // Vanity Table & Chair
    { id: 'vanity_table', minX: -0.15, maxX: 0.92, minZ: -1.25, maxZ: -0.45 },
    { id: 'vanity_chair', minX: 0.18, maxX: 0.74, minZ: -0.25, maxZ: 0.25 },
    // Back Console Dais
    { id: 'console_dais', minX: -0.85, maxX: 0.85, minZ: -3.05, maxZ: -2.48 },
    // Byobu Folding Screen
    { id: 'byobu_screen', minX: 1.25, maxX: 2.55, minZ: -2.1, maxZ: -1.0 },
    // Katana Rack
    { id: 'katana_rack', minX: 1.55, maxX: 2.45, minZ: 0.15, maxZ: 0.95 },
    // Corner Lanterns
    { id: 'lantern_back_l', minX: -2.65, maxX: -2.1, minZ: -2.75, maxZ: -2.2 },
    { id: 'lantern_back_r', minX: 2.15, maxX: 2.68, minZ: -2.65, maxZ: -2.1 },
    { id: 'lantern_left_gate', minX: -2.72, maxX: -2.2, minZ: -0.92, maxZ: -0.38 },
  ],
  hotspots: [
    {
      id: 'vanity',
      label: 'Vanity & Mirror',
      hint: 'Touch up makeup, hair, or facial features',
      position: [0.38, 0, -0.35],
      radius: 1.15,
      action: {
        kind: 'creator',
        category: 'styling',
        label: 'Open Makeup & Hair in Creator',
      },
    },
    {
      id: 'dais',
      label: 'Geisha Relics',
      hint: 'Inspect headdress & pearl ornaments on the dais',
      position: [0, 0, -2.15],
      radius: 1.25,
      action: {
        kind: 'inspect',
        title: 'Okiya Heirloom Dais',
        description:
          'Ceremonial kanzashi headdress and Akoya pearl necklace resting beneath the shoji window.',
        cameraOffset: [0.65, 1.35, -1.65],
        lookAt: [0, 0.55, -2.86],
      },
    },
    {
      id: 'katana',
      label: 'Katana Display',
      hint: 'Strike a ceremonial pose beside the katana rack',
      position: [1.45, 0, 0.55],
      radius: 1.1,
      action: {
        kind: 'pose',
        animationId: 'selfie',
        label: 'Toggle Signature Pose',
      },
    },
    {
      id: 'gate',
      label: 'Claustra Gate',
      hint: 'Travel to another scene or return to Character Creator',
      position: [-2.25, 0, 0],
      radius: 1.25,
      action: {
        kind: 'scene-switch',
        label: 'Open Scene Travel',
      },
    },
  ],
  accentLights: [
    { position: [-2.38, 0.85, -2.48], color: '#ffbe7b', intensity: 1.4, distance: 5.5 },
    { position: [2.42, 0.85, -2.38], color: '#ffbe7b', intensity: 1.4, distance: 5.5 },
    { position: [-2.48, 0.85, -0.65], color: '#ffd19c', intensity: 1.1, distance: 4.5 },
  ],
  defaultEnvMode: 'tavern',
  thumbnailSwatch: 'linear-gradient(135deg, #3a2a1c 0%, #140f0c 100%)',
};
