import { readPublishedPreset, isValidPresetId } from '@/lib/presets/publish';

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ presetId: string }> },
) {
  const { presetId } = await params;
  if (!isValidPresetId(presetId)) {
    return Response.json({ error: 'Invalid preset id' }, { status: 404 });
  }
  const text = await readPublishedPreset(presetId);
  if (text === null) {
    return Response.json({ error: 'Preset not found' }, { status: 404 });
  }
  return new Response(text, { headers: { 'Content-Type': 'application/json; charset=utf-8' } });
}
