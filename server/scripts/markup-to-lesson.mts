/**
 * Convert a hand-transcribed lesson in compact ruby markup into the same
 * curriculum/lesson-NN.json format that extract-lesson.mts produces.
 *
 * Usage:  npx tsx server/scripts/markup-to-lesson.mts <all | N | N-M>
 * Input:  curriculum/_markup/lesson-NN.json
 * Output: curriculum/lesson-NN.json
 *
 * Markup differences from the output format:
 * - Each line is a tuple [text, english] or [text, english, speaker].
 * - Readings are inline ruby: "{学生|がくせい}じゃ ありません。"
 *   The converter strips the ruby into `text` and builds `furigana`.
 * - Optional `visual_cue`, `title`, `instructions`, `label` default to "".
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CURRICULUM_DIR = path.join(ROOT, 'curriculum');
const MARKUP_DIR = path.join(CURRICULUM_DIR, '_markup');

type MarkupLine = [string, string] | [string, string, string];

interface MarkupItem {
  label?: string;
  visual_cue?: string;
  lines: MarkupLine[];
}

interface MarkupBlock {
  heading: string;
  title?: string;
  instructions?: string;
  items: MarkupItem[];
}

interface MarkupLesson {
  lesson: number;
  grammar_points?: unknown[];
  vocab?: unknown[];
  sections: { toc_title: string; pdf_pages: number[]; blocks: MarkupBlock[] }[];
}

interface FuriganaSegment {
  text: string;
  reading: string;
}

const RUBY = /\{([^|{}]+)\|([^|{}]+)\}/g;

function parseRuby(markup: string): { text: string; furigana: FuriganaSegment[] } {
  const furigana: FuriganaSegment[] = [];
  let last = 0;
  for (const match of markup.matchAll(RUBY)) {
    if (match.index! > last) furigana.push({ text: markup.slice(last, match.index), reading: '' });
    furigana.push({ text: match[1], reading: match[2] });
    last = match.index! + match[0].length;
  }
  if (last < markup.length) furigana.push({ text: markup.slice(last), reading: '' });
  if (/[{}|]/.test(furigana.map((s) => s.text).join(''))) {
    throw new Error(`Malformed ruby markup: ${markup}`);
  }
  return { text: furigana.map((s) => s.text).join(''), furigana };
}

function convert(markup: MarkupLesson) {
  return {
    lesson: markup.lesson,
    grammar_points: markup.grammar_points ?? [],
    vocab: markup.vocab ?? [],
    sections: markup.sections.map((section) => ({
      toc_title: section.toc_title,
      pdf_pages: section.pdf_pages,
      blocks: section.blocks.map((block) => ({
        heading: block.heading,
        title: block.title ?? '',
        instructions: block.instructions ?? '',
        items: block.items.map((item) => ({
          label: item.label ?? '',
          lines: item.lines.map(([line, english, speaker = '']) => ({ speaker, ...parseRuby(line), english })),
          visual_cue: item.visual_cue ?? '',
        })),
      })),
    })),
  };
}

function parseLessons(arg: string | undefined): number[] {
  if (arg === 'all') {
    return fs
      .readdirSync(MARKUP_DIR)
      .map((f) => f.match(/^lesson-(\d+)\.json$/)?.[1])
      .filter((n): n is string => n !== undefined)
      .map(Number);
  }
  const match = arg?.match(/^(\d+)(?:-(\d+))?$/);
  if (!match) throw new Error('Usage: npx tsx server/scripts/markup-to-lesson.mts <all | N | N-M>');
  const from = Number(match[1]);
  const to = Number(match[2] ?? match[1]);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

for (const lesson of parseLessons(process.argv[2])) {
  const name = `lesson-${String(lesson).padStart(2, '0')}.json`;
  const markup = JSON.parse(fs.readFileSync(path.join(MARKUP_DIR, name), 'utf8')) as MarkupLesson;
  fs.writeFileSync(path.join(CURRICULUM_DIR, name), JSON.stringify(convert(markup), null, 2), 'utf8');
  console.log(`Wrote curriculum/${name}`);
}
