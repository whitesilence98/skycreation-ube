'use client';

import { useEffect } from 'react';
import { useThree } from '@react-three/fiber';
import { capturePortrait, type PortraitCaptureOptions } from '@/lib/portrait/offscreenCapture';
import { registerPortraitCapture, unregisterPortraitCapture } from '@/lib/portrait/captureRegistry';

export function PortraitCaptureBridge() {
  const { scene, camera } = useThree();

  useEffect(() => {
    const handleCapture = (opts?: PortraitCaptureOptions) => capturePortrait(scene, opts, camera);
    registerPortraitCapture(handleCapture);
    return () => {
      unregisterPortraitCapture(handleCapture);
    };
  }, [scene, camera]);

  return null;
}
