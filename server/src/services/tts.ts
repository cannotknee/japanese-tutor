import { cacheKey, getCachedAudio, putCachedAudio } from './audioCache';
import { VOICEVOX_SPEAKER, VOICEVOX_URL } from './voicevoxEngine';

/**
 * Text-to-speech via the free local VOICEVOX engine, with a disk cache in front.
 * If the engine is unavailable this throws, and the client falls back to the
 * browser's built-in speech synthesis.
 */

const VOICEVOX_TIMEOUT_MS = 15_000;
const SPEED = 0.9;
/** For "say that again slowly" requests. */
const SLOW_SPEED = 0.7;

async function synthesizeWithVoicevox(text: string, speed: number): Promise<Buffer> {
  const signal = AbortSignal.timeout(VOICEVOX_TIMEOUT_MS);
  const params = new URLSearchParams({ text, speaker: String(VOICEVOX_SPEAKER) });
  const queryRes = await fetch(`${VOICEVOX_URL}/audio_query?${params}`, { method: 'POST', signal });
  if (!queryRes.ok) throw new Error(`VOICEVOX audio_query ${queryRes.status}`);
  const query = (await queryRes.json()) as { speedScale: number };
  query.speedScale = speed;

  const synthRes = await fetch(`${VOICEVOX_URL}/synthesis?speaker=${VOICEVOX_SPEAKER}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(query),
    signal,
  });
  if (!synthRes.ok) throw new Error(`VOICEVOX synthesis ${synthRes.status}`);
  return Buffer.from(await synthRes.arrayBuffer());
}

/** Emoji aren't spoken, and stripping them lets otherwise-identical lines share a cache entry. */
function normalize(text: string): string {
  return text
    .replace(/\s*[\p{Extended_Pictographic}️‍]+\s*/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function synthesizeSpeech(
  rawText: string,
  { slow = false } = {},
): Promise<{ audio: Buffer; cached: boolean }> {
  const text = normalize(rawText);
  if (!text) throw new Error('Nothing to speak after removing emoji');

  const speed = slow ? SLOW_SPEED : SPEED;
  // Includes everything that affects the audio, so changed settings don't hit stale entries.
  const key = cacheKey({ speaker: VOICEVOX_SPEAKER, speed, text });
  const cached = getCachedAudio(key);
  if (cached) return { audio: cached, cached: true };

  const audio = await synthesizeWithVoicevox(text, speed);
  putCachedAudio(key, audio);
  return { audio, cached: false };
}
