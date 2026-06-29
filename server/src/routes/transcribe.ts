import { Router } from 'express';
import multer from 'multer';
import { transcribeAudio } from '../services/stt';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

router.post('/', upload.single('audio'), async (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No audio file provided' });
    return;
  }

  console.log(`[/transcribe] Received file: ${req.file.originalname}, mimetype: ${req.file.mimetype}, size: ${req.file.size} bytes`);

  try {
    const transcript = await transcribeAudio(req.file.buffer, req.file.mimetype);
    res.json({ transcript });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[/transcribe] Error:', msg);
    if (err instanceof Error && err.stack) console.error(err.stack);
    res.status(500).json({ error: `Transcription failed: ${msg}` });
  }
});

export default router;
