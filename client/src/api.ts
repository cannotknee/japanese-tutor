import type { Correction, Turn } from './types';

const BASE = '/api';

export async function createSession(): Promise<{ id: string }> {
  const res = await fetch(`${BASE}/sessions`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to create session');
  return res.json();
}

export async function transcribeAudio(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append('audio', blob, 'recording.webm');
  const res = await fetch(`${BASE}/transcribe`, { method: 'POST', body: form });
  if (!res.ok) throw new Error('Transcription failed');
  const data = await res.json() as { transcript: string };
  return data.transcript;
}

export async function submitTurn(
  sessionId: string,
  transcript: string
): Promise<{ learnerTurn: Turn; tutorTurn: Turn; correction: Correction }> {
  const res = await fetch(`${BASE}/turns`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, transcript }),
  });
  if (!res.ok) throw new Error('Correction failed');
  return res.json();
}

export async function fetchTTS(text: string): Promise<Blob> {
  const res = await fetch(`${BASE}/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error('TTS failed');
  return res.blob();
}
