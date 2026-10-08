import { fetchTTS } from './api';

function playAudio(blob: Blob): Promise<void> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const audio = new Audio(url);
    const finish = (err?: unknown) => {
      URL.revokeObjectURL(url);
      if (err) reject(err);
      else resolve();
    };
    audio.onended = () => finish();
    audio.onerror = () => finish(new Error('Audio playback failed'));
    audio.play().catch(finish);
  });
}

function speakWithBrowser(text: string, slow: boolean): Promise<void> {
  return new Promise((resolve) => {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'ja-JP';
    utterance.rate = slow ? 0.7 : 0.88;
    utterance.onend = () => resolve();
    utterance.onerror = () => resolve(); // non-fatal
    window.speechSynthesis.speak(utterance);
  });
}

/** Plays Yoshimi's VOICEVOX voice, falling back to the browser's voice if the engine is down. */
export async function speakJapanese(text: string, { slow = false } = {}): Promise<void> {
  try {
    await playAudio(await fetchTTS(text, slow));
  } catch {
    await speakWithBrowser(text, slow);
  }
}
