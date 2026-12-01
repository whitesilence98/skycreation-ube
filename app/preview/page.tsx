import type { Metadata } from 'next';
import { PosePreview } from '@/components/scene/PosePreview';

export const metadata: Metadata = { title: 'Pose Studio' };

/** Full-screen pose studio: the real character, the same four lights. */
export default function PreviewPage() {
  return <PosePreview />;
}
