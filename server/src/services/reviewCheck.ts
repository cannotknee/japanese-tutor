import { Rating, type Grade } from 'ts-fsrs';
import { openai } from './openaiClient';

export type Verdict = 'correct' | 'almost' | 'incorrect';

export const SUGGESTED_RATING: Record<Verdict, Grade> = {
  correct: Rating.Good,
  almost: Rating.Hard,
  incorrect: Rating.Again,
};

const verdictSchema = {
  type: 'object',
  properties: {
    verdict: { type: 'string', enum: ['correct', 'almost', 'incorrect'] },
    feedback: { type: 'string' },
  },
  required: ['verdict', 'feedback'],
  additionalProperties: false,
} as const;

const INSTRUCTIONS = `You grade spoken answers in a Japanese grammar review.

The learner once said a sentence containing errors. Now they are trying to say the corrected sentence from memory. Their answer comes from speech-to-text, so ignore differences in kanji vs kana, punctuation, spacing, and fillers like えっと.

Verdict:
- "correct": every listed error is fixed, and the sentence is grammatical with the intended meaning. Natural alternative phrasings count as correct.
- "almost": the listed errors are fixed but there is a small new slip, or one of several listed errors remains.
- "incorrect": a listed error is still present, the meaning changed, or the answer is missing or unrelated.

feedback: one or two short, warm English sentences. If not correct, say exactly what is still wrong. Don't repeat the whole target sentence.`;

export async function checkReviewAnswer(input: {
  learnerText: string;
  english: string;
  correctedText: string;
  explanations: { span: string; explanation: string }[];
  answer: string;
}): Promise<{ verdict: Verdict; feedback: string }> {
  const response = await openai.chat.completions.create({
    model: 'gpt-6-luna',
    reasoning_effort: 'low',
    messages: [
      { role: 'system', content: INSTRUCTIONS },
      {
        role: 'user',
        content: [
          `Original sentence: ${input.learnerText}`,
          `Errors: ${input.explanations.map((e) => `「${e.span}」 — ${e.explanation}`).join('; ')}`,
          `Target: ${input.correctedText} (${input.english})`,
          `Learner's answer: ${input.answer}`,
        ].join('\n'),
      },
    ],
    response_format: {
      type: 'json_schema',
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      json_schema: { name: 'review_verdict', schema: verdictSchema as any, strict: true },
    },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) throw new Error('No response from review grader');
  return JSON.parse(content) as { verdict: Verdict; feedback: string };
}
