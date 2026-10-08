export interface FuriganaSegment {
  text: string;
  reading: string;
}

export interface ErrorItem {
  span: string;
  category: 'particle' | 'conjugation' | 'word_choice' | 'word_order' | 'register' | 'transitivity' | 'counter' | 'other';
  gravity: 'breaking' | 'systematic' | 'naturalness' | 'minor';
  explanation_short: string;
  srs_worthy: boolean;
}

export interface Correction {
  learner_text: string;
  is_correct: boolean;
  corrected_text: string;
  corrected_text_furigana: FuriganaSegment[];
  naturalness: 'native' | 'natural' | 'understandable' | 'awkward' | 'incorrect';
  errors: ErrorItem[];
  tutor_reply: string;
  tutor_reply_english: string;
  tutor_reply_furigana: FuriganaSegment[];
  corrected_text_english: string;
  input_language: 'japanese' | 'english' | 'mixed';
  /** Plain-English answer when the learner asked about Japanese; "" otherwise. Shown, not spoken. */
  explanation_english: string;
  speak_slowly: boolean;
}

export interface Turn {
  id: string;
  role: 'learner' | 'tutor';
  transcript: string;
  furigana?: FuriganaSegment[];
  english?: string;
  correction?: Correction;
  createdAt: string;
}

export interface Session {
  id: string;
  /** Profile's current lesson when the session started */
  lesson: number;
  turns: Turn[];
  startedAt: string;
}
