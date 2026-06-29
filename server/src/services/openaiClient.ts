import OpenAI from 'openai';
import { config } from 'dotenv';
import path from 'path';

config({ path: path.resolve(__dirname, '../../../.env') });

if (!process.env.OPENAI_API_KEY) {
  throw new Error('OPENAI_API_KEY is not set. Copy .env.example to .env and add your key.');
}

export const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});
