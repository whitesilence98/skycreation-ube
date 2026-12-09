import { notFound } from 'next/navigation';
import { readPublishedPreset } from '@/lib/presets/publish';
import { PublicPresetViewer } from './PublicPresetViewer';

export default async function PublicPresetPage({
  params,
}: {
  params: Promise<{ presetId: string }>;
}) {
  const { presetId } = await params;
  const text = await readPublishedPreset(presetId);
  if (text === null) notFound();

  return <PublicPresetViewer presetJson={text} />;
}
