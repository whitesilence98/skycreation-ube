'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { cn } from '@/lib/cn';

export interface StudioPreloaderProps {
  visible: boolean;
  manifestSettled?: boolean;
  assetsReady?: boolean;
}

type StageId = 'base' | 'hair' | 'skin' | 'hdri';

interface StageStats {
  started: number;
  loaded: number;
  bytes: number;
}

const STAGE_META: ReadonlyArray<{ id: StageId; label: string; activeText: string }> = [
  { id: 'base', label: 'Base Mesh & Rigging', activeText: 'Loading Base Mesh & XP32 Rig…' },
  { id: 'hair', label: 'Hair Strands & Physics', activeText: 'Streaming Hair Strands & Physics…' },
  { id: 'skin', label: 'Skin PBR & Morphs', activeText: 'Compiling PBR Shaders & Morphs…' },
  { id: 'hdri', label: 'HDRI Studio & ENB', activeText: 'Finalizing HDRI Studio & ENB…' },
];

function classifyAssetUrl(url: string): StageId {
  const u = url.toLowerCase();
  if (u.includes('hair') || u.includes('scalp')) return 'hair';
  if (u.includes('.hdr') || u.includes('.exr') || u.includes('env') || u.includes('ibl')) return 'hdri';
  if (
    u.includes('skin') ||
    u.includes('face') ||
    u.includes('eye') ||
    u.includes('brow') ||
    u.includes('lash') ||
    u.includes('makeup') ||
    u.includes('tattoo') ||
    u.includes('morph') ||
    u.includes('.tri') ||
    u.includes('.dds') ||
    u.includes('.png') ||
    u.includes('.webp') ||
    u.includes('.jpg')
  ) {
    return 'skin';
  }
  return 'base';
}

