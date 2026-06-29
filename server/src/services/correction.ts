import { openai } from './openaiClient';
import { SYSTEM_PROMPT } from '../systemPrompt';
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

export async function correctSentence(
  learnerText: string,
  recentTurns: Turn[]
): Promise<Correction> {
  const history = buildHistory(recentTurns.slice(-6));

  const response = await openai.chat.completions.create({
    model: 'gpt-4o-mini',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history,
      { role: 'user', content: learnerText },
    ],
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'correction',
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        schema: correctionSchema as any,
        strict: true,
      },
    },
  });

  const content = response.choices[0]?.message?.content;
  if (!content) {
    throw new Error('No text response from OpenAI');
  }

  const correction = JSON.parse(content) as Correction;
  correction.learner_text = learnerText;
  return correction;
}
