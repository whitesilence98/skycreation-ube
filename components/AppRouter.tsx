'use client';

import { useEffect, useRef } from 'react';
import { formatAppHash, parseAppHash, type AppRoute, type AppRouteSnapshot } from '@/lib/appRouter';
import { navigateCategory } from '@/lib/editorNav';
import { editorCategory } from '@/lib/faceControls';
import { useCharacter } from '@/lib/store';

function currentSnapshot(): AppRouteSnapshot {
  const char = useCharacter.getState();
  return {
    studioStep: char.studioStep,
    primaryTab: char.primaryTab,
    studioPage: char.studioPage,
    appearanceRootOpen: char.appearanceRootOpen,
  };
}

function applyRouteToStores(route: AppRoute): void {
  const char = useCharacter.getState();
  if (char.appMode !== 'studio') {
    char.setAppMode('studio');
  }

  if (char.studioStep !== route.studioStep) {
    char.setStudioStep(route.studioStep);
  }

  if (route.studioStep === 'customize') {
    const currentCategory = editorCategory(char.primaryTab);
    if (currentCategory !== route.category) {
      navigateCategory(route.category);
    }
    if (useCharacter.getState().studioPage !== route.studioPage) {
      char.setStudioPage(route.studioPage);
    }
    if (useCharacter.getState().appearanceRootOpen !== route.appearanceRootOpen) {
      char.setAppearanceRootOpen(route.appearanceRootOpen);
    }
  }
}

function writeBrowserHash(nextHash: string, mode: 'push' | 'replace'): void {
  if (typeof window === 'undefined') return;
  if (window.location.hash === nextHash) return;
  if (mode === 'push') {
    window.history.pushState(window.history.state, '', nextHash);
  } else {
    window.history.replaceState(window.history.state, '', nextHash);
  }
}

/**
 * Synchronizes Studio workflow steps (`#/preset`, `#/customize/...`, `#/export`),
 * sub-modes, and category drill-downs with `window.location.hash` and browser
 * Back/Forward history without unmounting the 3D WebGL viewport.
 */
export function AppRouter() {
  const hydrated = useCharacter((s) => s.hydrated);
  const applyingFromHistoryRef = useRef(false);
  const initializedRef = useRef(false);

  useEffect(() => {
    if (!hydrated) return;

    if (!initializedRef.current) {
      initializedRef.current = true;
      const parsed = parseAppHash(window.location.hash);
      // Enforce workflow order on fresh load: never jump straight to `#/export`
      // before starting at Preset or Customize.
      if (parsed && parsed.studioStep !== 'export') {
        applyingFromHistoryRef.current = true;
        try {
          applyRouteToStores(parsed);
        } finally {
          applyingFromHistoryRef.current = false;
        }
      } else {
        useCharacter.getState().setStudioStep('preset');
      }
      writeBrowserHash(formatAppHash(currentSnapshot()), 'replace');
    }

    let lastCanonicalHash = formatAppHash(currentSnapshot());
    const syncStoreToUrl = () => {
      if (applyingFromHistoryRef.current) {
        lastCanonicalHash = formatAppHash(currentSnapshot());
        return;
      }
      const nextHash = formatAppHash(currentSnapshot());
      if (nextHash === lastCanonicalHash && window.location.hash === nextHash) return;
      lastCanonicalHash = nextHash;
      writeBrowserHash(nextHash, 'push');
    };

    const unsubChar = useCharacter.subscribe((state, prev) => {
      if (
        state.studioStep === prev.studioStep &&
        state.primaryTab === prev.primaryTab &&
        state.studioPage === prev.studioPage &&
        state.appearanceRootOpen === prev.appearanceRootOpen
      ) {
        return;
      }
      syncStoreToUrl();
    });

    const onUrlChange = () => {
      const parsed = parseAppHash(window.location.hash);
      if (!parsed) {
        writeBrowserHash(formatAppHash(currentSnapshot()), 'replace');
        return;
      }

      const currentHash = formatAppHash(currentSnapshot());
      const targetSnapshotHash = formatAppHash({
        studioStep: parsed.studioStep,
        primaryTab: parsed.primaryTab,
        studioPage: parsed.studioPage,
        appearanceRootOpen: parsed.appearanceRootOpen,
      });

      if (currentHash !== targetSnapshotHash) {
        applyingFromHistoryRef.current = true;
        try {
          applyRouteToStores(parsed);
        } finally {
          applyingFromHistoryRef.current = false;
        }
      }

      const canonical = formatAppHash(currentSnapshot());
      lastCanonicalHash = canonical;
      if (window.location.hash !== canonical) {
        writeBrowserHash(canonical, 'replace');
      }
    };

    window.addEventListener('popstate', onUrlChange);
    window.addEventListener('hashchange', onUrlChange);

    return () => {
      unsubChar();
      window.removeEventListener('popstate', onUrlChange);
      window.removeEventListener('hashchange', onUrlChange);
    };
  }, [hydrated]);

  return null;
}
