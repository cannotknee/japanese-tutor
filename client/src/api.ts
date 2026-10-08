import type { Correction, FuriganaSegment, Turn } from './types';

const BASE = '/api';

export async function createSession(): Promise<{ id: string }> {
  const res = await fetch(`${BASE}/sessions`, { method: 'POST' });
  if (!res.ok) throw new Error('Failed to create session');
  return res.json();
}

export async function transcribeAudio(blob: Blob): Promise<string> {
  const form = new FormData();
  form.append('audio', blob, 'recording.webm');
  const res = await fetch(`${BASE}/transcribe`, { method: 'POST', body: form });
  if (!res.ok) throw new Error('Transcription failed');
  const data = await res.json() as { transcript: string };
  return data.transcript;
}

export async function submitTurn(
  sessionId: string,
  transcript: string
): Promise<{ learnerTurn: Turn; tutorTurn: Turn; correction: Correction }> {
  const res = await fetch(`${BASE}/turns`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId, transcript }),
  });
  if (!res.ok) throw new Error('Correction failed');
  return res.json();
}

export async function fetchTTS(text: string, slow = false): Promise<Blob> {
  const res = await fetch(`${BASE}/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, slow }),
  });
  if (!res.ok) throw new Error('TTS failed');
  return res.blob();
}

export interface Profile {
  currentLesson: number;
  lessonCount: number;
  ingestedLessons: number[];
}

export async function fetchProfile(): Promise<Profile> {
  const res = await fetch(`${BASE}/profile`);
  if (!res.ok) throw new Error('Failed to load profile');
  return res.json();
}

export async function updateCurrentLesson(currentLesson: number): Promise<Profile> {
  const res = await fetch(`${BASE}/profile`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentLesson }),
  });
  if (!res.ok) throw new Error('Failed to update lesson');
  return res.json();
}

export async function fetchVoiceCredit(): Promise<string | null> {
  const res = await fetch(`${BASE}/tts/credit`);
  if (!res.ok) return null;
  const data = (await res.json()) as { credit: string | null };
  return data.credit;
}

export type Grade = 1 | 2 | 3 | 4;
export type Verdict = 'correct' | 'almost' | 'incorrect';

export interface ReviewSummary {
  due: number;
  new: number;
  total: number;
  nextDue: string | null;
}

export interface ReviewCard {
  id: number;
  isNew: boolean;
  learnerText: string;
  english: string;
  errors: { span: string; category: string }[];
}

export interface ReviewAnswer {
  correctedText: string;
  correctedFurigana: FuriganaSegment[];
  explanations: { span: string; explanation: string }[];
}

export interface ReviewResult {
  verdict?: Verdict;
  feedback?: string;
  suggestedRating: Grade;
  answer: ReviewAnswer;
}

export async function fetchReviewSummary(): Promise<ReviewSummary> {
  const res = await fetch(`${BASE}/review/summary`);
  if (!res.ok) throw new Error('Failed to load review summary');
  return res.json();
}

export async function fetchNextReview(): Promise<{ card: ReviewCard | null; summary: ReviewSummary }> {
  const res = await fetch(`${BASE}/review/next`);
  if (!res.ok) throw new Error('Failed to load review card');
  return res.json();
}

export async function checkReviewAnswer(cardId: number, transcript: string): Promise<ReviewResult> {
  const res = await fetch(`${BASE}/review/${cardId}/check`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transcript }),
  });
  if (!res.ok) throw new Error('Checking your answer failed');
  return res.json();
}

export async function revealReviewAnswer(cardId: number): Promise<ReviewResult> {
  const res = await fetch(`${BASE}/review/${cardId}/answer`);
  if (!res.ok) throw new Error('Failed to load the answer');
  return res.json();
}

export async function rateReview(
  cardId: number,
  rating: Grade,
  details: { transcript?: string; verdict?: Verdict },
): Promise<{ nextDue: string; summary: ReviewSummary }> {
  const res = await fetch(`${BASE}/review/${cardId}/rate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rating, ...details }),
  });
  if (!res.ok) throw new Error('Saving the review failed');
  return res.json();
}
