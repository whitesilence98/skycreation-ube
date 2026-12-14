import { EntityManager, FollowPathBehavior, Path, Vector3, Vehicle } from 'yuka';

export interface NpcTransform {
  position: [number, number, number];
  rotationY: number;
}

export interface NpcConfig {
  id: string;
  waypoints: Array<[number, number, number]>;
  maxSpeed?: number;
  loop?: boolean;
  nextWaypointDistance?: number;
}

export interface GymNpcManager {
  update(delta: number): void;
  getNpcTransform(id: string): NpcTransform | null;
  getNpcIds(): string[];
  addNpc(config: NpcConfig): void;
  removeNpc(id: string): void;
  dispose(): void;
}

export const DEFAULT_GYM_NPCS: NpcConfig[] = [
  {
    id: 'trainer_01',
    waypoints: [
      [-2.2, 0, -1.8], // Treadmill
      [0.4, 0, 0.8],   // Workout floor
      [2.4, 0, -1.2],  // Dumbbell rack
      [0.2, 0, -2.4],  // Return loop
    ],
    maxSpeed: 1.15,
    loop: true,
    nextWaypointDistance: 0.35,
  },
];

interface ManagedNpc {
  vehicle: Vehicle;
  transform: NpcTransform;
}

export function createGymNpcManager(configs: NpcConfig[] = DEFAULT_GYM_NPCS): GymNpcManager {
  const entityManager = new EntityManager();
  const npcs = new Map<string, ManagedNpc>();

  const addNpc = (config: NpcConfig) => {
    if (npcs.has(config.id)) {
      removeNpc(config.id);
    }

    const vehicle = new Vehicle();
    vehicle.name = config.id;
    vehicle.maxSpeed = config.maxSpeed ?? 1.15;
    vehicle.updateOrientation = true;

    const path = new Path();
    path.loop = config.loop ?? true;
    for (const [x, y, z] of config.waypoints) {
      path.add(new Vector3(x, y, z));
    }

    const start = config.waypoints[0] ?? [0, 0, 0];
    vehicle.position.set(start[0], start[1], start[2]);

    if (config.waypoints.length > 1) {
      const followPath = new FollowPathBehavior(path, config.nextWaypointDistance ?? 0.35);
      vehicle.steering.add(followPath);
    }

    entityManager.add(vehicle);
    npcs.set(config.id, {
      vehicle,
      transform: {
        position: [start[0], start[1], start[2]],
        rotationY: 0,
      },
    });
  };

  const removeNpc = (id: string) => {
    const entry = npcs.get(id);
    if (!entry) return;
    entityManager.remove(entry.vehicle);
    npcs.delete(id);
  };

  for (const cfg of configs) {
    addNpc(cfg);
  }

  return {
    update(delta: number) {
      const clampedDelta = Math.min(Math.max(delta, 0), 0.1);
      entityManager.update(clampedDelta);

      for (const entry of npcs.values()) {
        const { position, velocity } = entry.vehicle;
        entry.transform.position[0] = position.x;
        entry.transform.position[1] = position.y;
        entry.transform.position[2] = position.z;

        if (velocity.squaredLength() > 1e-4) {
          entry.transform.rotationY = Math.atan2(velocity.x, velocity.z);
        }
      }
    },

    getNpcTransform(id: string): NpcTransform | null {
      return npcs.get(id)?.transform ?? null;
    },

    getNpcIds(): string[] {
      return Array.from(npcs.keys());
    },

    addNpc,
    removeNpc,

    dispose() {
      for (const entry of npcs.values()) {
        entityManager.remove(entry.vehicle);
      }
      npcs.clear();
    },
  };
}
