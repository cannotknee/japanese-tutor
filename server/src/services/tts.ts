import { openai } from './openaiClient';

export async function synthesizeSpeech(text: string): Promise<Buffer> {
  const response = await openai.audio.speech.create({
    model: 'tts-1',
    voice: 'shimmer',
    input: text,
    response_format: 'mp3',
    speed: 0.9,
  });

  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
