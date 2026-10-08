import type { ResponseInput } from 'openai/resources/responses/responses';
import { openai } from './openaiClient';
import { curriculumSection, SYSTEM_PROMPT } from '../systemPrompt';
import { buildCurriculumContext } from '../rag/retrieval';
import { correctionSchema } from '../schema';
import type { Correction, Turn } from '../types';

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

function buildHistory(recentTurns: Turn[]): ConversationMessage[] {
  const messages: ConversationMessage[] = [];
  for (const turn of recentTurns) {
    if (turn.role === 'learner') {
      messages.push({ role: 'user', content: turn.transcript });
      if (turn.correction) {
        const { tutor_reply_furigana: _trf, corrected_text_furigana: _ctf, ...slim } = turn.correction;
        messages.push({ role: 'assistant', content: JSON.stringify(slim) });
      }
    }
  }
  return messages;
}

/**
 * A developer message ending in an explicit prompt-cache breakpoint. On gpt-6-luna,
 * cache writes cost 1.25× input and reads 0.1×, so only content that repeats across
 * turns is marked: the persona prompt (never changes) and the lesson context
 * (changes only when the lesson does). Per-turn content comes after the breakpoints.
 * `prompt_cache_breakpoint` isn't in this SDK version's types yet.
 */
function cachedDeveloperMessage(text: string) {
  return {
    role: 'developer',
    content: [{ type: 'input_text', text, prompt_cache_breakpoint: { mode: 'explicit' } }],
  };
}

export async function correctSentence(
  learnerText: string,
  recentTurns: Turn[],
  currentLesson: number
): Promise<Correction> {
  const history = buildHistory(recentTurns.slice(-6));
  const lastTutorReply = recentTurns.findLast((t) => t.role === 'tutor')?.transcript ?? '';
  const curriculum = await buildCurriculumContext(currentLesson, `${lastTutorReply}\n${learnerText}`.trim());

  const input = [
    cachedDeveloperMessage(SYSTEM_PROMPT),
    cachedDeveloperMessage(curriculumSection(curriculum?.lessonContext ?? null)),
    ...(curriculum ? [{ role: 'developer', content: curriculum.examples }] : []),
    ...history,
    { role: 'user', content: learnerText },
  ] as unknown as ResponseInput;

  const response = await openai.responses.create({
    model: 'gpt-6-luna',
    // Low effort is enough to check grammar level; reasoning tokens bill as output.
    reasoning: { effort: 'low' },
    input,
    text: {
      format: {
        type: 'json_schema',
        name: 'correction',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        schema: correctionSchema as any,
        strict: true,
      },
    },
    // Only write the marked breakpoints to the cache. Not in this SDK version's types yet.
    ...({ prompt_cache_options: { mode: 'explicit' } } as object),
  });

  const usage = response.usage;
  const details = usage?.input_tokens_details as { cached_tokens?: number; cache_write_tokens?: number } | undefined;
  console.log(
    `[correction] ${usage?.input_tokens} in (${details?.cached_tokens ?? 0} cached, ${details?.cache_write_tokens ?? 0} written) / ${usage?.output_tokens} out tokens`
  );

  if (!response.output_text) {
    throw new Error('No text response from OpenAI');
  }

  const correction = JSON.parse(response.output_text) as Correction;
  correction.learner_text = learnerText;
  return correction;
}
