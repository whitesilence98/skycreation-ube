import { writePublishedPreset } from '@/lib/presets/publish';

/**
 * POST /api/presets \u2014 publish a preset to a public, shareable, read-only URL.
 *
 * Body is a `PresetFile` (see `lib/presetIO.ts`). This route does not
 * validate the preset's internal shape beyond "is non-empty JSON": the
 * public viewer (`app/p/[presetId]`) runs it through `parsePreset`, which is
 * the one place that already owns that contract.
 *
 * No auth, no listing/gallery, no rate-limiting, no expiry \u2014 explicitly out
 * of scope for this task.
 */
export async function POST(request: Request) {
  const text = await request.text();
  if (!text.trim()) {
    return Response.json({ error: 'Request body is empty' }, { status: 400 });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return Response.json({ error: 'Request body is not valid JSON' }, { status: 400 });
  }
  if (!parsed || typeof parsed !== 'object') {
    return Response.json({ error: 'Request body must be a JSON object' }, { status: 400 });
  }

  const id = crypto.randomUUID();
  try {
    await writePublishedPreset(id, JSON.stringify(parsed));
  } catch {
    return Response.json({ error: 'Failed to publish preset' }, { status: 500 });
  }

  return Response.json({ id });
}
