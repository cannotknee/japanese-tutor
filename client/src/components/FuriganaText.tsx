import type { FuriganaSegment } from '../types';

interface Props {
  segments: FuriganaSegment[];
  className?: string;
}

export function FuriganaText({ segments, className }: Props) {
  return (
    <span className={className}>
      {segments.map((seg, i) =>
        seg.reading ? (
          <ruby key={i} className="ruby-text">
            {seg.text}
            <rt>{seg.reading}</rt>
          </ruby>
        ) : (
          <span key={i}>{seg.text}</span>
        )
      )}
    </span>
  );
}
