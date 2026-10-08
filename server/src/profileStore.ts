import { db } from './db/db';

export const LESSON_COUNT = 25;

export interface Profile {
  currentLesson: number;
}

export function getProfile(): Profile {
  const row = db.prepare('SELECT current_lesson FROM profile WHERE id = 1').get() as { current_lesson: number };
  return { currentLesson: row.current_lesson };
}

export function setCurrentLesson(lesson: number): Profile {
  if (!Number.isInteger(lesson) || lesson < 1 || lesson > LESSON_COUNT) {
    throw new RangeError(`Lesson must be an integer from 1 to ${LESSON_COUNT}`);
  }
  db.prepare(
    `UPDATE profile SET current_lesson = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = 1`,
  ).run(lesson);
  return getProfile();
}

/** Lesson numbers that have curriculum content ingested. */
export function getIngestedLessons(): number[] {
  return (db.prepare('SELECT number FROM lessons ORDER BY number').all() as { number: number }[]).map((r) => r.number);
}
