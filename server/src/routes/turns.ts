import { Router } from 'express';
import { correctSentence } from '../services/correction';
import { getSession, addTurn } from '../sessionStore';
import { getProfile } from '../profileStore';

const router = Router();

router.post('/', async (req, res) => {
  const { sessionId, transcript } = req.body as { sessionId: string; transcript: string };

  if (!sessionId || !transcript?.trim()) {
    res.status(400).json({ error: 'sessionId and transcript are required' });
    return;
  }

  const session = getSession(sessionId);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }

  console.log(`[/turns] Correcting: "${transcript.trim()}"`);

  try {
    const correction = await correctSentence(transcript.trim(), session.turns, getProfile().currentLesson);

    const learnerTurn = addTurn(sessionId, {
      role: 'learner',
      transcript: transcript.trim(),
      correction,
    });

    const tutorTurn = addTurn(sessionId, {
      role: 'tutor',
      transcript: correction.tutor_reply,
      furigana: correction.tutor_reply_furigana,
      english: correction.tutor_reply_english,
    });

    console.log(`[/turns] Tutor reply: "${correction.tutor_reply}"`);
    res.json({ learnerTurn, tutorTurn, correction });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[/turns] Error:', msg);
    if (err instanceof Error && err.stack) console.error(err.stack);
    res.status(500).json({ error: `Correction failed: ${msg}` });
  }
});

export default router;
