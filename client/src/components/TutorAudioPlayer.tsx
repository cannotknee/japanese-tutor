import { useEffect, useRef, useState } from 'react';
import { fetchTTS } from '../api';

interface Props {
  text: string;
}

export function TutorAudioPlayer({ text }: Props) {
  const [src, setSrc] = useState<string | null>(null);
  const srcRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchTTS(text)
      .then((blob) => {
        if (cancelled) return;
        const url = URL.createObjectURL(blob);
        srcRef.current = url;
        setSrc(url);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
      if (srcRef.current) {
        URL.revokeObjectURL(srcRef.current);
        srcRef.current = null;
      }
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (!src) {
    return <div className="mt-2 h-9 w-full rounded-lg bg-slate-600/30 animate-pulse" />;
  }

  return (
    <audio
      src={src}
      controls
      className="mt-2 w-full [color-scheme:dark]"
    />
  );
}
