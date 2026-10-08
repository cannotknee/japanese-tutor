import { Router } from 'express';
import { getIngestedLessons, getProfile, LESSON_COUNT, setCurrentLesson } from '../profileStore';

const router = Router();

router.get('/', (_req, res) => {
  res.json({ ...getProfile(), lessonCount: LESSON_COUNT, ingestedLessons: getIngestedLessons() });
});

router.put('/', (req, res) => {
  const { currentLesson } = req.body as { currentLesson: unknown };
  try {
    const profile = setCurrentLesson(Number(currentLesson));
    res.json({ ...profile, lessonCount: LESSON_COUNT, ingestedLessons: getIngestedLessons() });
  } catch (err) {
    if (err instanceof RangeError) {
      res.status(400).json({ error: err.message });
      return;
    }
    throw err;
  }
});

export default router;
