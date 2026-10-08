const furiganaSegment = {
  type: 'object',
  properties: {
    text: { type: 'string' },
    reading: { type: 'string' }, // hiragana reading; empty string for pure-kana/punctuation segments
  },
  required: ['text', 'reading'],
  additionalProperties: false,
} as const;

export const correctionSchema = {
  type: 'object',
  properties: {
    learner_text: { type: 'string' },
    is_correct: { type: 'boolean' },
    corrected_text: { type: 'string' },
    corrected_text_furigana: { type: 'array', items: furiganaSegment },
    naturalness: {
      type: 'string',
      enum: ['native', 'natural', 'understandable', 'awkward', 'incorrect'],
    },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          span: { type: 'string' },
          category: {
            type: 'string',
            enum: ['particle', 'conjugation', 'word_choice', 'word_order', 'register', 'transitivity', 'counter', 'other'],
          },
          gravity: {
            type: 'string',
            enum: ['breaking', 'systematic', 'naturalness', 'minor'],
          },
          explanation_short: { type: 'string' },
          srs_worthy: { type: 'boolean' },
        },
        required: ['span', 'category', 'gravity', 'explanation_short', 'srs_worthy'],
        additionalProperties: false,
      },
    },
    tutor_reply: { type: 'string' },
    tutor_reply_english: { type: 'string' },
    tutor_reply_furigana: { type: 'array', items: furiganaSegment },
    corrected_text_english: { type: 'string' },
    input_language: { type: 'string', enum: ['japanese', 'english', 'mixed'] },
    explanation_english: { type: 'string' }, // answer to a question about Japanese; "" otherwise
    speak_slowly: { type: 'boolean' }, // learner asked Yoshimi to slow down / repeat
  },
  required: [
    'learner_text',
    'is_correct',
    'corrected_text',
    'corrected_text_furigana',
    'corrected_text_english',
    'input_language',
    'explanation_english',
    'speak_slowly',
    'naturalness',
    'errors',
    'tutor_reply',
    'tutor_reply_english',
    'tutor_reply_furigana',
  ],
  additionalProperties: false,
} as const;
