import { FuriganaText } from './FuriganaText';
import type { Correction, ErrorItem } from '../types';

const GRAVITY_COLORS: Record<ErrorItem['gravity'], string> = {
  breaking: 'bg-red-900/60 border-red-500 text-red-200',
  systematic: 'bg-orange-900/60 border-orange-500 text-orange-200',
  naturalness: 'bg-yellow-900/60 border-yellow-500 text-yellow-200',
  minor: 'bg-slate-700/60 border-slate-500 text-slate-300',
};

const GRAVITY_LABELS: Record<ErrorItem['gravity'], string> = {
  breaking: 'Communication error',
  systematic: 'Grammar',
  naturalness: 'Naturalness',
  minor: 'Minor',
};

const NATURALNESS_COLORS: Record<Correction['naturalness'], string> = {
  native: 'text-emerald-400',
  natural: 'text-green-400',
  understandable: 'text-yellow-400',
  awkward: 'text-orange-400',
  incorrect: 'text-red-400',
};

const NATURALNESS_LABELS: Record<Correction['naturalness'], string> = {
  native: 'ネイティブ / Native',
  natural: '自然 / Natural',
  understandable: '通じる / Understandable',
  awkward: '不自然 / Awkward',
  incorrect: '不正確 / Incorrect',
};

interface Props {
  correction: Correction;
}

export function CorrectionCard({ correction }: Props) {
  return (
    <div className="mt-2 rounded-xl border border-slate-700 bg-slate-800/80 p-4 space-y-3 text-sm">
      <div className="flex items-center gap-2">
        <span className="text-xs text-slate-400 uppercase tracking-wide">Naturalness</span>
        <span className={`font-medium ${NATURALNESS_COLORS[correction.naturalness]}`}>
          {NATURALNESS_LABELS[correction.naturalness]}
        </span>
      </div>

      {!correction.is_correct && (
        <div className="rounded-lg bg-slate-900/60 p-3 space-y-1">
          <div className="text-xs text-slate-400 uppercase tracking-wide mb-2">
            {correction.naturalness === 'incorrect' && correction.errors.length === 0
              ? 'In Japanese'
              : 'Corrected'}
          </div>
          {correction.corrected_text_furigana.length > 0 ? (
            <FuriganaText
              segments={correction.corrected_text_furigana}
              className="text-lg text-green-300 leading-loose"
            />
          ) : (
            <span className="text-lg text-green-300">{correction.corrected_text}</span>
          )}
          {correction.corrected_text_english && (
            <p className="text-xs text-slate-400 mt-1">{correction.corrected_text_english}</p>
          )}
        </div>
      )}

      {correction.errors.length > 0 && (
        <div className="space-y-2">
          <div className="text-xs text-slate-400 uppercase tracking-wide">Feedback</div>
          {correction.errors.map((err, i) => (
            <div key={i} className={`rounded-lg border p-2.5 space-y-1 ${GRAVITY_COLORS[err.gravity]}`}>
              <div className="flex items-center gap-2">
                <span className="font-mono text-base font-semibold">「{err.span}」</span>
                <span className="text-xs opacity-70">
                  {GRAVITY_LABELS[err.gravity]} · {err.category.replace('_', ' ')}
                </span>
              </div>
              <p className="text-xs opacity-90">{err.explanation_short}</p>
            </div>
          ))}
        </div>
      )}

      {correction.is_correct && (
        <p className="text-emerald-400 text-sm">✓ Perfect sentence!</p>
      )}
    </div>
  );
}
