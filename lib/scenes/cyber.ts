import type { SceneDefinition } from '@/lib/scenes/types';

/**
 * Neon Ward — a 176 x 175 m cyberpunk street district rebuilt through Blender
 * from the `an/city` NIF kit (76 unique assets, real DECIMATE, emissive neon
 * preserved from PyNifly's shader graph).
 *
 * Layout: a 104 m avenue running along +Z, two facing building rows with inner
 * edges pinned at x = +-13.6 (roadway is clear from x = -8 to 8), a second
 * skyline rank at x = +-34, shopfronts/awnings/signage down both sidewalks, a
 * food alley on the east side, and a torii plaza under a gate arch at z = 58.
 *
 * The GLB floor is exactly y = 0, so `roomFloorY` is 0. Character spawns on the
 * roadway near the south end facing north up the avenue.
 */
export const CYBER_SCENE: SceneDefinition = {
  id: 'cyber',
  title: 'Neon Ward — Street District',
  subtitle: 'Night Market District',
  glbUrl: '/assets/rooms/cyber_town.glb',
  roomFloorY: 0,
  hiddenNodes: [],
  spawn: {
    position: [0, 0, -34.0],
    // The camera rig yaws to `spawn.yaw + PI`, so PI faces +Z (north, up the
    // avenue towards the plaza). 0 would face south at the empty end.
    yaw: Math.PI,
  },
  // Roadway + both sidewalks. Buildings start at |x| = 13.6, so 11.6 keeps the
  // character clear of the shopfront colliders while allowing the full length.
  walkBounds: {
    minX: -11.6,
    maxX: 11.6,
    minZ: -52.0,
    maxZ: 50.0,
  },
  cameraWallBounds: {
    minX: -13.4,
    maxX: 13.4,
    minZ: -56.0,
    maxZ: 56.0,
  },
  // Solid street furniture that the character should not walk through. The
  // building rows themselves are handled by walkBounds/cameraWallBounds.
  colliders: [
    { id: 'storefront_w1', minX: -13.6, maxX: -12.8, minZ: -39.0, maxZ: -33.0 },
    { id: 'storefront_w2', minX: -13.6, maxX: -12.8, minZ: -27.0, maxZ: -21.0 },
    { id: 'storefront_w3', minX: -13.6, maxX: -12.8, minZ: -15.0, maxZ: -9.0 },
    { id: 'storefront_e1', minX: 12.8, maxX: 13.6, minZ: -39.0, maxZ: -33.0 },
    { id: 'storefront_e2', minX: 12.8, maxX: 13.6, minZ: -27.0, maxZ: -21.0 },
    { id: 'storefront_e3', minX: 12.8, maxX: 13.6, minZ: -15.0, maxZ: -9.0 },
    { id: 'food_alley', minX: 12.2, maxX: 14.6, minZ: -12.0, maxZ: 1.0 },
    { id: 'container_w', minX: -13.6, maxX: -11.8, minZ: -42.5, maxZ: -37.5 },
    { id: 'container_e', minX: 11.8, maxX: 13.6, minZ: 33.5, maxZ: 38.5 },
    { id: 'statue', minX: -1.2, maxX: 1.2, minZ: 46.8, maxZ: 49.2 },
    { id: 'torii_w', minX: -7.7, maxX: -5.3, minZ: 49.2, maxZ: 50.8 },
    { id: 'torii_e', minX: 5.3, maxX: 7.7, minZ: 49.2, maxZ: 50.8 },
  ],
  hotspots: [
    {
      id: 'neon_rings',
      label: 'Neon Sign Rings',
      hint: 'Stand under the hanging neon for a portrait',
      position: [0, 0, -2.0],
      radius: 2.4,
      action: {
        kind: 'pose',
        animationId: 'selfie',
        label: 'Toggle Selfie Pose',
      },
    },
    {
      id: 'shopfront',
      label: 'Open Storefront',
      hint: 'Restyle hair and makeup in the creator',
      position: [-11.0, 0, -12.0],
      radius: 2.2,
      action: {
        kind: 'creator',
        category: 'styling',
        label: 'Open Makeup & Hair in Creator',
      },
    },
    {
      id: 'skyline',
      label: 'Ward Skyline',
      hint: 'Look up at the habitation towers',
      position: [-8.0, 0, 34.0],
      radius: 2.4,
      action: {
        kind: 'inspect',
        title: 'Neon Ward Towers',
        description:
          'Stacked habitation blocks, signage running thirty metres up the facades, and haze caught between the balconies.',
        cameraOffset: [2.6, 7.0, -9.0],
        lookAt: [0, 18.0, 20.0],
      },
    },
    {
      id: 'plaza_gate',
      label: 'Ward Gate',
      hint: 'Travel to another scene',
      position: [0, 0, 44.0],
      radius: 2.6,
      action: { kind: 'scene-switch', label: 'Open Scene Travel' },
    },
  ],
  accentLights: [
    { position: [-8.0, 1.2, -26.0], color: '#7fd8ff', intensity: 3.0, distance: 16 },
    { position: [8.0, 1.2, -26.0], color: '#ff7fd0', intensity: 3.0, distance: 16 },
    { position: [0, 2.4, -2.0], color: '#a06bff', intensity: 3.6, distance: 18 },
    { position: [-8.0, 1.2, 12.0], color: '#66e0d0', intensity: 2.8, distance: 15 },
    { position: [8.0, 1.2, 12.0], color: '#ffb066', intensity: 2.8, distance: 15 },
    { position: [0, 3.0, 28.0], color: '#a06bff', intensity: 3.4, distance: 20 },
    { position: [0, 6.0, 48.0], color: '#ff6fae', intensity: 3.0, distance: 20 },
    { position: [14.0, 1.4, -6.0], color: '#ffc76b', intensity: 2.6, distance: 12 },
  ],
  // No dedicated night rig exists; `tavern` is the darkest mode and the emissive
  // neon plus accent lights carry the rest.
  defaultEnvMode: 'tavern',
  thumbnailSwatch: 'linear-gradient(135deg, #10202c 0%, #05070c 100%)',
};
