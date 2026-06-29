import Anthropic from '@anthropic-ai/sdk';
import { config } from 'dotenv';
import path from 'path';

config({ path: path.resolve(__dirname, '../../../.env') });

export const anthropic = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});
