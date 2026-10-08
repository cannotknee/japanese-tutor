import { useCallback, useEffect } from 'react';
import { useVoice } from '../hooks/useVoice';
import type { AppStatus } from '../types';

interface Props {
  status: AppStatus;
  onAudioReady: (blob: Blob) => void;
}

const PROCESSING_CONFIG: Record<Exclude<AppStatus, 'idle' | 'recording' | 'error'>, { label: string; sublabel: string }> = {
  transcribing: { label: '文字起こし中…', sublabel: 'Transcribing…' },
  correcting:   { label: '添削中…',       sublabel: 'Evaluating…' },
  playing:      { label: '再生中…',        sublabel: 'Yoshimi is speaking' },
};

export function VoiceButton({ status, onAudioReady }: Props) {
  const { isRecording, startRecording, stopRecording, error } = useVoice();
  const busy = status === 'transcribing' || status === 'correcting' || status === 'playing';

  const handlePointerDown = useCallback(async () => {
    if (busy) return;
    await startRecording();
  }, [busy, startRecording]);

  const handlePointerUp = useCallback(async () => {
    if (!isRecording) return;
    const blob = await stopRecording();
    onAudioReady(blob);
  }, [isRecording, stopRecording, onAudioReady]);

  useEffect(() => {
    const down = async (e: KeyboardEvent) => {
      if (e.code === 'Space' && !e.repeat && !busy && !isRecording) {
        e.preventDefault();
        await startRecording();
      }
    };
    const up = async (e: KeyboardEvent) => {
      if (e.code === 'Space' && isRecording) {
        e.preventDefault();
        const blob = await stopRecording();
        onAudioReady(blob);
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [busy, isRecording, startRecording, stopRecording, onAudioReady]);

  const processingEntry = !isRecording && busy
    ? PROCESSING_CONFIG[status as keyof typeof PROCESSING_CONFIG]
    : null;

  return (
    <div className="flex flex-col items-center gap-3">
      {/* Button with ping ring when recording */}
      <div className="relative flex items-center justify-center">
        {/* Expanding ring — only shown while recording */}
        {isRecording && (
          <span className="absolute inline-flex h-full w-full rounded-full bg-red-500 opacity-40 animate-ping" />
        )}

        <button
          onPointerDown={handlePointerDown}
          onPointerUp={handlePointerUp}
          onPointerLeave={isRecording ? handlePointerUp : undefined}
          disabled={busy}
          className={`
            relative w-28 h-28 rounded-full font-medium shadow-xl
            transition-colors duration-150 select-none touch-none
            disabled:opacity-60 disabled:cursor-not-allowed
            ${isRecording
              ? 'bg-red-600 text-white shadow-red-900'
              : busy
                ? 'bg-slate-600 text-slate-300 shadow-slate-900 cursor-wait'
                : 'bg-indigo-600 hover:bg-indigo-500 active:bg-indigo-700 text-white shadow-indigo-900'
            }
          `}
        >
          <span className="block text-sm font-semibold leading-tight px-2">
            {isRecording
              ? '録音中…'
              : processingEntry
                ? processingEntry.label
                : '押して話す'}
          </span>
        </button>
      </div>

      <p className="text-xs text-slate-500">
        {error ?? (
          isRecording
            ? 'Release when done'
            : processingEntry
              ? processingEntry.sublabel
              : 'Hold to speak'
        )}
      </p>
      <p className={`text-xs text-slate-600 ${isRecording || busy ? 'invisible' : ''}`}>
        or hold <kbd className="px-1.5 py-0.5 rounded bg-slate-700 text-slate-300">Space</kbd>
      </p>
    </div>
  );
}
