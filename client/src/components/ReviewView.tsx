import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  checkReviewAnswer,
  fetchNextReview,
  rateReview,
  revealReviewAnswer,
  transcribeAudio,
  type Grade,
  type ReviewCard,
  type ReviewResult,
  type ReviewSummary,
} from '../api';
import { speakJapanese } from '../speech';
import type { AppStatus } from '../types';
import { FuriganaText } from './FuriganaText';
import { VoiceButton } from './VoiceButton';

const RATINGS: { grade: Grade; label: string; key: string; color: string }[] = [
  { grade: 1, label: 'Again', key: '1', color: 'bg-red-900/60 border-red-600 text-red-200' },
  { grade: 2, label: 'Hard', key: '2', color: 'bg-orange-900/60 border-orange-600 text-orange-200' },
  { grade: 3, label: 'Good', key: '3', color: 'bg-emerald-900/60 border-emerald-600 text-emerald-200' },
  { grade: 4, label: 'Easy', key: '4', color: 'bg-sky-900/60 border-sky-600 text-sky-200' },
];

const VERDICT_STYLES = {
  correct: { label: '✓ Correct', className: 'text-emerald-400' },
  almost: { label: '△ Almost', className: 'text-yellow-400' },
  incorrect: { label: '✗ Not yet', className: 'text-red-400' },
};

