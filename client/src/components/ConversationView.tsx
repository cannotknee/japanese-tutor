import { useEffect, useRef } from 'react';
import { CorrectionCard } from './CorrectionCard';
import { FuriganaText } from './FuriganaText';
import type { Turn } from '../types';

interface Props {
  turns: Turn[];
}

export function ConversationView({ turns }: Props) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns]);

  if (turns.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-500 gap-3">
        <div className="text-5xl">🎙️</div>
        <p className="text-lg">Press and hold to speak in Japanese.</p>
        <p className="text-sm text-slate-600">よしみ先生 will chat with you in Japanese and gently correct along the way.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4 py-4">
      {turns.map((turn) => {
        const furigana = turn.role === 'tutor' && turn.furigana;

        return (
          <div key={turn.id}>
            {turn.role === 'learner' ? (
              <div className="flex justify-end">
                <div className="max-w-[80%] space-y-1">
                  <p className="text-xs text-slate-500 text-right mb-1">あなた / You</p>
                  <div className="rounded-2xl rounded-tr-sm bg-indigo-600/80 px-4 py-3">
                    <p className="text-base leading-relaxed">{turn.transcript}</p>
                  </div>
                  {turn.correction && <CorrectionCard correction={turn.correction} />}
                </div>
              </div>
            ) : (
              <div className="flex justify-start">
                <div className="max-w-[80%] space-y-1">
                  <p className="text-xs text-slate-500 mb-1">よしみ先生 / Yoshimi</p>
                  <div className="rounded-2xl rounded-tl-sm bg-slate-700/80 px-4 py-3 leading-loose">
                    {furigana && furigana.length > 0 ? (
                      <FuriganaText segments={furigana} className="text-base" />
                    ) : (
                      <span className="text-base">{turn.transcript}</span>
                    )}
                    {turn.english && (
                      <p className="mt-1.5 text-xs text-slate-400 leading-normal">{turn.english}</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
