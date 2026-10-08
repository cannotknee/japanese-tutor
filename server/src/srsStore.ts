import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from 'ts-fsrs';
import { db, transaction } from './db/db';
import type { Correction } from './types';

const scheduler = fsrs(generatorParameters({ enable_fuzz: true }));

export interface ReviewCard {
  id: number;
  isNew: boolean;
  /** The learner's original sentence, containing the errors to fix. */
  learnerText: string;
  /** English meaning of the intended (corrected) sentence. */
  english: string;
  /** srs_worthy error spans and their categories, for highlighting and hints. */
  errors: { span: string; category: string }[];
}

export interface ReviewAnswer {
  correctedText: string;
  correctedFurigana: Correction['corrected_text_furigana'];
  explanations: { span: string; explanation: string }[];
}

interface CardRow {
  id: number;
  due: string;
  fsrs: string | null;
  correction: string;
}

function srsErrors(correction: Correction) {
  return correction.errors.filter((e) => e.srs_worthy);
}

function loadCard(id: number): (CardRow & { parsed: Correction }) | undefined {
  const row = db
    .prepare(
      `SELECT c.id, c.due, c.fsrs, t.correction
       FROM srs_cards c JOIN turns t ON t.id = c.turn_id WHERE c.id = ?`,
    )
    .get(id) as CardRow | undefined;
  return row && { ...row, parsed: JSON.parse(row.correction) as Correction };
}

function parseFsrs(json: string | null, now: Date): Card {
  if (!json) return createEmptyCard(now);
  const card = JSON.parse(json);
  return { ...card, due: new Date(card.due), last_review: card.last_review ? new Date(card.last_review) : undefined };
}

export function getReviewSummary(now = new Date()) {
  const row = db
    .prepare(
      `SELECT
         COUNT(*) FILTER (WHERE due <= ?) AS due,
         COUNT(*) FILTER (WHERE fsrs IS NULL) AS new,
         COUNT(*) AS total,
         MIN(due) FILTER (WHERE due > ?) AS nextDue
       FROM srs_cards`,
    )
    .get(now.toISOString(), now.toISOString()) as { due: number; new: number; total: number; nextDue: string | null };
  return row;
}

export function getNextDueCard(now = new Date()): ReviewCard | null {
  const row = db
    .prepare('SELECT id FROM srs_cards WHERE due <= ? ORDER BY due LIMIT 1')
    .get(now.toISOString()) as { id: number } | undefined;
  if (!row) return null;

  const card = loadCard(row.id)!;
  return {
    id: card.id,
    isNew: card.fsrs === null,
    learnerText: card.parsed.learner_text,
    english: card.parsed.corrected_text_english,
    errors: srsErrors(card.parsed).map((e) => ({ span: e.span, category: e.category })),
  };
}

/** The answer side of a card, plus the original errors (used for grading). */
export function getCardAnswer(id: number): (ReviewAnswer & { learnerText: string; english: string }) | undefined {
  const card = loadCard(id);
  if (!card) return undefined;
  return {
    learnerText: card.parsed.learner_text,
    english: card.parsed.corrected_text_english,
    correctedText: card.parsed.corrected_text,
    correctedFurigana: card.parsed.corrected_text_furigana,
    explanations: srsErrors(card.parsed).map((e) => ({ span: e.span, explanation: e.explanation_short })),
  };
}

export function recordReview(
  id: number,
  rating: Grade,
  details: { transcript?: string; verdict?: string } = {},
  now = new Date(),
): { nextDue: string } | undefined {
  const card = loadCard(id);
  if (!card) return undefined;

  const { card: next } = scheduler.next(parseFsrs(card.fsrs, now), now, rating);
  const nextDue = next.due.toISOString();

  transaction(() => {
    db.prepare('UPDATE srs_cards SET due = ?, fsrs = ? WHERE id = ?').run(nextDue, JSON.stringify(next), id);
    db.prepare(
      'INSERT INTO srs_reviews (card_id, rating, transcript, verdict, reviewed_at) VALUES (?, ?, ?, ?, ?)',
    ).run(id, rating, details.transcript ?? null, details.verdict ?? null, now.toISOString());
  });
  return { nextDue };
}

export function isGrade(value: unknown): value is Grade {
  return value === Rating.Again || value === Rating.Hard || value === Rating.Good || value === Rating.Easy;
}
