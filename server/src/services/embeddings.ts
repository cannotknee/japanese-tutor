import type { FeatureExtractionPipeline } from '@huggingface/transformers';

/**
 * Local multilingual embeddings via transformers.js (runs in-process on CPU).
 * The model (~280 MB quantised) downloads on first use and is cached afterwards.
 *
 * e5 models expect "query: " / "passage: " prefixes; use the matching helper.
 */
const MODEL = 'Xenova/multilingual-e5-base';
export const EMBEDDING_DIM = 768;

let extractor: Promise<FeatureExtractionPipeline> | undefined;

function getExtractor(): Promise<FeatureExtractionPipeline> {
  extractor ??= import('@huggingface/transformers').then(
    ({ pipeline }) => pipeline('feature-extraction', MODEL, { dtype: 'q8' }) as Promise<FeatureExtractionPipeline>,
  );
  return extractor;
}

async function embed(texts: string[]): Promise<Float32Array[]> {
  const fe = await getExtractor();
  const output = await fe(texts, { pooling: 'mean', normalize: true });
  const data = output.data as Float32Array;
  return texts.map((_, i) => data.slice(i * EMBEDDING_DIM, (i + 1) * EMBEDDING_DIM));
}

export async function embedQuery(text: string): Promise<Float32Array> {
  const [vector] = await embed([`query: ${text}`]);
  return vector;
}

export function embedPassages(texts: string[]): Promise<Float32Array[]> {
  return embed(texts.map((t) => `passage: ${t}`));
}

/** Starts loading the model in the background so the first turn isn't slow. */
export function warmUpEmbeddings() {
  getExtractor().catch((err) => console.error('[embeddings] Failed to load model:', err));
}
