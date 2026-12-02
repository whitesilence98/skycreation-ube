import { Suspense } from 'react';
import { SceneEntry } from '@/components/scenes/SceneEntry';

export default function ScenePage() {
  return (
    <Suspense fallback={null}>
      <SceneEntry />
    </Suspense>
  );
}
