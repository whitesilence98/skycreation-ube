import type { SceneDefinition } from '@/lib/scenes/types';

/**
 * Club Street — the authored `ANCyber` cell from `[AN]CyberClub_SE.esp`, rebuilt
 * through Blender at its real REFR transforms (1,210 placements, 282 assets,
 * 1.28 M tris after the web decimation pass).
 *
 * Layout, measured by ray-casting the cell's 44 floor/street objects rather than
 * eyeballed: a forecourt spanning x -23..17 at z -3..4, opening north into two
 * parallel streets that run to z 32 (west x -23..-9, east x 4..17). The floor is
 * flat — every walked cell sits within 0.14 m of glTF y = 0.
 *
 * `walkBounds` is a single AABB and an L cannot be expressed with one, so the
 * 1,100 blocked cells between and beside the streets are `colliders` instead.
 * Both mechanisms are applied (bounds clamp first, then collider slide), so the
 * union of the two is what the player can reach.
 *
 * The cell also owns a 403 m sky sphere and four 182 m painted backdrops, which
 * is why the shared camera `far` is 500 rather than 45.
 */
export const CLUB_STREET_SCENE: SceneDefinition = {
  id: 'club',
  title: 'Neon Ward — Club Street',
  subtitle: 'Authored Cell · Ramen Row',
  glbUrl: '/assets/rooms/club_street.glb',
  roomFloorY: 0,
  hiddenNodes: [],
  spawn: {
    // The most open walked cell in the forecourt: 121 free cells in an 11x11
    // window, so the camera has room behind the character at spawn.
    position: [-4.0, 0, 3.0],
    // Camera rig yaws to `spawn.yaw + PI`; 0 faces +Z, up the gap between the
    // two streets.
    yaw: 0,
  },
  // Forecourt + both street mouths. Everything past z 4 that is not a street is
  // a collider, so this rectangle is generous on purpose.
  walkBounds: {
    minX: -22.0,
    maxX: 16.0,
    minZ: -2.0,
    maxZ: 31.0,
  },
  cameraWallBounds: {
    minX: -23.5,
    maxX: 17.5,
    minZ: -3.5,
    maxZ: 32.5,
  },
  colliders: [
    // The two blocks that separate and flank the parallel streets. These carry
    // the L shape: without them walkBounds would let the player cross buildings.
    { id: 'block_west_street', minX: -22.0, maxX: -19.0, minZ: 7.0, maxZ: 33.0 },
    { id: 'block_mid_west', minX: -18.0, maxX: -9.0, minZ: 9.0, maxZ: 33.0 },
    { id: 'block_mid_east', minX: 4.0, maxX: 8.0, minZ: 9.0, maxZ: 33.0 },
    { id: 'block_east_street', minX: 8.0, maxX: 17.0, minZ: 4.0, maxZ: 33.0 },
    // Street furniture standing inside the open forecourt.
    { id: 'food_stall_w', minX: -19.0, maxX: -16.0, minZ: -1.0, maxZ: 2.0 },
    { id: 'building_0377', minX: -11.8, maxX: 3.4, minZ: -17.0, maxZ: -4.2 },
    { id: 'rainsheet_0397', minX: -20.0, maxX: -5.0, minZ: 4.0, maxZ: 8.0 },
    { id: 'column_2', minX: 2.0, maxX: 3.9, minZ: 18.0, maxZ: 24.0 },
    { id: 'column_2b', minX: 2.0, maxX: 3.9, minZ: 29.0, maxZ: 33.0 },
    { id: 'column_7', minX: 7.0, maxX: 7.9, minZ: 6.0, maxZ: 33.0 },
  ],
  hotspots: [
    {
      id: 'ramen_row',
      label: 'Ramen Row',
      hint: 'Restyle hair and makeup at the food stalls',
      position: [-17.0, 0, 1.0],
      radius: 2.4,
      action: { kind: 'creator', category: 'styling', label: 'Open Makeup & Hair in Creator' },
    },
    {
      id: 'west_street',
      label: 'West Street',
      hint: 'Portrait under the overhead cables',
      position: [-14.0, 0, 14.0],
      radius: 2.4,
      action: { kind: 'pose', animationId: 'selfie', label: 'Toggle Selfie Pose' },
    },
    {
      id: 'club_frontage',
      label: 'Club Frontage',
      hint: 'Look up at the stacked signage',
      position: [12.0, 0, 12.0],
      radius: 2.6,
      action: {
        kind: 'inspect',
        title: 'Club Street Facades',
        description:
          'Four storeys of club frontage with signage running past the roofline, rain sheets caught between the balconies, and cable runs sagging across the street.',
        cameraOffset: [2.8, 6.0, 9.0],
        lookAt: [12.0, 16.0, 20.0],
      },
    },
    {
      id: 'travel',
      label: 'Ward Gate',
      hint: 'Travel to another scene',
      position: [-4.0, 0, -1.0],
      radius: 2.6,
      action: { kind: 'scene-switch', label: 'Open Scene Travel' },
    },
  ],
  accentLights: [
    { position: [-17.0, 1.4, 0.0], color: '#ff8a4c', intensity: 3.2, distance: 14 },
    { position: [-14.0, 1.4, 10.0], color: '#ff7fd0', intensity: 3.0, distance: 16 },
    { position: [-14.0, 1.4, 22.0], color: '#7fd8ff', intensity: 2.8, distance: 16 },
    { position: [-4.0, 2.6, 4.0], color: '#ffc76b', intensity: 3.6, distance: 20 },
    { position: [10.0, 1.4, 8.0], color: '#a06bff', intensity: 3.2, distance: 16 },
    { position: [12.0, 1.6, 20.0], color: '#66e0d0', intensity: 3.0, distance: 18 },
    { position: [-20.0, 4.0, 16.0], color: '#a06bff', intensity: 3.0, distance: 22 },
    { position: [16.0, 4.0, 28.0], color: '#ff6fae', intensity: 3.0, distance: 22 },
  ],
  // No dedicated night rig; `tavern` is the darkest mode and the cell's own
  // emissive neon (62 materials at strength 5.0, four at 50.0) carries it.
  defaultEnvMode: 'tavern',
  thumbnailSwatch: 'linear-gradient(135deg, #3a2418 0%, #0a0710 100%)',
};
