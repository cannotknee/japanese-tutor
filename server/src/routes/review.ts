import { Router } from 'express';
import { Rating } from 'ts-fsrs';
import { checkReviewAnswer, SUGGESTED_RATING } from '../services/reviewCheck';
import { getCardAnswer, getNextDueCard, getReviewSummary, isGrade, recordReview } from '../srsStore';

const router = Router();

router.get('/summary', (_req, res) => {
  res.json(getReviewSummary());
});

router.get('/next', (_req, res) => {
  res.json({ card: getNextDueCard(), summary: getReviewSummary() });
});

/** Grades a spoken answer; the client then confirms or overrides the suggested rating. */
router.post('/:id/check', async (req, res) => {
  const { transcript } = req.body as { transcript?: string };
  const card = getCardAnswer(Number(req.params.id));
  if (!card) {
    res.status(404).json({ error: 'Card not found' });
    return;
  }
  if (!transcript?.trim()) {
    res.status(400).json({ error: 'transcript is required' });
    return;
  }

  try {
    const { verdict, feedback } = await checkReviewAnswer({ ...card, answer: transcript.trim() });
    res.json({ verdict, feedback, suggestedRating: SUGGESTED_RATING[verdict], answer: card });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[/review/check] Error:', msg);
    res.status(500).json({ error: `Check failed: ${msg}` });
  }
});

/** "I don't know": show the answer without grading. */
router.get('/:id/answer', (req, res) => {
  const card = getCardAnswer(Number(req.params.id));
  if (!card) {
    res.status(404).json({ error: 'Card not found' });
    return;
  }
  res.json({ suggestedRating: Rating.Again, answer: card });
});

router.post('/:id/rate', (req, res) => {
  const { rating, transcript, verdict } = req.body as { rating: unknown; transcript?: string; verdict?: string };
  if (!isGrade(rating)) {
    res.status(400).json({ error: 'rating must be 1 (Again), 2 (Hard), 3 (Good) or 4 (Easy)' });
    return;
  }
  const result = recordReview(Number(req.params.id), rating, { transcript, verdict });
  if (!result) {
    res.status(404).json({ error: 'Card not found' });
    return;
  }
  res.json({ ...result, summary: getReviewSummary() });
});

export default router;
