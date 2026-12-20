import {
  KNOWLEDGE_EMBEDDING_DIMENSIONS,
  KNOWLEDGE_EMBEDDING_MODEL,
} from './knowledge-contracts.js';

export interface EmbeddingProvider {
  readonly id: string;
  readonly defaultMinScore?: number;
  readonly dimensions: number;
  embed(text: string): Promise<number[]>;
  embedBatch(texts: readonly string[]): Promise<number[][]>;
}

function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const SUFFIXES = [
  'aciones',
  'acion',
  'ciones',
  'cion',
  'iendo',
  'ando',
  'ados',
  'adas',
  'idos',
  'idas',
  'amos',
  'emos',
  'imos',
  'aban',
  'aron',
  'ieron',
  'ado',
  'ada',
  'ido',
  'ida',
  'mente',
  'an',
  'en',
  'ar',
  'er',
  'ir',
];

function stemToken(token: string): string {
  let current = token;
  if (current.length > 3 && current.endsWith('s')) current = current.slice(0, -1);
  for (const suffix of SUFFIXES) {
    if (current.length > suffix.length + 2 && current.endsWith(suffix)) {
      return current.slice(0, -suffix.length);
    }
  }
  return current;
}

const STOPWORDS = new Set([
  'de', 'en', 'se', 'la', 'el', 'lo', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'u',
  'que', 'por', 'para', 'con', 'sin', 'del', 'al', 'su', 'sus', 'es', 'son', 'como', 'cuanto',
  'cuando', 'donde', 'cual', 'cuales', 'mi', 'tu', 'te', 'me', 'nos', 'les', 'le', 'ya', 'si',
  'no', 'ha', 'han', 'he', 'hemos', 'esta', 'este', 'estas', 'estos', 'ese', 'esa', 'esos', 'esas',
  'the', 'and', 'or', 'of', 'to', 'in', 'on', 'for', 'with', 'is', 'are', 'was', 'were', 'be',
  'been', 'it', 'this', 'these', 'those', 'we', 'you', 'they', 'our', 'your', 'their', 'do',
  'does', 'did', 'how', 'what', 'when', 'where', 'which', 'who', 'why', 'an', 'at', 'by', 'from',
]);

function tokenize(text: string): string[] {
  const normalized = normalizeText(text);
  if (!normalized) return [];
  return normalized
    .split(/\s+/)
    .map(stemToken)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

function hashToken(token: string, seed: number): number {
  let hash = (2166136261 ^ seed) >>> 0;
  for (let index = 0; index < token.length; index += 1) {
    hash ^= token.charCodeAt(index);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Embedding determinista para pruebas y desarrollo local (sin red ni costo).
 * No representa calidad semántica real: el proveedor/modelo/dimensión definitivos
 * quedan pendientes de D-05 antes de A09/piloto.
 */
export function embedDeterministicText(
  text: string,
  dimensions: number = KNOWLEDGE_EMBEDDING_DIMENSIONS,
): number[] {
  const vector = new Array<number>(dimensions).fill(0);
  const tokens = tokenize(text);
  if (tokens.length === 0) {
    vector[0] = 1;
    return vector;
  }

  for (const token of tokens) {
    const position = hashToken(token, 0x9e3779b9) % dimensions;
    const sign = (hashToken(token, 0x85ebca6b) & 1) === 0 ? 1 : -1;
    vector[position] = (vector[position] ?? 0) + sign;
  }

  let normSquared = 0;
  for (const value of vector) normSquared += value * value;
  const norm = Math.sqrt(normSquared);
  if (norm === 0) {
    vector[0] = 1;
    return vector;
  }
  return vector.map((value) => value / norm);
}

export function createDeterministicEmbeddingProvider(input?: {
  model?: string;
  dimensions?: number;
}): EmbeddingProvider {
  const model = input?.model ?? KNOWLEDGE_EMBEDDING_MODEL;
  const dimensions = input?.dimensions ?? KNOWLEDGE_EMBEDDING_DIMENSIONS;
  return {
    id: model,
    dimensions,
    async embed(text: string): Promise<number[]> {
      return embedDeterministicText(text, dimensions);
    },
    async embedBatch(texts: readonly string[]): Promise<number[][]> {
      return texts.map((text) => embedDeterministicText(text, dimensions));
    },
  };
}
