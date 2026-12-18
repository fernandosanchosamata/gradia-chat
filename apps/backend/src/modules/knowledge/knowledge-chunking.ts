export interface KnowledgeChunk {
  position: number;
  text: string;
}

export interface KnowledgeChunkOptions {
  maxChars?: number;
  overlapChars?: number;
}

const DEFAULT_MAX_CHARS = 900;
const DEFAULT_OVERLAP_CHARS = 120;

function normalizeContent(content: string): string {
  return content.replace(/\r\n?/g, '\n').trim();
}

function splitLongBlock(
  block: string,
  maxChars: number,
  overlapChars: number,
): string[] {
  const pieces: string[] = [];
  let start = 0;
  while (start < block.length) {
    const hardEnd = Math.min(start + maxChars, block.length);
    let end = hardEnd;
    if (hardEnd < block.length) {
      const window = block.slice(start, hardEnd);
      const breakAt = Math.max(window.lastIndexOf('\n'), window.lastIndexOf('. '), window.lastIndexOf(' '));
      if (breakAt > Math.floor(maxChars * 0.4)) {
        end = start + breakAt + 1;
      }
    }
    const piece = block.slice(start, end).trim();
    if (piece) pieces.push(piece);
    if (end >= block.length) break;
    const overlap = Math.min(overlapChars, Math.floor(piece.length / 3));
    start = Math.max(start + 1, end - overlap);
  }
  return pieces;
}

function splitSections(content: string): Array<{ heading: string; body: string }> {
  const lines = normalizeContent(content).split('\n');
  const sections: Array<{ heading: string; lines: string[] }> = [];
  let current: { heading: string; lines: string[] } = { heading: '', lines: [] };

  for (const line of lines) {
    const headingMatch = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line.trim());
    if (headingMatch) {
      if (current.heading || current.lines.some((entry) => entry.trim())) {
        sections.push(current);
      }
      current = { heading: `${headingMatch[1]} ${headingMatch[2] ?? ''}`.trim(), lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  if (current.heading || current.lines.some((entry) => entry.trim())) sections.push(current);

  return sections.map((section) => ({
    heading: section.heading,
    body: section.lines.join('\n').trim(),
  }));
}

/**
 * Fragmenta un documento preservando encabezados Markdown y agrupando
 * párrafos/FAQ consecutivos mientras quepan en el límite. El contenido y la
 * revisión siguen siendo la fuente oficial; estos chunks son solo la proyección
 * indexable.
 */
export function chunkKnowledgeDocument(
  input: { title: string; content: string },
  options?: KnowledgeChunkOptions,
): KnowledgeChunk[] {
  const maxChars = options?.maxChars ?? DEFAULT_MAX_CHARS;
  const overlapChars = options?.overlapChars ?? DEFAULT_OVERLAP_CHARS;
  if (!Number.isInteger(maxChars) || maxChars < 100 || maxChars > 10000) {
    throw new Error('maxChars debe ser un entero entre 100 y 10000');
  }
  if (!Number.isInteger(overlapChars) || overlapChars < 0 || overlapChars >= maxChars) {
    throw new Error('overlapChars inválido');
  }

  const sections = splitSections(input.content);
  const chunks: string[] = [];

  for (const section of sections) {
    const headingPrefix = section.heading ? `${section.heading}\n` : '';
    const blocks = section.body
      .split(/\n\s*\n/)
      .map((block) => block.trim())
      .filter((block) => block.length > 0);
    if (blocks.length === 0) {
      if (section.heading) chunks.push(section.heading);
      continue;
    }

    let currentBody = '';
    const flush = (): void => {
      if (!currentBody.trim()) return;
      chunks.push(`${headingPrefix}${currentBody.trim()}`.trim());
      currentBody = '';
    };

    for (const block of blocks) {
      const candidate = currentBody ? `${currentBody}\n\n${block}` : block;
      if (`${headingPrefix}${candidate}`.length <= maxChars) {
        currentBody = candidate;
        continue;
      }
      flush();
      if (`${headingPrefix}${block}`.length <= maxChars) {
        currentBody = block;
        continue;
      }
      const parts = splitLongBlock(block, Math.max(100, maxChars - headingPrefix.length), overlapChars);
      for (let index = 0; index < parts.length; index += 1) {
        const piece = parts[index];
        if (!piece) continue;
        const isLast = index === parts.length - 1;
        if (!isLast) {
          chunks.push(`${headingPrefix}${piece}`.trim());
        } else {
          currentBody = piece;
        }
      }
    }
    flush();
  }

  if (chunks.length === 0) {
    const fallback = normalizeContent(input.content) || input.title.trim();
    if (fallback) chunks.push(fallback.slice(0, maxChars));
  }

  return chunks
    .filter((text) => text.trim().length > 0)
    .map((text, position) => ({ position, text }));
}
