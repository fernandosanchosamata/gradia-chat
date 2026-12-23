import { describe, expect, it } from 'vitest';
import { isAppError } from '../../infrastructure/errors.js';
import { chunkKnowledgeDocument } from '../../modules/knowledge/knowledge-chunking.js';
import { batchEmbeddingInputs } from '../../modules/knowledge/knowledge-service.js';
import {
  KNOWLEDGE_EMBEDDING_DIMENSIONS,
  parseKnowledgeDocumentInput,
  parseKnowledgeSearchQuery,
} from '../../modules/knowledge/knowledge-contracts.js';
import {
  createDeterministicEmbeddingProvider,
  embedDeterministicText,
} from '../../modules/knowledge/knowledge-embeddings.js';

function cosine(left: number[], right: number[]): number {
  let dot = 0;
  let leftNorm = 0;
  let rightNorm = 0;
  for (let index = 0; index < left.length; index += 1) {
    const a = left[index] ?? 0;
    const b = right[index] ?? 0;
    dot += a * b;
    leftNorm += a * a;
    rightNorm += b * b;
  }
  return dot / (Math.sqrt(leftNorm) * Math.sqrt(rightNorm));
}

describe('BL-A04 - lotes de embeddings', () => {
  it('divide documentos largos en lotes bajo el límite de bytes del proveedor', () => {
    const inputs = Array.from({ length: 10 }, (_, index) => `Documento\nCuerpo ${index} ${'x'.repeat(900)}`);
    const batches = batchEmbeddingInputs(inputs, 6000);
    expect(batches.length).toBeGreaterThan(1);
    expect(batches.flat()).toEqual(inputs);
    for (const batch of batches) {
      expect(Buffer.byteLength(JSON.stringify(batch), 'utf8')).toBeLessThanOrEqual(6000);
    }
  });
});

describe('BL-A04 - fragmentación de documentos', () => {
  it('conserva encabezados, preguntas/respuestas juntas y posiciones contiguas', () => {
    const content = [
      '## Horario de atención',
      'Atendemos de lunes a viernes de 9:00 a 18:00.',
      '',
      '## Preguntas frecuentes',
      '¿Atienden los sábados?',
      'Sí, de 9:00 a 13:00.',
      '',
      '¿Puedo escribir fuera de horario?',
      'Sí, responderemos en el siguiente día hábil.',
    ].join('\n');
    const chunks = chunkKnowledgeDocument({ title: 'Horario', content });
    expect(chunks.map((chunk) => chunk.position)).toEqual(
      chunks.map((_, index) => index),
    );
    expect(chunks).toHaveLength(2);
    expect(chunks[0]?.text).toContain('## Horario de atención');
    expect(chunks[0]?.text).toContain('lunes a viernes');
    expect(chunks[1]?.text).toContain('## Preguntas frecuentes');
    expect(chunks[1]?.text).toContain('¿Atienden los sábados?');
    expect(chunks[1]?.text).toContain('Sí, de 9:00 a 13:00.');
    expect(chunks[1]?.text).toContain('¿Puedo escribir fuera de horario?');
    expect(chunks[1]?.text).toContain('Sí, responderemos');
  });

  it('respeta el límite de tamaño y divide bloques largos con solapamiento acotado', () => {
    const content = `## Política\n\n${'La entrega se realiza en la ciudad. '.repeat(80)}`;
    const chunks = chunkKnowledgeDocument({ title: 'Política', content }, { maxChars: 200, overlapChars: 30 });
    expect(chunks.length).toBeGreaterThan(1);
    for (const chunk of chunks) {
      expect(chunk.text.length).toBeLessThanOrEqual(200);
    }
    expect(chunks[0]?.text).toContain('## Política');
    expect(chunks.every((chunk) => chunk.text.trim().length > 0)).toBe(true);
  });

  it('normaliza CRLF y mantiene contenido sin encabezados como un chunk', () => {
    const chunks = chunkKnowledgeDocument({
      title: 'Nota',
      content: 'Línea uno.\r\n\r\nLínea dos.',
    });
    expect(chunks).toEqual([
      { position: 0, text: 'Línea uno.\n\nLínea dos.' },
    ]);
  });
});

