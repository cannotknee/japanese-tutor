/**
 * Render one Minna no Nihongo lesson's scanned pages to PNGs for transcription.
 *
 * Usage:  npx tsx server/scripts/render-lesson.mts <N | N-M>
 * Output: curriculum/_pages/lesson-NN/s<section>-p<page>.png + sections.json
 *
 * Lesson and section page ranges come from the PDF's bookmark outline
 * ("Dai 1 Ka", "Dai 1 Ka - Kaiwa", ...). The images are then transcribed in
 * Claude Code into curriculum/_markup/lesson-NN.json (see markup-to-lesson.mts).
 */
import * as mupdf from 'mupdf';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PDF_PATH = path.join(ROOT, 'Minna_no_Nihongo_Shokyu_I_Dai_2_Han_Honsatsu_Kanji_Kana_PDFDrive.pdf');
const PAGES_DIR = path.join(ROOT, 'curriculum', '_pages');
const RENDER_LONG_EDGE_PX = 1568;
const USAGE = 'Usage: npx tsx server/scripts/render-lesson.mts <N | N-M>';

interface SectionRange {
  title: string;
  /** 0-indexed, inclusive */
  startPage: number;
  endPage: number;
}

function findLessonSections(doc: mupdf.Document, lesson: number): SectionRange[] {
  const outline = doc.loadOutline() ?? [];
  const lessonTitle = `Dai ${lesson} Ka`;
  const index = outline.findIndex((item) => item.title === lessonTitle);
  if (index === -1 || outline[index].page === undefined) {
    throw new Error(`"${lessonTitle}" not found in PDF outline`);
  }

  const lessonItem = outline[index];
  const lessonEnd = (outline[index + 1]?.page ?? doc.countPages()) - 1;
  const starts = [
    { title: lessonTitle, page: lessonItem.page! },
    ...(lessonItem.down ?? []).map((sub) => ({ title: sub.title ?? '', page: sub.page! })),
  ];

  return starts.map((start, i) => ({
    title: start.title,
    startPage: start.page,
    endPage: (starts[i + 1]?.page ?? lessonEnd + 1) - 1,
  }));
}

function renderPage(doc: mupdf.Document, pageIndex: number): Uint8Array {
  const page = doc.loadPage(pageIndex);
  const [x0, y0, x1, y1] = page.getBounds();
  const scale = RENDER_LONG_EDGE_PX / Math.max(x1 - x0, y1 - y0);
  return page.toPixmap(mupdf.Matrix.scale(scale, scale), mupdf.ColorSpace.DeviceGray, false).asPNG();
}

function renderLesson(doc: mupdf.Document, lesson: number) {
  const dir = path.join(PAGES_DIR, `lesson-${String(lesson).padStart(2, '0')}`);
  fs.mkdirSync(dir, { recursive: true });

  const sections = findLessonSections(doc, lesson).map((section, s) => {
    const files = [];
    for (let p = section.startPage; p <= section.endPage; p++) {
      const file = `s${s}-p${p + 1}.png`;
      fs.writeFileSync(path.join(dir, file), renderPage(doc, p));
      files.push(file);
    }
    // 1-indexed PDF page numbers, matching what a PDF viewer shows
    return { toc_title: section.title, pdf_pages: files.map((_, i) => section.startPage + i + 1), files };
  });

  fs.writeFileSync(path.join(dir, 'sections.json'), JSON.stringify({ lesson, sections }, null, 2));
  console.log(`Lesson ${lesson}: rendered ${sections.length} sections to ${path.relative(ROOT, dir)}`);
}

/** Parses "3" or "1-5" into a list of lesson numbers within 1–25. */
function parseLessons(arg: string | undefined): number[] {
  const match = arg?.match(/^(\d+)(?:-(\d+))?$/);
  if (!match) throw new Error(USAGE);
  const from = Number(match[1]);
  const to = Number(match[2] ?? match[1]);
  if (from < 1 || to > 25 || from > to) throw new Error(USAGE);
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

const lessons = parseLessons(process.argv[2]);
const doc = mupdf.Document.openDocument(fs.readFileSync(PDF_PATH), 'application/pdf');
for (const lesson of lessons) renderLesson(doc, lesson);
