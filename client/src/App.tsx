import { useCallback, useEffect, useState } from 'react';
import { fetchReviewSummary, fetchVoiceCredit, type ReviewSummary } from './api';
import { ConversationView } from './components/ConversationView';
import { VoiceButton } from './components/VoiceButton';
import { LessonPicker } from './components/LessonPicker';
import { ReviewView } from './components/ReviewView';
import { useSession } from './hooks/useSession';

type Tab = 'talk' | 'review';

export default function App() {
  const { turns, status, error, sessionId, processAudio } = useSession();
  const [voiceCredit, setVoiceCredit] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('talk');
  const [reviewSummary, setReviewSummary] = useState<ReviewSummary | null>(null);

  useEffect(() => {
    fetchVoiceCredit().then(setVoiceCredit).catch(() => {});
  }, []);

  // New mistakes from the conversation can create review cards.
  useEffect(() => {
    fetchReviewSummary().then(setReviewSummary).catch(() => {});
  }, [turns.length]);

  const handleAudioReady = useCallback(
    (blob: Blob) => processAudio(blob),
    [processAudio]
  );

  const tabClass = (t: Tab) =>
    `rounded-md px-3 py-1 text-sm transition-colors ${
      tab === t ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-slate-200'
    }`;

  return (
    <div className="flex flex-col h-screen max-w-2xl mx-auto">
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-700/50">
        <div>
          <h1 className="text-xl font-semibold text-white">よしみ先生</h1>
          <p className="text-xs text-slate-400">Japanese Conversation Tutor</p>
        </div>
        <div className="flex items-center gap-4">
          <LessonPicker />
          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${sessionId ? 'bg-emerald-400' : 'bg-slate-500'}`} />
            <span className="text-xs text-slate-500">{sessionId ? 'Connected' : 'Connecting…'}</span>
          </div>
        </div>
      </header>

      <nav className="flex gap-1 px-6 pt-3">
        <button className={tabClass('talk')} onClick={() => setTab('talk')}>
          会話 Talk
        </button>
        <button className={tabClass('review')} onClick={() => setTab('review')}>
          復習 Review
          {!!reviewSummary?.due && (
            <span className="ml-1.5 rounded-full bg-orange-600 px-1.5 text-xs text-white">{reviewSummary.due}</span>
          )}
        </button>
      </nav>

      {tab === 'review' ? (
        <ReviewView onSummaryChange={setReviewSummary} />
      ) : (
        <>
          {error && (
            <div className="mx-4 mt-3 rounded-lg bg-red-900/40 border border-red-700 px-4 py-2 text-sm text-red-300">
              {error}
            </div>
          )}

          <main className="flex-1 overflow-y-auto px-4 [scrollbar-gutter:stable]">
            <ConversationView turns={turns} />
          </main>

          <footer className="px-6 pt-6 pb-2 border-t border-slate-700/50 flex flex-col items-center gap-3">
            <VoiceButton status={status} onAudioReady={handleAudioReady} />
            {voiceCredit && <p className="text-[10px] text-slate-600">Voice: {voiceCredit}</p>}
          </footer>
        </>
      )}
    </div>
  );
}
