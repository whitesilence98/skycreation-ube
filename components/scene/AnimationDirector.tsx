'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { useCharacter } from '@/lib/store';
import type { SkeletonRegistry } from '@/lib/character/skeleton';
import { setActiveAnimation, stepMixer } from '@/lib/character/animation';
import { isFullBodyAnimation } from '@/lib/animations/authoredAnimation';
import {
  loadAllGlbClipsForRegistry,
  type GlbAnimationMeta,
} from '@/lib/animations/glbClipRetarget';
import {
  IDLE_FADE_SECONDS,
  SVFI_BASE_IDLE_ID,
  SVFI_PACK_URL,
  nextBaseIdleDelaySeconds,
  pickNextIdleFidget,
} from '@/lib/animations/idleFidget';
import { resolveArmCollisions } from '@/lib/character/armCollision';
import { useBodySlideStore } from '@/lib/bodyslide/store';
import { BlinkController, applyBlinkWeights } from '@/lib/morphs/blinkController';
import { applyFacialExpressionWeights } from '@/lib/morphs/facialExpressionMorphs';

export interface AnimationDirectorProps {
  registry: SkeletonRegistry;
  /** Optional head/face root traversed for named blink morph targets (`eyeBlinkLeft`, `eyeBlinkRight`, etc.). */
  rigRoot?: THREE.Object3D | null;
  /**
   * Snapshot of the applied pose, built by `HeadModel` immediately after it
   * writes the pose to the bones. Passing the clip (rather than snapshotting
   * live bones on a later frame) removes any race with the mixer's own writes.
   */
  poseClip: THREE.AnimationClip | null;
  /** Id of the pose `poseClip` was built from; a change crossfades. */
  poseId: string;
  /**
   * Runs after the mixer writes this frame. `HeadModel` uses it to make the
   * facial rig and neck seam follow the animated head bone.
   */
  onAfterFrame?: () => void;
}

const POSE_FADE_SECONDS = 0.35;
const LOCOMOTION_FADE_SECONDS = 0.18;

/** Eagerly loaded core locomotion pack (small ~434 KB). */
const CORE_ANIMATION_PACK = '/assets/animations/animations.glb';

/** On-demand packs: metadata is shown immediately, GLB is fetched only when first selected. */
const LAZY_ANIMATION_PACKS: readonly { url: string; metas: readonly GlbAnimationMeta[] }[] = [
  {
    url: '/assets/animations/workout.glb',
    metas: Array.from({ length: 6 }, (_, i) => ({
      id: `workout${i + 1}`,
      glbName: `workout${i + 1}`,
      label: `Workout ${i + 1}`,
      category: 'other' as const,
    })),
  },
  {
    url: '/assets/animations/workout_crouching.glb',
    metas: Array.from({ length: 11 }, (_, i) => ({
      id: `workout_crouch${i + 1}`,
      glbName: `workout_crouch${i + 1}`,
      label: `Workout Crouch ${i + 1}`,
      category: 'other' as const,
    })),
  },
];

const LAZY_PACK_BY_CLIP_ID = new Map<string, string>(
  LAZY_ANIMATION_PACKS.flatMap((pack) => pack.metas.map((m) => [m.id, pack.url] as const)),
);
const LAZY_PACK_METAS: GlbAnimationMeta[] = LAZY_ANIMATION_PACKS.flatMap((pack) => [...pack.metas]);

/**
 * Drives the shared XP32 skeleton with an `AnimationMixer`.
 *
 * Two layers:
 *
 *  - a **base pose** action playing `poseClip`; changing pose crossfades from
 *    the previous one (0.35 s).
 *  - an **additive idle** action: deterministic breathing/sway deltas that
 *    compose onto whatever the base action writes. `makeClipAdditive` reduces
 *    it to a pure delta, so one idle clip layers over every pose.
 *
 * `rest` mutes idle (base pose holds); pausing pins the mixer's `timeScale` to
 * zero so every bone â€” and any crossfade in flight â€” freezes.
 *
 * The subscription uses priority `-1` so it runs before `BodyPhysics` (default
 * priority 0), which then settles soft-body bones on top of this frame's pose.
 */
