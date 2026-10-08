import type { FuriganaSegment } from '../types';

/** Shape of curriculum/lesson-NN.json (see server/scripts/). */
export interface CurriculumLesson {
  lesson: number;
  grammar_points: GrammarPoint[];
  vocab: VocabEntry[];
  sections: {
    toc_title: string;
    pdf_pages: number[];
    blocks: {
      heading: string;
      title: string;
      instructions: string;
      items: {
        label: string;
        lines: { speaker: string; text: string; furigana: FuriganaSegment[]; english: string }[];
        visual_cue: string;
      }[];
    }[];
  }[];
}

export interface GrammarPoint {
  pattern: string;
  meaning: string;
  example: string;
}

export interface VocabEntry {
  word: string;
  reading: string;
  english: string;
}
