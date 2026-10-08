import { db, toVectorBlob } from '../db/db';
import { embedQuery } from '../services/embeddings';
import type { GrammarPoint, VocabEntry } from './types';

/** Retrieved examples injected per turn. */
const TOP_K = 6;
/** Over-fetch before re-ranking so the current-lesson boost has candidates to promote. */
const CANDIDATE_K = 18;
/** Cosine-distance bonus for chunks from the learner's current lesson. */
const CURRENT_LESSON_BOOST = 0.05;
/** Lessons (counting back from current) whose vocab is listed with English glosses. */
const RECENT_VOCAB_LESSONS = 2;

interface LessonRow {
  number: number;
  grammar_points: string;
  vocab: string;
}

interface ChunkHit {
  lesson: number;
  heading: string;
  content: string;
  english: string;
  distance: number;
}

async function searchExamples(query: string, currentLesson: number): Promise<ChunkHit[]> {
  const vector = await embedQuery(query);
  const hits = db
    .prepare(
      `SELECT c.lesson, c.heading, c.content, c.english, v.distance
       FROM chunk_vectors v JOIN chunks c ON c.id = v.chunk_id
       WHERE v.embedding MATCH ? AND v.k = ? AND v.lesson <= ?`,
    )
    .all(toVectorBlob(vector), BigInt(CANDIDATE_K), BigInt(currentLesson)) as unknown as ChunkHit[];

  const score = (h: ChunkHit) => h.distance - (h.lesson === currentLesson ? CURRENT_LESSON_BOOST : 0);
  return hits.sort((a, b) => score(a) - score(b)).slice(0, TOP_K);
}

function formatGrammar(lessons: LessonRow[], currentLesson: number): string {
  return lessons
    .map((l) => {
      const points = JSON.parse(l.grammar_points) as GrammarPoint[];
      if (l.number === currentLesson) {
        return [`第${l.number}課 (CURRENT — prioritise these):`, ...points.map((g) => `- ${g.pattern} — ${g.meaning}. 例: ${g.example}`)].join('\n');
      }
      return `第${l.number}課: ${points.map((g) => g.pattern).join(' / ')}`;
    })
    .join('\n');
}

function formatVocab(lessons: LessonRow[], currentLesson: number): string {
  return lessons
    .map((l) => {
      const vocab = JSON.parse(l.vocab) as VocabEntry[];
      if (currentLesson - l.number < RECENT_VOCAB_LESSONS) {
        return `第${l.number}課: ${vocab.map((v) => `${v.word}(${v.english})`).join('、')}`;
      }
      return `第${l.number}課: ${vocab.map((v) => v.word).join('、')}`;
    })
    .join('\n');
}

/**
 * Builds the curriculum part of the prompt, split by how often it changes:
 * - `lessonContext`: everything covered up to `currentLesson` (stable until the
 *   lesson changes, so it's worth caching),
 * - `examples`: textbook examples relevant to `query` (different every turn).
 * Returns null when no curriculum has been ingested.
 */
export async function buildCurriculumContext(
  currentLesson: number,
  query: string,
): Promise<{ lessonContext: string; examples: string } | null> {
  const lessons = db
    .prepare('SELECT number, grammar_points, vocab FROM lessons WHERE number <= ? ORDER BY number')
    .all(currentLesson) as unknown as LessonRow[];
  if (lessons.length === 0) return null;

  let examples: ChunkHit[] = [];
  try {
    examples = await searchExamples(query, currentLesson);
  } catch (err) {
    console.error('[rag] Example search failed, continuing without it:', err);
  }

  const lessonContext = `The learner is studying みんなの日本語 初級 and is currently on 第${currentLesson}課.

### Grammar covered so far (lessons 1–${currentLesson})
Use these for grammar elicitation. Favour the current lesson's patterns, and recycle earlier ones for review.
${formatGrammar(lessons, currentLesson)}

### Vocabulary covered so far
${formatVocab(lessons, currentLesson)}

### Level control (overrides the reply-length and storytelling guidance above)
- \`tutor_reply\` must only use grammar from lessons 1–${currentLesson} listed above. Before answering, check every verb form and sentence pattern in your reply against that list; rewrite anything from a later lesson (e.g. ～ています is 第14課, ～たい is 第13課, plain/dictionary forms come later still).
- Keep to the vocabulary above. At most one new word per reply, only when the conversation needs it, and make it guessable from context.
- If staying within level means a shorter or simpler reply, keep it short (even a single sentence plus a question). Being understood matters more than personality.
- In \`corrected_text\`, prefer forms from the lessons covered (e.g. じゃ ありません over じゃないです), but don't mark a learner's correct-but-later form as an error.`;

  const examplesText = `### Textbook examples relevant to this turn
Model your phrasing on these where natural.
${examples.map((e) => `[第${e.lesson}課 ${e.heading}] ${e.content.replace(/\n/g, ' / ')} — ${e.english}`).join('\n') || '(none)'}`;

  return { lessonContext, examples: examplesText };
}
