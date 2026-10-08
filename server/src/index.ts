import path from 'path';
import { config } from 'dotenv';
config({ path: path.resolve(__dirname, '../../.env') });

import express from 'express';
import cors from 'cors';
import sessionsRouter from './routes/sessions';
import transcribeRouter from './routes/transcribe';
import turnsRouter from './routes/turns';
import ttsRouter from './routes/tts';
import profileRouter from './routes/profile';
import reviewRouter from './routes/review';
import { warmUpEmbeddings } from './services/embeddings';
import { ensureVoicevoxEngine } from './services/voicevoxEngine';

const app = express();
const PORT = Number(process.env.PORT ?? 3001);

app.use(cors());
app.use(express.json());

app.use('/api/sessions', sessionsRouter);
app.use('/api/transcribe', transcribeRouter);
app.use('/api/turns', turnsRouter);
app.use('/api/tts', ttsRouter);
app.use('/api/profile', profileRouter);
app.use('/api/review', reviewRouter);

if (process.env.NODE_ENV === 'production') {
  const clientDist = path.join(__dirname, '../../client/dist');
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => res.sendFile(path.join(clientDist, 'index.html')));
}

app.listen(PORT, () => {
  console.log(`Japanese Tutor server running on http://localhost:${PORT}`);
  warmUpEmbeddings();
  ensureVoicevoxEngine();
});