describe('BL-A04 - embeddings deterministas locales (sin red ni costo)', () => {
  it('genera vectores finitos, normalizados y estables de la dimensión declarada', async () => {
    const provider = createDeterministicEmbeddingProvider();
    expect(provider.dimensions).toBe(KNOWLEDGE_EMBEDDING_DIMENSIONS);
    const first = await provider.embed('Envíos a domicilio en 24 horas hábiles');
    const second = await provider.embed('Envíos a domicilio en 24 horas hábiles');
    expect(first).toHaveLength(KNOWLEDGE_EMBEDDING_DIMENSIONS);
    expect(second).toEqual(first);
    expect(first.every((value) => Number.isFinite(value))).toBe(true);
    expect(cosine(first, first)).toBeCloseTo(1, 6);

    const batch = await provider.embedBatch(['uno', 'dos']);
    expect(batch).toHaveLength(2);
    expect(batch[0]).toHaveLength(KNOWLEDGE_EMBEDDING_DIMENSIONS);
  });

  it('aproxima mejor una paráfrasis relevante que una consulta ajena', () => {
    const doc = embedDeterministicText(
      'Envíos y entregas\n## Envíos a domicilio\nLos pedidos se entregan en un plazo de 24 horas hábiles en la ciudad.',
    );
    const paraphrase = embedDeterministicText('¿En cuánto tiempo llega un envío a domicilio?');
    const unrelated = embedDeterministicText('receta de cocina italiana');
    expect(cosine(doc, paraphrase)).toBeGreaterThan(0.25);
    expect(cosine(doc, paraphrase)).toBeGreaterThan(cosine(doc, unrelated));
    expect(cosine(doc, unrelated)).toBeLessThan(0.12);
  });
});

describe('BL-A04 - validación de contratos de conocimiento', () => {
  it('valida y normaliza documentos y consultas con límites seguros', () => {
    expect(
      parseKnowledgeDocumentInput({ title: '  Horario  ', content: '  Contenido  ', active: true }),
    ).toEqual({ title: 'Horario', content: 'Contenido', active: true });
    expect(parseKnowledgeSearchQuery({ query: '  horario  ' })).toEqual({
      query: 'horario',
      topK: 5,
      minScore: 0.12,
    });
    expect(parseKnowledgeSearchQuery({ query: 'horario', topK: 3, minScore: 0.2 })).toEqual({
      query: 'horario',
      topK: 3,
      minScore: 0.2,
    });
  });

  it('rechaza documentos/consultas inválidos y campos desconocidos con error saneado', () => {
    for (const input of [
      { title: '', content: 'x', active: true },
      { title: 'x', content: '   ', active: true },
      { title: 'x', content: 'y', active: true, tenantId: 'otro' },
      { title: 'x', content: 'y', active: 'true' },
      { title: 'x', content: 'y'.repeat(20001), active: true },
    ]) {
      try {
        parseKnowledgeDocumentInput(input);
        throw new Error('Se esperaba rechazo de documento');
      } catch (error) {
        expect(isAppError(error)).toBe(true);
        if (isAppError(error)) {
          expect(error.status).toBe(400);
          expect(error.code).toBe('invalid_request');
        }
      }
    }
    for (const input of [
      { query: '' },
      { query: 'x'.repeat(501) },
      { query: 'x', topK: 0 },
      { query: 'x', topK: 11 },
      { query: 'x', minScore: 2 },
      { query: 'x', tenantId: 'otro' },
    ]) {
      expect(() => parseKnowledgeSearchQuery(input)).toThrow();
    }
  });
});
