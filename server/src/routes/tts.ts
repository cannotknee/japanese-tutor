import { Router } from 'express';
import { synthesizeSpeech } from '../services/tts';
import { getVoicevoxCredit } from '../services/voicevoxEngine';

const router = Router();

router.get('/credit', async (_req, res) => {
  try {
    res.json({ credit: await getVoicevoxCredit() });
  } catch {
    res.json({ credit: null });
  }
});

router.post('/', async (req, res) => {
  const { text, slow } = req.body as { text: string; slow?: boolean };

  if (!text?.trim()) {
    res.status(400).json({ error: 'text is required' });
    return;
  }

  try {
    const { audio, cached } = await synthesizeSpeech(text.trim(), { slow: slow === true });
    res.set('Content-Type', 'audio/wav');
    res.set('Content-Length', String(audio.length));
    res.set('X-TTS-Cache', cached ? 'hit' : 'miss');
    res.send(audio);
  } catch (err) {
    // The client falls back to browser speech synthesis.
    console.warn('[TTS] VOICEVOX unavailable:', err instanceof Error ? err.message : err);
    res.status(503).json({ error: 'TTS unavailable' });
  }
});

export default router;
