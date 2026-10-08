import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { PROJECT_ROOT } from '../db/db';

/**
 * Disk cache for synthesized speech (WAV): one file per (voice settings, text) pair.
 * When the cache exceeds its size cap, least-recently-used files are evicted.
 */
const CACHE_DIR = process.env.TTS_CACHE_DIR ?? path.join(PROJECT_ROOT, 'data', 'tts-cache');
const MAX_BYTES = Number(process.env.TTS_CACHE_MAX_MB ?? 500) * 1024 * 1024;

export function cacheKey(parts: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

export function getCachedAudio(key: string): Buffer | undefined {
  const file = path.join(CACHE_DIR, `${key}.wav`);
  try {
    const audio = fs.readFileSync(file);
    const now = new Date();
    fs.utimesSync(file, now, now); // mtime doubles as last-used time for eviction
    return audio;
  } catch {
    return undefined;
  }
}

export function putCachedAudio(key: string, audio: Buffer) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const file = path.join(CACHE_DIR, `${key}.wav`);
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, audio);
  fs.renameSync(tmp, file);
  evictIfOverCap();
}

function evictIfOverCap() {
  const files = fs
    .readdirSync(CACHE_DIR)
    .filter((f) => f.endsWith('.wav'))
    .map((f) => {
      const stat = fs.statSync(path.join(CACHE_DIR, f));
      return { file: path.join(CACHE_DIR, f), size: stat.size, used: stat.mtimeMs };
    });

  let total = files.reduce((sum, f) => sum + f.size, 0);
  if (total <= MAX_BYTES) return;

  for (const f of files.sort((a, b) => a.used - b.used)) {
    fs.rmSync(f.file, { force: true });
    total -= f.size;
    if (total <= MAX_BYTES * 0.9) break;
  }
}
