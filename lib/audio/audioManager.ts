'use client';

import { Howl, Howler } from 'howler';

export type SfxId =
  | 'door_open'
  | 'door_close'
  | 'station_select'
  | 'ui_click'
  | 'footstep';

export interface LoadTrackOptions {
  volume?: number;
  preload?: boolean;
}

class AudioManager {
  private tracks = new Map<SfxId, Howl>();
  private muted = false;
  private masterVolume = 0.7;
  private audioCtx: AudioContext | null = null;
  private hasUserGesture = false;
  private gestureListenersBound = false;

  constructor() {
    if (typeof window !== 'undefined') {
      Howler.volume(this.masterVolume);
      this.bindGestureListeners();
    }
  }

  private bindGestureListeners(): void {
    if (this.gestureListenersBound || typeof window === 'undefined') return;
    this.gestureListenersBound = true;

    const unlock = () => {
      this.hasUserGesture = true;
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('touchstart', unlock);
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
  }

  private getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  loadTrack(
    id: SfxId,
    url: string | string[],
    options?: LoadTrackOptions,
  ): void {
    const existing = this.tracks.get(id);
    if (existing) {
      existing.unload();
    }
    const howl = new Howl({
      src: Array.isArray(url) ? url : [url],
      volume: options?.volume ?? 1,
      preload: options?.preload ?? true,
    });
    this.tracks.set(id, howl);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    Howler.mute(muted);
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMasterVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.masterVolume = clamped;
    Howler.volume(clamped);
  }

  getMasterVolume(): number {
    return this.masterVolume;
  }

  playSfx(id: SfxId): void {
    if (typeof window === 'undefined' || this.muted || this.masterVolume <= 0) {
      return;
    }

    const track = this.tracks.get(id);
    if (track) {
      track.play();
      return;
    }

    this.playSynthFallback(id);
  }

  private playSynthFallback(id: SfxId): void {
    if (!this.hasUserGesture) return;
    const ctx = this.getAudioContext();
    if (!ctx) return;

    const now = ctx.currentTime;
    const vol = this.masterVolume;

    switch (id) {
      case 'door_open': {
        this.synthTone(ctx, {
          type: 'sine',
          startFreq: 210,
          endFreq: 380,
          duration: 0.18,
          gain: 0.12 * vol,
          startTime: now,
        });
        break;
      }
      case 'door_close': {
        this.synthTone(ctx, {
          type: 'triangle',
          startFreq: 260,
          endFreq: 120,
          duration: 0.16,
          gain: 0.12 * vol,
          startTime: now,
        });
        break;
      }
      case 'station_select': {
        this.synthTone(ctx, {
          type: 'sine',
          startFreq: 523.25,
          endFreq: 523.25,
          duration: 0.08,
          gain: 0.09 * vol,
          startTime: now,
        });
        this.synthTone(ctx, {
          type: 'sine',
          startFreq: 659.25,
          endFreq: 659.25,
          duration: 0.12,
          gain: 0.09 * vol,
          startTime: now + 0.055,
        });
        break;
      }
      case 'ui_click': {
        this.synthTone(ctx, {
          type: 'triangle',
          startFreq: 880,
          endFreq: 440,
          duration: 0.035,
          gain: 0.07 * vol,
          startTime: now,
        });
        break;
      }
      case 'footstep': {
        this.synthTone(ctx, {
          type: 'sine',
          startFreq: 125,
          endFreq: 55,
          duration: 0.07,
          gain: 0.09 * vol,
          startTime: now,
        });
        break;
      }
    }
  }

  private synthTone(
    ctx: AudioContext,
    opts: {
      type: OscillatorType;
      startFreq: number;
      endFreq: number;
      duration: number;
      gain: number;
      startTime: number;
    },
  ): void {
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = opts.type;
    osc.frequency.setValueAtTime(opts.startFreq, opts.startTime);
    if (opts.endFreq !== opts.startFreq) {
      osc.frequency.exponentialRampToValueAtTime(
        Math.max(20, opts.endFreq),
        opts.startTime + opts.duration,
      );
    }

    amp.gain.setValueAtTime(0.0001, opts.startTime);
    amp.gain.linearRampToValueAtTime(
      Math.max(0.0001, opts.gain),
      opts.startTime + Math.min(0.012, opts.duration * 0.25),
    );
    amp.gain.exponentialRampToValueAtTime(
      0.0001,
      opts.startTime + opts.duration,
    );

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(opts.startTime);
    osc.stop(opts.startTime + opts.duration + 0.01);
  }
}

export const audioManager = new AudioManager();
export type { AudioManager };
