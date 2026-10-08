import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';

export const VOICEVOX_URL = process.env.VOICEVOX_URL ?? 'http://127.0.0.1:50021';
export const VOICEVOX_SPEAKER = Number(process.env.VOICEVOX_SPEAKER ?? 20); // もち子さん (ノーマル)

/** Where `winget install HiroshibaKazuyuki.VOICEVOX` puts the bundled engine. */
const WINGET_ENGINE_PATH = path.join(
  process.env.LOCALAPPDATA ?? '',
  'Microsoft/WinGet/Packages/HiroshibaKazuyuki.VOICEVOX_Microsoft.Winget.Source_8wekyb3d8bbwe/VOICEVOX/vv-engine/run.exe',
);
const ENGINE_PATH = process.env.VOICEVOX_ENGINE_PATH ?? WINGET_ENGINE_PATH;

async function isEngineUp(): Promise<boolean> {
  try {
    const res = await fetch(`${VOICEVOX_URL}/version`, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Starts the local VOICEVOX engine if it isn't already listening. The engine is
 * detached so it survives `tsx watch` restarts instead of being relaunched each time.
 */
export async function ensureVoicevoxEngine() {
  if (await isEngineUp()) return;
  if (!fs.existsSync(ENGINE_PATH)) {
    console.warn(`[VOICEVOX] Engine not running and not found at ${ENGINE_PATH}; TTS will fall back to OpenAI`);
    return;
  }
  const { hostname, port } = new URL(VOICEVOX_URL);
  const child = spawn(ENGINE_PATH, ['--use_gpu', '--host', hostname, '--port', port || '50021'], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.on('error', (err) => console.warn('[VOICEVOX] Failed to start engine:', err.message));
  child.unref();
  console.log('[VOICEVOX] Starting engine in the background');
}

let credit: string | undefined;

/** Credit line required by the VOICEVOX terms, e.g. "VOICEVOX:もち子さん". */
export async function getVoicevoxCredit(): Promise<string> {
  if (credit) return credit;
  const res = await fetch(`${VOICEVOX_URL}/speakers`, { signal: AbortSignal.timeout(3000) });
  if (!res.ok) throw new Error(`VOICEVOX speakers ${res.status}`);
  const speakers = (await res.json()) as { name: string; styles: { id: number }[] }[];
  const speaker = speakers.find((s) => s.styles.some((st) => st.id === VOICEVOX_SPEAKER));
  credit = `VOICEVOX:${speaker?.name ?? `speaker ${VOICEVOX_SPEAKER}`}`;
  return credit;
}