export function AnimationDirector({
  registry,
  rigRoot,
  poseClip,
  poseId,
  onAfterFrame,
}: AnimationDirectorProps) {
  const animationId = useCharacter((s) => s.animationId);
  const animationPlaying = useCharacter((s) => s.animationPlaying);
  const animationSpeed = useCharacter((s) => s.animationSpeed);
  const autoBlink = useCharacter((s) => s.autoBlink);
  const blinkPreview = useCharacter((s) => s.blinkPreview);
  const blinkPulseNonce = useCharacter((s) => s.blinkPulseNonce);
  const facialExpressions = useCharacter((s) => s.facialExpressions);
  const blinkController = useMemo(() => new BlinkController(), []);
  const lastPulseRef = useRef(blinkPulseNonce);

  const mixer = useMemo(() => new THREE.AnimationMixer(registry.group), [registry]);
  const poseActionRef = useRef<THREE.AnimationAction | null>(null);
  /** Current + outgoing pose clips, retained so a fade is never uncached. */
  const poseClipsRef = useRef<THREE.AnimationClip[]>([]);
  const locomotionActionRef = useRef<THREE.AnimationAction | null>(null);
  const locomotionClipsRef = useRef<THREE.AnimationClip[]>([]);
  const fidgetStateRef = useRef<{
    playingFidget: boolean;
    timer: number;
    lastFidgetId: string | null;
    fidgetAction: THREE.AnimationAction | null;
  }>({
    playingFidget: false,
    timer: nextBaseIdleDelaySeconds(),
    lastFidgetId: null,
    fidgetAction: null,
  });
  const lastPoseIdRef = useRef<string | null>(null);
  /** Blender-authored GLB clips, retargeted onto this registry. */
  const [glbClips, setGlbClips] = useState<Map<string, THREE.AnimationClip>>(new Map());
  const glbClipsRef = useRef<Map<string, THREE.AnimationClip>>(glbClips);
  glbClipsRef.current = glbClips;
  const [registryReady, setRegistryReady] = useState(() => registry.byName.size > 0);
  const playingRef = useRef(animationPlaying);
  playingRef.current = animationPlaying;
  const animationIdRef = useRef(animationId);
  animationIdRef.current = animationId;

  const [registryVersion, setRegistryVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const unsub = registry.subscribe(() => {
      // Defer state bump out of SkinnedPart's render/useMemo registration pass.
      queueMicrotask(() => {
        if (active) setRegistryVersion((v) => v + 1);
      });
    });
    return () => {
      active = false;
      unsub();
    };
  }, [registry]);

  /* Swap in a new base-pose snapshot. A changed pose fades from the old one;
     a rebuild for the same pose (mesh/intensity change) swaps instantly. */
  useEffect(() => {
    if (!poseClip) return;
    const changed = lastPoseIdRef.current !== null && lastPoseIdRef.current !== poseId;
    const next = mixer.clipAction(poseClip);
    next.setLoop(THREE.LoopRepeat, Infinity);
    next.enabled = true;
    next.play();

    const previous = poseActionRef.current;
    if (previous && previous !== next) {
      /* A paused mixer cannot advance a fade, so swap instead of freezing on
         the outgoing pose. */
      if (changed && playingRef.current) {
        next.setEffectiveWeight(1);
        previous.crossFadeTo(next, POSE_FADE_SECONDS, false);
      } else {
        previous.stop();
        next.setEffectiveWeight(1);
      }
    } else {
      next.setEffectiveWeight(1);
    }

    /* Keep the new clip plus the one still fading out; evict anything older.
       Uncaching the outgoing clip outright would cancel its crossfade. */
    const retained = [poseClip, ...poseClipsRef.current.filter((c) => c !== poseClip)].slice(0, 2);
    for (const stale of poseClipsRef.current) {
      if (!retained.includes(stale)) mixer.uncacheClip(stale);
    }
    poseClipsRef.current = retained;
    poseActionRef.current = next;
    lastPoseIdRef.current = poseId;

    /* Apply the current locomotion/rest choice before the next frame runs. */
    const curAnim = animationIdRef.current;
    const isClip = Boolean(locomotionActionRef.current) && isFullBodyAnimation(curAnim);
    if (isClip) {
      next.setEffectiveWeight(0);
    }
    // `animationId` is intentionally read for the new action only; the effect
    // below keeps the live choice in sync without rebuilding pose clips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mixer, poseClip, poseId, registry]);

  /* Fetch any converted animations.glb once the registry has bones. Missing file (404)
     is normal until the user drops a converted animation file in
     `public/assets/animations/animations.glb` — blink & static poses still run. */
  const loadedPacksRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!registryReady || registry.byName.size === 0) return;
    let cancelled = false;
    loadedPacksRef.current = new Set([CORE_ANIMATION_PACK]);
    loadAllGlbClipsForRegistry(CORE_ANIMATION_PACK, registry)
      .catch(() => null)
      .then((result) => {
        if (cancelled) return;
        const clips = new Map<string, THREE.AnimationClip>();
        const metas: GlbAnimationMeta[] = [];
        if (result) {
          for (const [id, clip] of result.clips) clips.set(id, clip);
          metas.push(...result.metas);
        }
        metas.push(...LAZY_PACK_METAS);
        setGlbClips(clips);
        useCharacter.getState().setAvailableAnimations(metas);

        // Background-load SDB SVFI feminine idles after core locomotion pack.
        loadedPacksRef.current.add(SVFI_PACK_URL);
        loadAllGlbClipsForRegistry(SVFI_PACK_URL, registry)
          .catch(() => {
            loadedPacksRef.current.delete(SVFI_PACK_URL);
            return null;
          })
          .then((svfi) => {
            if (cancelled || !svfi) return;
            setGlbClips((prev) => {
              const next = new Map(prev);
              for (const [id, clip] of svfi.clips) next.set(id, clip);
              return next;
            });
            const store = useCharacter.getState();
            const baseAnimations = store.availableAnimations.filter((m) => m.id !== 'mt_idle');
            const existingIds = new Set(baseAnimations.map((m) => m.id));
            const svfiMetas: GlbAnimationMeta[] = svfi.metas
              .filter((m) => !existingIds.has(m.id))
              .map((m) => ({ ...m, category: 'Idle' as const }));
            if (svfiMetas.length > 0 || baseAnimations.length !== store.availableAnimations.length) {
              store.setAvailableAnimations([...baseAnimations, ...svfiMetas]);
            }
            if (store.animationId === 'mt_idle' && svfi.clips.has(SVFI_BASE_IDLE_ID)) {
              store.setAnimationId(SVFI_BASE_IDLE_ID);
            }
          });
      });
    return () => {
      cancelled = true;
    };
  }, [registry, registryReady]);

  /* Lazy-load an on-demand animation pack the first time one of its clips is selected. */
  useEffect(() => {
    if (!registryReady || registry.byName.size === 0) return;
    const packUrl = LAZY_PACK_BY_CLIP_ID.get(animationId);
    if (!packUrl || loadedPacksRef.current.has(packUrl)) return;
    let cancelled = false;
    loadedPacksRef.current.add(packUrl);
    loadAllGlbClipsForRegistry(packUrl, registry)
      .catch(() => {
        loadedPacksRef.current.delete(packUrl);
        return null;
      })
      .then((result) => {
        if (cancelled || !result) return;
        setGlbClips((prev) => {
          const next = new Map(prev);
          for (const [id, clip] of result.clips) next.set(id, clip);
          return next;
        });
      });
    return () => {
      cancelled = true;
    };
  }, [animationId, registry, registryReady]);

  useEffect(() => {
    const previous = locomotionActionRef.current;
    // Reset any in-flight idle fidget whenever the selected animation changes.
    fidgetStateRef.current.playingFidget = false;
    fidgetStateRef.current.fidgetAction = null;
    fidgetStateRef.current.timer = nextBaseIdleDelaySeconds();

    if (isFullBodyAnimation(animationId)) {
      const clip = glbClips.get(animationId);
      if (clip) {
        setActiveAnimation(animationId, clip);
        poseActionRef.current?.setEffectiveWeight(0);
        const action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.enabled = true;
        action.reset();
        action.play();

        if (previous && previous !== action) {
          if (playingRef.current) {
            action.setEffectiveWeight(1);
            previous.crossFadeTo(action, LOCOMOTION_FADE_SECONDS, false);
          } else {
            previous.stop();
            action.setEffectiveWeight(1);
          }
        } else {
          action.setEffectiveWeight(1);
        }

        const retained = [clip, ...locomotionClipsRef.current.filter((c) => c !== clip)].slice(0, 2);
        for (const stale of locomotionClipsRef.current) {
          if (!retained.includes(stale)) mixer.uncacheClip(stale);
        }
        locomotionClipsRef.current = retained;
        locomotionActionRef.current = action;
        return;
      }
    }

    setActiveAnimation(animationId, null);
    previous?.stop();
    locomotionActionRef.current = null;
    for (const stale of locomotionClipsRef.current) {
      mixer.uncacheClip(stale);
    }
    locomotionClipsRef.current = [];
    poseActionRef.current?.setEffectiveWeight(1);
  }, [mixer, registry, animationId, registryVersion, glbClips]);

  useEffect(() => {
    if (blinkPulseNonce === lastPulseRef.current) return;
    lastPulseRef.current = blinkPulseNonce;
    blinkController.triggerBlink();
  }, [blinkPulseNonce, blinkController]);

  useEffect(() => {
    const w = blinkPreview ?? 0;
    if (blinkPreview !== null || !autoBlink) {
      applyBlinkWeights(rigRoot, w, w);
      applyBlinkWeights(registry.group, w, w);
    }
  }, [autoBlink, blinkPreview, rigRoot, registry]);

  const lastBlinkRef = useRef<{ left: number; right: number }>({ left: -1, right: -1 });
  const hasActiveExpr = Object.values(facialExpressions).some((v) => Math.abs(v) > 1e-4);

  useEffect(() => {
    applyFacialExpressionWeights(rigRoot, facialExpressions);
    applyFacialExpressionWeights(registry.group, facialExpressions);
  }, [facialExpressions, rigRoot, registry]);

  useFrame((_, delta) => {
    if (!registryReady && registry.byName.size > 0) {
      setRegistryReady(true);
    }
    if (!poseActionRef.current) return;
    /* One clamp for the whole rig: BodyPhysics and SecondaryPhysics both read
       this frame's world matrices, so a backgrounded-tab delta must not reach
       the mixer and desynchronise them from the springs. */
    const dt = Math.min(delta, 0.033);
    stepMixer(mixer, dt, animationPlaying, animationSpeed);

    // Weighted-random SVFI idle fidget scheduler (active whenever svfi_base_idle plays).
    if (animationPlaying && animationIdRef.current === SVFI_BASE_IDLE_ID) {
      const clips = glbClipsRef.current;
      const baseClip = clips.get(SVFI_BASE_IDLE_ID);
      const fs = fidgetStateRef.current;
      if (baseClip && locomotionActionRef.current) {
        if (!fs.playingFidget) {
          fs.timer -= dt * animationSpeed;
          if (fs.timer <= 0) {
            const nextId = pickNextIdleFidget(clips, fs.lastFidgetId);
            const fidgetClip = nextId ? clips.get(nextId) : null;
            if (nextId && fidgetClip) {
              const fidgetAction = mixer.clipAction(fidgetClip);
              fidgetAction.setLoop(THREE.LoopOnce, 1);
              fidgetAction.clampWhenFinished = true;
              fidgetAction.enabled = true;
              fidgetAction.reset();
              fidgetAction.setEffectiveWeight(1);
              fidgetAction.play();
              locomotionActionRef.current.crossFadeTo(fidgetAction, IDLE_FADE_SECONDS, false);
              locomotionActionRef.current = fidgetAction;
              locomotionClipsRef.current = [
                fidgetClip,
                ...locomotionClipsRef.current.filter((c) => c !== fidgetClip),
              ].slice(0, 2);
              fs.playingFidget = true;
              fs.lastFidgetId = nextId;
              fs.fidgetAction = fidgetAction;
            } else {
              fs.timer = nextBaseIdleDelaySeconds();
            }
          }
        } else if (fs.fidgetAction) {
          const remaining = fs.fidgetAction.getClip().duration - fs.fidgetAction.time;
          if (remaining <= IDLE_FADE_SECONDS) {
            const baseAction = mixer.clipAction(baseClip);
            baseAction.setLoop(THREE.LoopRepeat, Infinity);
            baseAction.enabled = true;
            baseAction.reset();
            baseAction.setEffectiveWeight(1);
            baseAction.play();
            fs.fidgetAction.crossFadeTo(baseAction, IDLE_FADE_SECONDS, false);
            locomotionActionRef.current = baseAction;
            locomotionClipsRef.current = [
              baseClip,
              ...locomotionClipsRef.current.filter((c) => c !== baseClip),
            ].slice(0, 2);
            fs.playingFidget = false;
            fs.fidgetAction = null;
            fs.timer = nextBaseIdleDelaySeconds();
          }
        }
      }
    }
    registry.updateWorld();
    const { weight, bodyCollisionsEnabled } = useCharacter.getState();
    if (bodyCollisionsEnabled) {
      resolveArmCollisions(registry, weight, useBodySlideStore.getState().sliders);
    }
    const { left, right } =
      blinkPreview !== null
        ? { left: blinkPreview, right: blinkPreview }
        : blinkController.step(
            dt * (animationPlaying ? animationSpeed : 1),
            autoBlink && animationPlaying,
          );
    if (
      Math.abs(left - lastBlinkRef.current.left) > 1e-4 ||
      Math.abs(right - lastBlinkRef.current.right) > 1e-4
    ) {
      lastBlinkRef.current.left = left;
      lastBlinkRef.current.right = right;
      applyBlinkWeights(rigRoot, left, right);
      applyBlinkWeights(registry.group, left, right);
    }
    if (hasActiveExpr) {
      applyFacialExpressionWeights(rigRoot, facialExpressions);
      applyFacialExpressionWeights(registry.group, facialExpressions);
    }
    /* The head-follow and BodyPhysics read world matrices this frame; they
       must reflect the mixer's output before either runs. */
    registry.updateWorld();
    onAfterFrame?.();
  }, -1);

  useEffect(() => () => {
    mixer.stopAllAction();
    mixer.uncacheRoot(registry.group);
  }, [mixer, registry]);

  return null;
}