function formatMb(bytes: number): string {
  if (bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * 00 Preloader — Asset Pipeline matching Stitch `00_preloader_asset_pipeline.html`.
 * Tracks real Three.js `DefaultLoadingManager` asset counts and browser
 * `PerformanceResourceTiming` bytes, transfer speed, and cache hits.
 */
export function StudioPreloader({
  visible,
  manifestSettled = false,
  assetsReady = false,
}: StudioPreloaderProps) {
  const startTimeRef = useRef<number>(typeof performance !== 'undefined' ? performance.now() : Date.now());
  const [totalItems, setTotalItems] = useState(0);
  const [loadedItems, setLoadedItems] = useState(0);
  const [stageStats, setStageStats] = useState<Record<StageId, StageStats>>({
    base: { started: 0, loaded: 0, bytes: 0 },
    hair: { started: 0, loaded: 0, bytes: 0 },
    skin: { started: 0, loaded: 0, bytes: 0 },
    hdri: { started: 0, loaded: 0, bytes: 0 },
  });
  const [totalBytes, setTotalBytes] = useState(0);
  const [speedMbps, setSpeedMbps] = useState(0);
  const [cacheSource, setCacheSource] = useState<'CACHE: BROWSER' | 'NETWORK'>('NETWORK');

  useEffect(() => {
    if (!visible) return;

    const mgr = THREE.DefaultLoadingManager;
    const prevOnStart = mgr.onStart;
    const prevOnProgress = mgr.onProgress;
    const prevOnLoad = mgr.onLoad;
    const prevOnError = mgr.onError;

    const urlStageMap = new Map<string, StageId>();
    const countedUrls = new Set<string>();

    const syncResourceTimings = () => {
      if (typeof performance === 'undefined' || !performance.getEntriesByType) return;
      const entries = performance.getEntriesByType('resource') as PerformanceResourceTiming[];
      let sumBytes = 0;
      let cachedCount = 0;
      let networkCount = 0;
      const stageBytes: Record<StageId, number> = { base: 0, hair: 0, skin: 0, hdri: 0 };

      for (const entry of entries) {
        const name = entry.name;
        const isAsset =
          name.includes('/assets/') ||
          name.includes('/api/mo2/') ||
          name.includes('/api/nif') ||
          /\.(glb|gltf|nif|tri|osd|hdr|exr|dds|webp|png|jpg)(\?|$)/i.test(name);
        if (!isAsset) continue;

        const size = entry.decodedBodySize || entry.encodedBodySize || entry.transferSize || 0;
        sumBytes += size;
        if (entry.transferSize === 0 && size > 0) cachedCount++;
        else if (entry.transferSize > 0) networkCount++;

        const stage = urlStageMap.get(name) ?? classifyAssetUrl(name);
        stageBytes[stage] += size;
      }

      const elapsedSec = Math.max(0.25, (performance.now() - startTimeRef.current) / 1000);
      setTotalBytes(sumBytes);
      setSpeedMbps(sumBytes / (1024 * 1024) / elapsedSec);
      setCacheSource(cachedCount > networkCount ? 'CACHE: BROWSER' : 'NETWORK');
      setStageStats((prev) => ({
        base: { ...prev.base, bytes: stageBytes.base },
        hair: { ...prev.hair, bytes: stageBytes.hair },
        skin: { ...prev.skin, bytes: stageBytes.skin },
        hdri: { ...prev.hdri, bytes: stageBytes.hdri },
      }));
    };

    mgr.onStart = (url, itemsLoaded, itemsTotal) => {
      const stage = classifyAssetUrl(url);
      urlStageMap.set(url, stage);
      setTotalItems(itemsTotal);
      setLoadedItems(itemsLoaded);
      setStageStats((prev) => ({
        ...prev,
        [stage]: { ...prev[stage], started: prev[stage].started + 1 },
      }));
      prevOnStart?.(url, itemsLoaded, itemsTotal);
    };

    mgr.onProgress = (url, itemsLoaded, itemsTotal) => {
      const stage = urlStageMap.get(url) ?? classifyAssetUrl(url);
      setTotalItems(itemsTotal);
      setLoadedItems(itemsLoaded);
      if (!countedUrls.has(url)) {
        countedUrls.add(url);
        setStageStats((prev) => ({
          ...prev,
          [stage]: { ...prev[stage], loaded: prev[stage].loaded + 1 },
        }));
      }
      syncResourceTimings();
      prevOnProgress?.(url, itemsLoaded, itemsTotal);
    };

    mgr.onLoad = () => {
      syncResourceTimings();
      prevOnLoad?.();
    };

    mgr.onError = (url) => {
      const stage = urlStageMap.get(url) ?? classifyAssetUrl(url);
      if (!countedUrls.has(url)) {
        countedUrls.add(url);
        setStageStats((prev) => ({
          ...prev,
          [stage]: { ...prev[stage], loaded: prev[stage].loaded + 1 },
        }));
      }
      prevOnError?.(url);
    };

    const poll = window.setInterval(syncResourceTimings, 250);

    return () => {
      window.clearInterval(poll);
      mgr.onStart = prevOnStart;
      mgr.onProgress = prevOnProgress;
      mgr.onLoad = prevOnLoad;
      mgr.onError = prevOnError;
    };
  }, [visible]);

  const pct = assetsReady
    ? 100
    : totalItems > 0
      ? Math.min(98, Math.max(manifestSettled ? 15 : 5, Math.round((loadedItems / totalItems) * 95)))
      : manifestSettled
        ? 15
        : 5;

  const activeStage =
    STAGE_META.find((s) => stageStats[s.id].started > stageStats[s.id].loaded) ??
    STAGE_META.find((s) => stageStats[s.id].started === 0) ??
    STAGE_META[STAGE_META.length - 1];

  return (
    <div
      aria-hidden={!visible}
      className={cn(
        'pointer-events-none fixed inset-0 z-[50] flex flex-col items-center justify-center p-6 bg-surface transition-opacity duration-500 select-none',
        visible ? 'opacity-100' : 'opacity-0',
      )}
    >
      {/* Subtle Atmospheric Studio Backdrop */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_60%_55%_at_50%_45%,rgba(214,184,132,0.06)_0%,rgba(20,22,28,0.4)_50%,rgba(17,19,24,0.95)_100%)]" />

      {/* Centered Frosted-Slate Preloader Card */}
      <div className="relative z-10 w-full max-w-[460px] rounded-md bg-surface-container-low/90 backdrop-blur-[18px] border border-outline-variant p-6 space-y-4">
        {/* Studio Brand Header */}
        <header className="flex items-center justify-between pb-3 border-b border-outline-variant">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-surface-container border border-outline-variant flex items-center justify-center text-primary">
              <svg
                viewBox="0 0 24 24"
                className="w-4 h-4 fill-none stroke-current"
                strokeWidth={1.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                <path d="m3.3 7 8.7 5 8.7-5" />
                <path d="M12 22V12" />
              </svg>
            </div>
            <div>
              <h1 className="font-title text-[14px] font-medium text-on-surface tracking-wide leading-tight">
                SIMGIRL STUDIO
              </h1>
              <p className="font-mono text-[10px] text-on-surface-variant tracking-[0.25px]">
                3D CHARACTER ENGINE
              </p>
            </div>
          </div>
          <span className="font-mono text-[10px] text-on-surface-variant px-2 py-1 rounded bg-surface-container border border-outline-variant tabular-nums">
            v0.9.4 · WEBGL2
          </span>
        </header>

        {/* Active Asset Stage & Tabular Percentage */}
        <section aria-label="Asset loading progress" className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <span role="status" className="font-body text-[12px] text-on-surface">
              {assetsReady
                ? 'Viewport Ready'
                : !manifestSettled
                  ? 'Resolving Asset Manifest…'
                  : activeStage.activeText}
            </span>
            <span className="font-mono text-[16px] font-medium text-primary tabular-nums">
              {pct}%
            </span>
          </div>

          {/* Precision 4px Progress Track */}
          <div
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Asset preload progress"
            className="w-full h-1 rounded-full bg-surface-container-high overflow-hidden"
          >
            <div
              className="h-full bg-primary rounded-full transition-[width] duration-150 ease-out"
              style={{ width: `${pct}%` }}
            />
          </div>
        </section>

        {/* Asset Bundle Pipeline Checklist */}
        <section
          aria-label="Asset bundles"
          className="rounded bg-surface-container/60 border border-outline-variant divide-y divide-outline-variant"
        >
          {STAGE_META.map((stage) => {
            const st = stageStats[stage.id];
            const isReady = assetsReady || (st.started > 0 && st.loaded >= st.started);
            const isLoading = !isReady && st.started > st.loaded;

            return (
              <div
                key={stage.id}
                className={cn(
                  'min-h-10 px-3 py-2 flex items-center justify-between gap-2 transition-colors',
                  isLoading && 'bg-surface-container-high/70',
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  {isReady ? (
                    <svg
                      viewBox="0 0 24 24"
                      className="w-3.5 h-3.5 text-primary shrink-0 fill-none stroke-current"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  ) : isLoading ? (
                    <svg
                      viewBox="0 0 24 24"
                      className="w-3.5 h-3.5 text-primary shrink-0 animate-spin fill-none stroke-current motion-reduce:animate-none"
                      strokeWidth={1.75}
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                    </svg>
                  ) : (
                    <svg
                      viewBox="0 0 24 24"
                      className="w-3.5 h-3.5 text-on-surface-variant shrink-0 fill-none stroke-current"
                      strokeWidth={1.5}
                      strokeLinecap="round"
                      strokeDasharray="3 3"
                      aria-hidden="true"
                    >
                      <circle cx="12" cy="12" r="9" />
                    </svg>
                  )}
                  <span
                    className={cn(
                      'font-body text-[12px] truncate',
                      isReady || isLoading ? 'text-on-surface' : 'text-on-surface-variant',
                    )}
                  >
                    {stage.label}
                  </span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className={cn(
                      'font-mono text-[10px] tabular-nums',
                      isLoading ? 'text-on-surface' : 'text-on-surface-variant',
                    )}
                  >
                    {st.bytes > 0 ? formatMb(st.bytes) : st.started > 0 ? `${st.loaded}/${st.started}` : '—'}
                  </span>
                  <span
                    className={cn(
                      'font-mono text-[10px] uppercase',
                      isReady || isLoading ? 'text-primary' : 'text-on-surface-variant',
                    )}
                  >
                    {isReady ? 'READY' : isLoading ? 'LOADING' : 'QUEUED'}
                  </span>
                </div>
              </div>
            );
          })}
        </section>

        {/* Telemetry Footer */}
        <footer className="pt-1 flex items-center justify-between text-on-surface-variant">
          <span className="font-mono text-[10px] tabular-nums">
            {totalBytes > 0
              ? `${formatMb(totalBytes)} · ${speedMbps.toFixed(1)} MB/s`
              : `${loadedItems} / ${totalItems || '—'} ASSETS`}
          </span>
          <span className="font-mono text-[10px]">{cacheSource}</span>
        </footer>
      </div>

      {/* Subtle Bottom Note */}
      <p className="relative z-10 mt-3 font-mono text-[10px] text-on-surface-variant text-center">
        Initializing 3D Viewport — First launch caches studio assets locally
      </p>
    </div>
  );
}
