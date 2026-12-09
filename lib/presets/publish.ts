import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Published presets live outside `public/` (never served as static files)
 * so every read goes through the sanitizing API route below.
 */
const PUBLISHED_DIR = path.join(process.cwd(), 'production', 'published-presets');

/** `crypto.randomUUID`-shaped ids only: hex + hyphens, the one shape `writePublishedPreset` ever writes. */
const ID_RE = /^[a-zA-Z0-9-]+$/;

export function isValidPresetId(id: string): boolean {
  return typeof id === 'string' && id.length > 0 && id.length <= 100 && ID_RE.test(id);
}

function pathFor(id: string): string {
  return path.join(PUBLISHED_DIR, `${id}.json`);
}

/** Atomic publish: write to a temp path, then rename \u2014 matches `lib/mo2/server.ts`. */
export async function writePublishedPreset(id: string, json: string): Promise<void> {
  await fs.mkdir(PUBLISHED_DIR, { recursive: true });
  const dst = pathFor(id);
  const tmp = `${dst}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, json, 'utf-8');
  try {
    await fs.rename(tmp, dst);
  } catch (error) {
    await fs.unlink(tmp).catch(() => {});
    throw error;
  }
}

/** Returns the raw JSON text, or null if the id is invalid or not found. */
export async function readPublishedPreset(id: string): Promise<string | null> {
  if (!isValidPresetId(id)) return null;
  try {
    return await fs.readFile(pathFor(id), 'utf-8');
  } catch {
    return null;
  }
}
