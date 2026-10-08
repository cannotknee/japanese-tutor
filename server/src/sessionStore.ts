import { randomUUID } from 'crypto';
import { db, transaction } from './db/db';
import { getProfile } from './profileStore';
import type { Session, Turn } from './types';

interface TurnRow {
  id: string;
  role: Turn['role'];
  transcript: string;
  furigana: string | null;
  english: string | null;
  correction: string | null;
  created_at: string;
}

function toTurn(row: TurnRow): Turn {
  return {
    id: row.id,
    role: row.role,
    transcript: row.transcript,
    furigana: row.furigana ? JSON.parse(row.furigana) : undefined,
    english: row.english ?? undefined,
    correction: row.correction ? JSON.parse(row.correction) : undefined,
    createdAt: row.created_at,
  };
}

export function createSession(): Session {
  const session: Session = {
    id: randomUUID(),
    lesson: getProfile().currentLesson,
    turns: [],
    startedAt: new Date().toISOString(),
  };
  db.prepare('INSERT INTO sessions (id, lesson, started_at) VALUES (?, ?, ?)').run(
    session.id,
    session.lesson,
    session.startedAt,
  );
  return session;
}

export function getSession(id: string): Session | undefined {
  const row = db.prepare('SELECT id, lesson, started_at FROM sessions WHERE id = ?').get(id) as
    | { id: string; lesson: number; started_at: string }
    | undefined;
  if (!row) return undefined;

  const turns = db
    .prepare(
      `SELECT id, role, transcript, furigana, english, correction, created_at
       FROM turns WHERE session_id = ? ORDER BY seq`,
    )
    .all(id) as unknown as TurnRow[];

  return { id: row.id, lesson: row.lesson, startedAt: row.started_at, turns: turns.map(toTurn) };
}

export function addTurn(sessionId: string, turn: Omit<Turn, 'id' | 'createdAt'>): Turn {
  const newTurn: Turn = { ...turn, id: randomUUID(), createdAt: new Date().toISOString() };

  transaction(() => {
    if (!db.prepare('SELECT 1 FROM sessions WHERE id = ?').get(sessionId)) {
      throw new Error(`Session ${sessionId} not found`);
    }
    const { next } = db
      .prepare('SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM turns WHERE session_id = ?')
      .get(sessionId) as { next: number };

    db.prepare(
      `INSERT INTO turns (id, session_id, seq, role, transcript, furigana, english, correction, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      newTurn.id,
      sessionId,
      next,
      newTurn.role,
      newTurn.transcript,
      newTurn.furigana ? JSON.stringify(newTurn.furigana) : null,
      newTurn.english ?? null,
      newTurn.correction ? JSON.stringify(newTurn.correction) : null,
      newTurn.createdAt,
    );

    const insertError = db.prepare(
      `INSERT INTO errors (turn_id, span, category, gravity, explanation, srs_worthy, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    const errors = newTurn.correction?.errors ?? [];
    for (const e of errors) {
      insertError.run(newTurn.id, e.span, e.category, e.gravity, e.explanation_short, e.srs_worthy ? 1 : 0, newTurn.createdAt);
    }
    if (errors.some((e) => e.srs_worthy)) {
      db.prepare('INSERT INTO srs_cards (turn_id, due, created_at) VALUES (?, ?, ?)').run(
        newTurn.id,
        newTurn.createdAt,
        newTurn.createdAt,
      );
    }
  });

  return newTurn;
}
