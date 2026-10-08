/**
 * Load curriculum/lesson-NN.json files into SQLite and embed them for retrieval.
 *
 * Usage: npm run ingest --workspace=server [-- --force]
 *
 * Each lesson is chunked one row per exercise item (plus one row per grammar
 * point), embedded locally, and stored in `chunks` + `chunk_vectors`.
 * Lessons whose source file hasn't changed are skipped unless --force.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { db, PROJECT_ROOT, toVectorBlob, transaction } from '../db/db';
import { embedPassages } from '../services/embeddings';
import type { CurriculumLesson, GrammarPoint } from './types';

const CURRICULUM_DIR = path.join(PROJECT_ROOT, 'curriculum');

interface ChunkInput {
  kind: 'grammar' | 'example';
  heading: string;
  label: string;
  content: string;
  english: string;
}

function chunkLesson(lesson: CurriculumLesson): ChunkInput[] {
  const chunks: ChunkInput[] = lesson.grammar_points.map((g: GrammarPoint) => ({
    kind: 'grammar',
    heading: '文型',
    label: g.pattern,
    content: `${g.pattern}　例: ${g.example}`,
    english: g.meaning,
  }));

  for (const section of lesson.sections) {
    for (const block of section.blocks) {
      for (const item of block.items) {
        if (item.lines.length === 0) continue;
        chunks.push({
          kind: 'example',
          heading: block.title ? `${block.heading}「${block.title}」` : block.heading,
          label: item.label,
          content: item.lines.map((l) => (l.speaker ? `${l.speaker}: ${l.text}` : l.text)).join('\n'),
          english: item.lines.map((l) => l.english).join(' '),
        });
      }
    }
  }
  return chunks;
}

async function ingestLesson(file: string, force: boolean) {
  const raw = fs.readFileSync(path.join(CURRICULUM_DIR, file), 'utf8');
  const hash = crypto.createHash('sha256').update(raw).digest('hex');
  const lesson = JSON.parse(raw) as CurriculumLesson;
  lesson.grammar_points ??= [];
  lesson.vocab ??= [];

  const existing = db.prepare('SELECT source_hash FROM lessons WHERE number = ?').get(lesson.lesson) as
    | { source_hash: string }
    | undefined;
  if (!force && existing?.source_hash === hash) {
    console.log(`Lesson ${lesson.lesson}: unchanged, skipping`);
    return;
  }

  const chunks = chunkLesson(lesson);
  const vectors = await embedPassages(
    chunks.map((c) => `第${lesson.lesson}課 ${c.heading}: ${c.content}\n${c.english}`),
  );

  transaction(() => {
    db.prepare('DELETE FROM chunk_vectors WHERE chunk_id IN (SELECT id FROM chunks WHERE lesson = ?)').run(lesson.lesson);
    db.prepare('DELETE FROM chunks WHERE lesson = ?').run(lesson.lesson);
    db.prepare(
      `INSERT INTO lessons (number, grammar_points, vocab, source_hash, ingested_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (number) DO UPDATE SET grammar_points = excluded.grammar_points,
         vocab = excluded.vocab, source_hash = excluded.source_hash, ingested_at = excluded.ingested_at`,
    ).run(lesson.lesson, JSON.stringify(lesson.grammar_points), JSON.stringify(lesson.vocab), hash, new Date().toISOString());

    const insertChunk = db.prepare(
      'INSERT INTO chunks (lesson, kind, heading, label, content, english) VALUES (?, ?, ?, ?, ?, ?)',
    );
    const insertVector = db.prepare('INSERT INTO chunk_vectors (chunk_id, lesson, embedding) VALUES (?, ?, ?)');
    chunks.forEach((c, i) => {
      const { lastInsertRowid } = insertChunk.run(lesson.lesson, c.kind, c.heading, c.label, c.content, c.english);
      insertVector.run(BigInt(lastInsertRowid), BigInt(lesson.lesson), toVectorBlob(vectors[i]));
    });
  });

  console.log(`Lesson ${lesson.lesson}: ingested ${chunks.length} chunks`);
}

async function main() {
  const force = process.argv.includes('--force');
  if (!fs.existsSync(CURRICULUM_DIR)) throw new Error(`No curriculum directory at ${CURRICULUM_DIR}`);
  const files = fs.readdirSync(CURRICULUM_DIR).filter((f) => /^lesson-\d+\.json$/.test(f)).sort();
  if (files.length === 0) throw new Error('No curriculum/lesson-NN.json files found');
  for (const file of files) await ingestLesson(file, force);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
