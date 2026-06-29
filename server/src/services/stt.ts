import 'dotenv/config';

export async function transcribeAudio(audioBuffer: Buffer, mimeType: string): Promise<string> {
  const baseMime = mimeType.split(';')[0].trim();
  const ext = baseMime.includes('webm') ? 'webm'
    : baseMime.includes('mp4') ? 'mp4'
    : baseMime.includes('ogg') ? 'ogg'
    : 'webm';

  console.log(`[STT] Transcribing ${audioBuffer.length} bytes as ${ext}`);

  const form = new FormData();
  form.append('file', new Blob([audioBuffer], { type: baseMime }), `audio.${ext}`);
  form.append('model', 'whisper-1');
  form.append('response_format', 'text');

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}` },
    body: form,
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Whisper ${res.status}: ${detail}`);
  }

  const text = (await res.text()).trim();
  console.log(`[STT] Result: "${text}"`);
  return text;
}
