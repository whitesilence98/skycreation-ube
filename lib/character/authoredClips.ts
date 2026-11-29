/**
 * Authored XP32 character animations.
 *
 * These are keyframed **natively on the registry's own rest pose**, the same
 * frame `BODY_POSES` is authored in (+y up, +x character left, +z forward).
 * The axis is carried into each bone's local frame by its rest **world**
 * quaternion, exactly as `applyBodyPose` does, so a pose authored here reads
 * the same on every pack.
 *
 * Why not retarget the Blender GLBs: the glTF rig is Blender-Y-up bone axes
 * over a proper-rotation basis, while every NIF/XP32 bone here is a
 * det = -1 mirrored basis (297/297 measured). Per-bone orientation is not
 * recoverable through that reflection — every formulation tested (local
 * delta, world pre/post-multiply, per-bone frame map, swing/aim) landed at
 * 0.28–1.38 m of hand error. Authoring on the registry is exact by
 * construction.
 */
import type { PoseRotation } from '@/lib/character/poses';

export interface AuthoredMotion extends PoseRotation {
  /** Seconds per full oscillation. Omitted = a constant pose offset. */
  period?: number;
  /** Radians added to the oscillation phase, e.g. `Math.PI / 2` for cosine. */
  phase?: number;
}

export interface AuthoredClipDef {
  id: string;
  label: string;
  seconds: number;
  motions: AuthoredMotion[];
}

const X: [number, number, number] = [1, 0, 0];
const Y: [number, number, number] = [0, 1, 0];
const Z: [number, number, number] = [0, 0, 1];

/**
 * `selfie` — left arm folded up and out, weight on one hip, slow head sway.
 *
 * The upper arm leaves the torso on −Z and the forearm folds on −Z as well,
 * so the hand ends beside the head rather than crossing the chest. The hip
 * shift on `NPC Pelvis [Pelv]` keeps the hand clear of the buttock without
 * needing the collision solver to rescue it.
 */
const SELFIE: AuthoredClipDef = {
  id: 'selfie',
  label: 'Selfie',
  seconds: 4,
  motions: [
    // Shoulder lift + outward swing carries the hand up and away from the hip.
    { bone: 'NPC L UpperArm [LUar]', axis: X, degrees: 10 },
    { bone: 'NPC L UpperArm [LUar]', axis: Z, degrees: -90 },
    // Elbow fold brings the hand up beside the face, 7 cm in front of it.
    { bone: 'NPC L Forearm [LLar]', axis: Z, degrees: -110 },
    { bone: 'NPC L Forearm [LLar]', axis: X, degrees: 12 },
    { bone: 'NPC L Hand [LHnd]', axis: Z, degrees: -12 },
    // Support arm hangs slightly open.
    { bone: 'NPC R UpperArm [RUar]', axis: X, degrees: 8 },
    { bone: 'NPC R UpperArm [RUar]', axis: Z, degrees: 10 },
    { bone: 'NPC R Forearm [RLar]', axis: Z, degrees: 14 },
    // Hip pop and counter-lean.
    { bone: 'NPC Pelvis [Pelv]', axis: Z, degrees: -5 },
    { bone: 'NPC Spine1 [Spn1]', axis: Z, degrees: 3 },
    { bone: 'NPC Spine2 [Spn2]', axis: X, degrees: -4 },
    { bone: 'NPC Neck [Neck]', axis: X, degrees: 5 },
    { bone: 'NPC Head [Head]', axis: Z, degrees: -7 },
    { bone: 'NPC Head [Head]', axis: X, degrees: 4 },
    // Live sway so the still frame reads as breathing, not as a frozen pose.
    // Amplitudes are the *visible* floor: a held pose plus 1.4-2.2 degrees read
    // as a frozen mannequin in the live app (measured 0.018 m peak-to-peak on
    // the hand over 1.2 s). The arm now genuinely lifts and settles.
    { bone: 'NPC L UpperArm [LUar]', axis: Z, degrees: 16, period: 4 },
    { bone: 'NPC L UpperArm [LUar]', axis: X, degrees: 7, period: 4 },
    { bone: 'NPC L Forearm [LLar]', axis: Z, degrees: 14, period: 4 },
    { bone: 'NPC L Hand [LHnd]', axis: Z, degrees: 9, period: 2 },
    { bone: 'NPC Head [Head]', axis: Z, degrees: 7, period: 4 },
    { bone: 'NPC Head [Head]', axis: X, degrees: 5, period: 4 },
    { bone: 'NPC Neck [Neck]', axis: X, degrees: 4, period: 4 },
    { bone: 'NPC Spine2 [Spn2]', axis: X, degrees: 3.5, period: 4 },
    { bone: 'NPC Pelvis [Pelv]', axis: Z, degrees: 3.5, period: 4, phase: Math.PI },
    { bone: 'NPC R UpperArm [RUar]', axis: Z, degrees: 4, period: 4 },
    { bone: 'NPC R Forearm [RLar]', axis: Z, degrees: 3, period: 4 },
  ],
};

/** `idle-clip` — XP32 relaxed stance with the pack's breathing cadence.
 *
 *  Oscillation amplitudes are the *visible* floor: at 1° the clip measured a
 *  0.004 quaternion delta per frame gap and read as a frozen pose in the live
 *  app. 2–3° on the spine and 1.6° on the shoulders is the smallest that
 *  survives a 60 FPS screenshot comparison. */
const IDLE_CLIP: AuthoredClipDef = {
  id: 'idle-clip',
  label: 'Idle (XP32)',
  seconds: 8,
  motions: [
    { bone: 'NPC L UpperArm [LUar]', axis: Z, degrees: -7 },
    { bone: 'NPC L UpperArm [LUar]', axis: X, degrees: 3 },
    { bone: 'NPC R UpperArm [RUar]', axis: Z, degrees: 7 },
    { bone: 'NPC R UpperArm [RUar]', axis: X, degrees: 3 },
    { bone: 'NPC L Forearm [LLar]', axis: Z, degrees: -13 },
    { bone: 'NPC R Forearm [RLar]', axis: Z, degrees: 13 },
    { bone: 'NPC Spine1 [Spn1]', axis: X, degrees: 2 },
    { bone: 'NPC Pelvis [Pelv]', axis: Z, degrees: 2 },
    { bone: 'NPC Spine1 [Spn1]', axis: X, degrees: 4.5, period: 4 },
    { bone: 'NPC Spine2 [Spn2]', axis: X, degrees: 4, period: 4 },
    { bone: 'NPC Neck [Neck]', axis: X, degrees: 3, period: 4 },
    { bone: 'NPC Head [Head]', axis: Z, degrees: 4.5, period: 8 },
    { bone: 'NPC L UpperArm [LUar]', axis: Z, degrees: 4, period: 8, phase: Math.PI / 2 },
    { bone: 'NPC R UpperArm [RUar]', axis: Z, degrees: -4, period: 8, phase: Math.PI / 2 },
    { bone: 'NPC R Forearm [RLar]', axis: X, degrees: 3, period: 8 },
    { bone: 'NPC Head [Head]', axis: Y, degrees: 3, period: 8 },
    /* Hip sway, opposed to the shoulder so the weight visibly shifts. */
    { bone: 'NPC Pelvis [Pelv]', axis: Z, degrees: 3, period: 8 },
  ],
};

export const AUTHORED_CLIPS: Record<'idle-clip' | 'selfie', AuthoredClipDef> = {
  'idle-clip': IDLE_CLIP,
  selfie: SELFIE,
};
