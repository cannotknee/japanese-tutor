import { useState, useEffect, useCallback } from 'react';
import { createSession, transcribeAudio, submitTurn } from '../api';
import { speakJapanese } from '../speech';
import type { Turn, AppStatus } from '../types';

export function useSession() {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [status, setStatus] = useState<AppStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    createSession()
      .then((s) => setSessionId(s.id))
      .catch(() => setError('Failed to start session. Is the server running?'));
  }, []);

  const processAudio = useCallback(
    async (blob: Blob) => {
      if (!sessionId) return;
      setError(null);

      try {
        setStatus('transcribing');
        const transcript = await transcribeAudio(blob);

        if (!transcript.trim()) {
          setError('No speech detected. Please try again.');
          setStatus('idle');
          return;
        }

        setStatus('correcting');
        const { learnerTurn, tutorTurn, correction } = await submitTurn(sessionId, transcript);

        const tutorTurnWithFurigana: Turn = {
          ...tutorTurn,
          furigana: correction.tutor_reply_furigana,
          english: correction.tutor_reply_english,
        };

        setTurns((prev) => [...prev, learnerTurn, tutorTurnWithFurigana]);

        setStatus('playing');
        await speakJapanese(tutorTurn.transcript, { slow: correction.speak_slowly });
        setStatus('idle');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong');
        setStatus('idle');
      }
    },
    [sessionId]
  );

  return { turns, status, error, sessionId, processAudio };
}
