import { useCallback } from 'react';
import { ConversationView } from './components/ConversationView';
import { VoiceButton } from './components/VoiceButton';
import { useSession } from './hooks/useSession';

export default function App() {
  const { turns, status, error, sessionId, processAudio } = useSession();

  const handleAudioReady = useCallback(
    (blob: Blob) => processAudio(blob),
    [processAudio]
  );

  return (
    <div className="flex flex-col h-screen max-w-2xl mx-auto">
      <header className="flex items-center justify-between px-6 py-4 border-b border-slate-700/50">
        <div>
          <h1 className="text-xl font-semibold text-white">よしみ先生</h1>
          <p className="text-xs text-slate-400">Japanese Conversation Tutor</p>
        </div>
        <div className="flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${sessionId ? 'bg-emerald-400' : 'bg-slate-500'}`} />
          <span className="text-xs text-slate-500">{sessionId ? 'Connected' : 'Connecting…'}</span>
        </div>
      </header>

      {error && (
        <div className="mx-4 mt-3 rounded-lg bg-red-900/40 border border-red-700 px-4 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      <main className="flex-1 overflow-y-auto px-4 [scrollbar-gutter:stable]">
        <ConversationView turns={turns} />
      </main>

      <footer className="px-6 py-6 border-t border-slate-700/50 flex justify-center">
        <VoiceButton status={status} onAudioReady={handleAudioReady} />
      </footer>
    </div>
  );
}