/** Wraps each error span in the sentence with a highlight. */
function highlightSpans(text: string, spans: string[]): ReactNode[] {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const hits = spans
      .map((span) => ({ span, at: span ? text.indexOf(span, cursor) : -1 }))
      .filter((h) => h.at !== -1)
      .sort((a, b) => a.at - b.at);
    if (hits.length === 0) break;
    const { span, at } = hits[0];
    if (at > cursor) nodes.push(text.slice(cursor, at));
    nodes.push(
      <mark key={at} className="rounded bg-orange-500/30 px-0.5 text-orange-200 underline decoration-wavy decoration-orange-400">
        {span}
      </mark>,
    );
    cursor = at + span.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function formatUntil(iso: string): string {
  const minutes = Math.round((new Date(iso).getTime() - Date.now()) / 60_000);
  if (minutes < 60) return `in ${Math.max(minutes, 1)} min`;
  if (minutes < 60 * 24) return `in ${Math.round(minutes / 60)} h`;
  return `in ${Math.round(minutes / (60 * 24))} days`;
}

interface Props {
  onSummaryChange: (summary: ReviewSummary) => void;
}

export function ReviewView({ onSummaryChange }: Props) {
  const [card, setCard] = useState<ReviewCard | null>(null);
  const [summary, setSummary] = useState<ReviewSummary | null>(null);
  const [status, setStatus] = useState<AppStatus>('idle');
  const [transcript, setTranscript] = useState<string | null>(null);
  const [result, setResult] = useState<ReviewResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadNext = useCallback(async () => {
    setResult(null);
    setTranscript(null);
    setError(null);
    try {
      const next = await fetchNextReview();
      setCard(next.card);
      setSummary(next.summary);
      onSummaryChange(next.summary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load review');
    }
  }, [onSummaryChange]);

  useEffect(() => {
    loadNext();
  }, [loadNext]);

  // Learning steps come back within minutes; show the card when it's due.
  useEffect(() => {
    if (card || !summary?.nextDue) return;
    const wait = new Date(summary.nextDue).getTime() - Date.now();
    if (wait > 30 * 60_000) return;
    const timer = setTimeout(loadNext, Math.max(wait, 0) + 1000);
    return () => clearTimeout(timer);
  }, [card, summary, loadNext]);

  const showResult = useCallback((r: ReviewResult) => {
    setResult(r);
    setStatus('playing');
    speakJapanese(r.answer.correctedText).finally(() => setStatus('idle'));
  }, []);

  const handleAudio = useCallback(
    async (blob: Blob) => {
      if (!card) return;
      setError(null);
      try {
        setStatus('transcribing');
        const text = (await transcribeAudio(blob)).trim();
        if (!text) {
          setError('No speech detected. Please try again.');
          setStatus('idle');
          return;
        }
        setTranscript(text);
        setStatus('correcting');
        showResult(await checkReviewAnswer(card.id, text));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Something went wrong');
        setStatus('idle');
      }
    },
    [card, showResult],
  );

  const handleReveal = useCallback(async () => {
    if (!card) return;
    try {
      showResult(await revealReviewAnswer(card.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load the answer');
    }
  }, [card, showResult]);

  const handleRate = useCallback(
    async (grade: Grade) => {
      if (!card || !result) return;
      try {
        await rateReview(card.id, grade, { transcript: transcript ?? undefined, verdict: result.verdict });
        await loadNext();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Saving the review failed');
      }
    },
    [card, result, transcript, loadNext],
  );

  useEffect(() => {
    if (!result) return;
    const onKey = (e: KeyboardEvent) => {
      const rating = RATINGS.find((r) => r.key === e.key);
      if (rating) handleRate(rating.grade);
      else if (e.key === 'Enter') handleRate(result.suggestedRating);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [result, handleRate]);

  if (!summary) {
    return <div className="flex flex-1 items-center justify-center text-sm text-slate-500">Loading…</div>;
  }

  if (!card) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
        <p className="text-lg text-slate-200">おつかれさま！ 🎉</p>
        <p className="text-sm text-slate-400">
          {summary.total === 0
            ? 'No review cards yet. Grammar mistakes from your conversations will show up here.'
            : `Nothing due right now. Next review ${summary.nextDue ? formatUntil(summary.nextDue) : 'soon'}.`}
        </p>
        {error && <p className="text-sm text-red-400">{error}</p>}
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <main className="flex-1 overflow-y-auto px-6 py-6 space-y-5">
        <div className="flex items-center justify-between text-xs text-slate-500">
          <span>{card.isNew ? 'New card' : 'Review'}</span>
          <span>{summary.due} due</span>
        </div>

        <section className="rounded-xl border border-slate-700 bg-slate-800/80 p-5 space-y-3">
          <div className="text-xs uppercase tracking-wide text-slate-400">Fix this sentence</div>
          <p className="text-2xl leading-relaxed text-slate-100">
            {highlightSpans(card.learnerText, card.errors.map((e) => e.span))}
          </p>
          <p className="text-sm text-slate-400">Meaning: {card.english}</p>
          <div className="flex flex-wrap gap-2">
            {card.errors.map((e, i) => (
              <span key={i} className="rounded-full bg-slate-700 px-2 py-0.5 text-xs text-slate-300">
                {e.category.replace('_', ' ')}
              </span>
            ))}
          </div>
        </section>

        {error && (
          <div className="rounded-lg border border-red-700 bg-red-900/40 px-4 py-2 text-sm text-red-300">{error}</div>
        )}

        {result && (
          <section className="rounded-xl border border-slate-700 bg-slate-800/80 p-5 space-y-3 text-sm">
            {transcript && (
              <p className="text-slate-400">
                You said: <span className="text-slate-200">{transcript}</span>
              </p>
            )}
            {result.verdict && (
              <p className={`font-medium ${VERDICT_STYLES[result.verdict].className}`}>
                {VERDICT_STYLES[result.verdict].label}
                {result.feedback && <span className="ml-2 font-normal text-slate-300">{result.feedback}</span>}
              </p>
            )}
            <div className="rounded-lg bg-slate-900/60 p-3">
              <div className="mb-1 text-xs uppercase tracking-wide text-slate-400">Answer</div>
              <FuriganaText segments={result.answer.correctedFurigana} className="text-lg leading-loose text-green-300" />
            </div>
            {result.answer.explanations.map((e, i) => (
              <p key={i} className="text-xs text-slate-300">
                <span className="font-mono text-orange-300">「{e.span}」</span> {e.explanation}
              </p>
            ))}
          </section>
        )}
      </main>

      <footer className="border-t border-slate-700/50 px-6 pt-6 pb-4">
        {result ? (
          <div className="grid grid-cols-4 gap-2">
            {RATINGS.map((r) => (
              <button
                key={r.grade}
                onClick={() => handleRate(r.grade)}
                className={`rounded-lg border px-3 py-2 text-sm font-medium transition-opacity hover:opacity-100 ${r.color} ${
                  r.grade === result.suggestedRating ? 'ring-2 ring-white/70 opacity-100' : 'opacity-60'
                }`}
              >
                {r.label}
                <span className="ml-1 text-xs opacity-60">{r.key}</span>
              </button>
            ))}
            <p className="col-span-4 mt-1 text-center text-xs text-slate-500">
              Enter accepts the highlighted rating
            </p>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <VoiceButton status={status} onAudioReady={handleAudio} />
            <button
              onClick={handleReveal}
              disabled={status !== 'idle'}
              className="text-xs text-slate-500 underline-offset-2 hover:text-slate-300 hover:underline disabled:opacity-40"
            >
              I don't know, show me
            </button>
          </div>
        )}
      </footer>
    </div>
  );
}
