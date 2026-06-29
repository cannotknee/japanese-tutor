import { Router } from 'express';
import { createSession, getSession } from '../sessionStore';

const router = Router();

router.post('/', (_req, res) => {
  const session = createSession();
  res.json(session);
});

router.get('/:id', (req, res) => {
  const session = getSession(req.params.id);
  if (!session) {
    res.status(404).json({ error: 'Session not found' });
    return;
  }
  res.json(session);
});

export default router;
