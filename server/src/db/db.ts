import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';
import * as sqliteVec from 'sqlite-vec';
import { EMBEDDING_DIM } from '../services/embeddings';

export const PROJECT_ROOT = path.resolve(__dirname, '../../..');

const DB_PATH = process.env.DB_PATH ?? path.join(PROJECT_ROOT, 'data', 'tutor.db');

/**
 * Ordered schema migrations; index + 1 is the resulting PRAGMA user_version.
 * Append new migrations, never edit applied ones.
 *
 * Note: node:sqlite binds JS numbers as REAL, so integer values destined for
 * vec0 metadata columns must be passed as BigInt.
 */
const MIGRATIONS = [
  `
  CREATE TABLE profile (
    id             INTEGER PRIMARY KEY CHECK (id = 1),
    current_lesson INTEGER NOT NULL DEFAULT 1,
    updated_at     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  );
  INSERT INTO profile (id) VALUES (1);

  CREATE TABLE sessions (
    id         TEXT PRIMARY KEY,
    lesson     INTEGER NOT NULL,
    started_at TEXT NOT NULL
  );

  CREATE TABLE turns (
    id         TEXT PRIMARY KEY,
    session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
    seq        INTEGER NOT NULL,
    role       TEXT NOT NULL CHECK (role IN ('learner', 'tutor')),
    transcript TEXT NOT NULL,
    furigana   TEXT,
    english    TEXT,
    correction TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (session_id, seq)
  );

  CREATE TABLE errors (
    id          INTEGER PRIMARY KEY,
    turn_id     TEXT NOT NULL REFERENCES turns(id) ON DELETE CASCADE,
    span        TEXT NOT NULL,
    category    TEXT NOT NULL,
    gravity     TEXT NOT NULL,
    explanation TEXT NOT NULL,
    srs_worthy  INTEGER NOT NULL,
    created_at  TEXT NOT NULL
  );
  CREATE INDEX errors_category ON errors(category);

  CREATE TABLE lessons (
    number         INTEGER PRIMARY KEY,
    grammar_points TEXT NOT NULL,
    vocab          TEXT NOT NULL,
    source_hash    TEXT NOT NULL,
    ingested_at    TEXT NOT NULL
  );

  CREATE TABLE chunks (
    id      INTEGER PRIMARY KEY,
    lesson  INTEGER NOT NULL REFERENCES lessons(number) ON DELETE CASCADE,
    kind    TEXT NOT NULL,
    heading TEXT NOT NULL,
    label   TEXT NOT NULL,
    content TEXT NOT NULL,
    english TEXT NOT NULL
  );
  CREATE INDEX chunks_lesson ON chunks(lesson);

  CREATE VIRTUAL TABLE chunk_vectors USING vec0(
    chunk_id  INTEGER PRIMARY KEY,
    lesson    INTEGER,
    embedding FLOAT[${EMBEDDING_DIM}] distance_metric=cosine
  );
  `,
  `
  -- One review card per learner sentence with at least one srs_worthy error.
  -- fsrs holds the ts-fsrs card state as JSON; NULL means never reviewed.
  CREATE TABLE srs_cards (
    id         INTEGER PRIMARY KEY,
    turn_id    TEXT NOT NULL UNIQUE REFERENCES turns(id) ON DELETE CASCADE,
    due        TEXT NOT NULL,
    fsrs       TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX srs_cards_due ON srs_cards(due);

  CREATE TABLE srs_reviews (
    id          INTEGER PRIMARY KEY,
    card_id     INTEGER NOT NULL REFERENCES srs_cards(id) ON DELETE CASCADE,
    rating      INTEGER NOT NULL,
    transcript  TEXT,
    verdict     TEXT,
    reviewed_at TEXT NOT NULL
  );

  INSERT INTO srs_cards (turn_id, due, created_at)
  SELECT DISTINCT t.id, t.created_at, t.created_at
  FROM turns t JOIN errors e ON e.turn_id = t.id
  WHERE e.srs_worthy = 1;
  `,
];

function migrate(db: DatabaseSync) {
  const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number };
  for (let i = version; i < MIGRATIONS.length; i++) {
    db.exec('BEGIN');
    try {
      db.exec(MIGRATIONS[i]);
      db.exec(`PRAGMA user_version = ${i + 1}`);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  }
}

function open(): DatabaseSync {
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  const db = new DatabaseSync(DB_PATH, { allowExtension: true });
  db.loadExtension(sqliteVec.getLoadablePath());
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  migrate(db);
  return db;
}

export const db = open();

/** Runs fn inside a transaction, rolling back if it throws. */
export function transaction<T>(fn: () => T): T {
  db.exec('BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function toVectorBlob(vector: Float32Array): Uint8Array {
  return new Uint8Array(vector.buffer, vector.byteOffset, vector.byteLength);
}
