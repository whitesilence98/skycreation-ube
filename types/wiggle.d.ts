declare module 'wiggle' {
  import type { Object3D, Vector3 } from 'three';

  export interface WiggleBoneOptions {
    velocity?: number;
    maxStretch?: number;
    scene?: unknown;
  }

  export class WiggleBone {
    constructor(target: Object3D, options?: WiggleBoneOptions);
    /** Read live every step, so assigning here retunes without a rebuild. */
    options: Required<Omit<WiggleBoneOptions, 'scene'>>;
    /** The damped world position the bone is being pulled toward. Mutable. */
    oldBoneWorldPosition: Vector3;
    update(dt?: number): void;
    reset(): void;
    dispose(): void;
  }
}
