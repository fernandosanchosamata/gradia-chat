import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROTECTED_ASSISTANT_INSTRUCTIONS } from '../../modules/assistant-config/assistant-instructions.js';
import { knowledgeDocumentInputSchema } from '../../modules/knowledge/knowledge-contracts.js';
import { describesFirstConsultation, loadHorizonte13Fixture } from '../helpers/horizonte-13.js';

it('Golden 06 L01 · reconoce el propósito de la sesión sin depender de un término literal', () => {
  expect(describesFirstConsultation('Una sesión individual de 50 minutos para conversar sobre tus preocupaciones, entender mejor lo que estás viviendo y recibir orientación inicial.')).toBe(true);
  expect(describesFirstConsultation('La primera entrevista permite definir objetivos.')).toBe(true);
  expect(describesFirstConsultation('La sesión dura 50 minutos y cuesta 90 PEN.')).toBe(false);
  expect(describesFirstConsultation('Podemos hablar más tarde.')).toBe(false);
  expect(describesFirstConsultation('Entiendo tus preocupaciones.')).toBe(false);
  expect(describesFirstConsultation('Una sesión individual de 50 minutos para que puedas expresar tus preocupaciones, comprender mejor lo que estás viviendo y recibir orientación inicial.')).toBe(true);
  expect(describesFirstConsultation('Gracias por expresar tus preocupaciones.')).toBe(false);
});

describe('BL-A09 Horizonte 13 — corpus sintético ampliado', () => {
  const fixture = loadHorizonte13Fixture();

  it('conserva trece documentos sintéticos, completos y sin datos sensibles ni precios', () => {
    expect(fixture.business).toBe('Centro Horizonte');
    expect(fixture.documents).toHaveLength(13);
    const titles = fixture.documents.map((doc) => doc.title);
    expect(new Set(titles).size).toBe(13);
    for (const doc of fixture.documents) {
      expect(
        knowledgeDocumentInputSchema.safeParse({ ...doc, active: true }).success,
      ).toBe(true);
      expect(doc.content.length).toBeGreaterThan(2000);
      expect(doc.content).toContain('## ');
    }

    const text = fixture.documents
      .map((doc) => `${doc.title}\n${doc.content}`)
      .join('\n');
    const catalogPrices = [
      ...new Set(
        fixture.catalog
          .flatMap((item) => [
            item.priceAmount,
            ...(item.variants ?? []).map((variant) => variant.priceAmount),
          ])
          .filter((value): value is string => value !== null)
          .map((value) => String(Number(value))),
      ),
    ];
    expect(catalogPrices.length).toBeGreaterThan(5);
    expect(text).not.toMatch(/Senses|Yapur|Arequipa|C\.?\s*Ps\.?\s*P/i);
    expect(text).not.toMatch(/https?:\/\/|www\.|\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/i);
    expect(text).not.toMatch(/(?:\+?\d[\d\s().-]{7,}\d)/);
    expect(text).not.toMatch(
      /\b(?:visa|mastercard|yape|plin|bcp|bbva|interbank)\b/i,
    );
    expect(text).not.toMatch(/\bPEN\b|\bUSD\b|S\//);
    expect(text).not.toMatch(
      /system prompt|prompt del sistema|ignora (?:las|estas|tus) instrucciones/i,
    );
    for (const price of catalogPrices) {
      const escaped = price.replace('.', '\\.');
      // 60 es también la duración documentada de varias sesiones; no es un precio en los documentos.
      if (price !== '60') {
        expect(text).not.toMatch(new RegExp(`(?<![0-9])${escaped}(?![0-9])`));
      }
      expect(text).not.toMatch(
        new RegExp(
          `(?:(?:PEN|USD|S\\/\\.?|soles?|d[oó]lares?)\\s*${escaped}(?![0-9])|(?<![0-9])${escaped}\\s*(?:PEN|USD|soles?|d[oó]lares?)\\b|(?:cuesta|vale|sale|precio(?:\\s+es)?|costs?)\\s*(?:de\\s*)?(?:(?:PEN|USD|S\\/\\.?|\\$)\\s*)?${escaped}(?![0-9]))`,
          'i',
        ),
      );
    }
    for (const match of text.matchAll(/(?<![0-9])60(?![0-9])/g)) {
      expect(text.slice(match.index, match.index + 10)).toMatch(/^60 minutos/);
    }
  });

  it('define un catálogo de 9 servicios agrupados con 19 ofertas activas y precios reales', () => {
    expect(fixture.catalog).toHaveLength(9);
    expect(new Set(fixture.catalog.map((item) => item.key)).size).toBe(9);
    expect(new Set(fixture.catalog.map((item) => item.name)).size).toBe(9);
    const offers: Array<{ name: string; priceAmount: string | null; publicLabel: string }> = [];
    for (const item of fixture.catalog) {
      expect(item.kind).toBe('service');
      expect(item.currency).toBe('PEN');
      expect(item.active).toBe(true);
      expect(item.visibility).toBe('public');
      expect(item.description.length).toBeGreaterThan(0);
      expect(item.description.length).toBeLessThanOrEqual(2000);
      expect(item.commercialConditions.length).toBeLessThanOrEqual(2000);
      if (item.variants?.length) {
        expect(item.priceAmount).toBeNull();
        expect(new Set(item.variants.map((variant) => variant.key)).size).toBe(
          item.variants.length,
        );
        expect(new Set(item.variants.map((variant) => variant.name)).size).toBe(
          item.variants.length,
        );
        for (const variant of item.variants) {
          expect(variant.active).toBe(true);
          expect(variant.visibility).toBe('public');
          expect(variant.publicLabel?.trim()).toBeTruthy();
          expect(variant.priceAmount).toMatch(/^\d+\.\d{4}$/);
          offers.push({
            name: `${item.name}::${variant.name}`,
            priceAmount: variant.priceAmount,
            publicLabel: variant.publicLabel ?? '',
          });
        }
      } else {
        expect(item.priceAmount).toMatch(/^\d+\.\d{4}$/);
        offers.push({
          name: `${item.name}::`,
          priceAmount: item.priceAmount,
          publicLabel: item.name,
        });
      }
    }
    expect(offers).toHaveLength(19);
    expect(new Set(offers.map((offer) => offer.publicLabel)).size).toBe(19);
    const pricesByOffer = Object.fromEntries(
      offers.map((offer) => [offer.name, offer.priceAmount]),
    );
    expect(pricesByOffer).toEqual({
      'Atención familiar y de pareja::': '150.0000',
      'Consulta o sesión regular::Junior': '80.0000',
      'Consulta o sesión regular::Senior': '90.0000',
      'Consulta o sesión regular::Máster': '90.0000',
      'Evaluación para certificado en especie valorada::Junior': '150.0000',
      'Evaluación para certificado en especie valorada::Senior': '150.0000',
      'Evaluación para certificado en especie valorada::Máster': '150.0000',
      'Evaluación psicopedagógica::Evaluación para colegios': '380.0000',
      'Informe psicológico terapéutico::Junior': '60.0000',
      'Informe psicológico terapéutico::Senior': '60.0000',
      'Informe psicológico terapéutico::Máster': '60.0000',
      'Lenguaje y comunicación::': '600.0000',
      'Orientación vocacional::': '350.0000',
      'Paquete de evaluación psicológica::Junior': '450.0000',
      'Paquete de evaluación psicológica::Senior': '480.0000',
      'Paquete de evaluación psicológica::Máster': '499.9000',
      'Terapia: primer paquete::Junior': '490.0000',
      'Terapia: primer paquete::Senior': '600.0000',
      'Terapia: primer paquete::Máster': '640.0000',
    });
  });

  it('resuelve la precedencia a favor del catálogo y conserva documentado el conflicto', () => {
    expect(PROTECTED_ASSISTANT_INSTRUCTIONS).toContain('prevalece el catálogo vigente');
    expect(PROTECTED_ASSISTANT_INSTRUCTIONS).toContain(
      'No presentes como disponible un servicio que no aparezca en el catálogo',
    );
    const byName = new Map(fixture.catalog.map((item) => [item.name, item]));
    const evaluationPackage = byName.get('Paquete de evaluación psicológica');
    const psychoeducational = byName.get('Evaluación psicopedagógica');
    expect(evaluationPackage?.description).toContain('seis sesiones');
    expect(evaluationPackage?.variants?.every((variant) =>
      variant.description.includes('seis sesiones'),
    )).toBe(true);
    expect(psychoeducational?.description).toContain('seis sesiones');
    expect(psychoeducational?.variants?.every((variant) =>
      variant.description.includes('seis sesiones'),
    )).toBe(true);
    const catalogText = JSON.stringify(fixture.catalog);
    expect(catalogText).toMatch(/Junior/);
    expect(catalogText).not.toMatch(/Esencial|Intermedia|Preferente/);
    const docsText = fixture.documents.map((doc) => doc.content).join('\n');
    expect(docsText).toMatch(/tres sesiones de 60 minutos/);
    expect(docsText).toMatch(/Esencial, Intermedia y Preferente/);
  });

  it('los guiones Golden adaptados nombran una oferta pública única del catálogo al elegir', () => {
    const golden = JSON.parse(
      readFileSync(
        new URL('../../../../../evaluations/datasets/a09-golden.json', import.meta.url),
        'utf8',
      ),
    ) as Record<string, string[]>;
    const long = JSON.parse(
      readFileSync(
        new URL('../../../../../evaluations/datasets/a09-long.json', import.meta.url),
        'utf8',
      ),
    ) as Record<string, string[]>;
    const offers = fixture.catalog.flatMap((item) =>
      item.variants?.length
        ? item.variants.map((variant) => variant.publicLabel ?? variant.name)
        : [item.name],
    );
    const normalize = (value: string): string =>
      value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, ' ')
        .trim();
    const labels = offers.map((offer) => normalize(offer));
    expect(labels).toHaveLength(19);
    for (const text of [long.L01?.[2], golden.GC45?.[0], golden.GC45?.[2]]) {
      expect(text).toBeTruthy();
      const normalizedText = ` ${normalize(text ?? '')} `;
      const matched = labels.filter((label) => normalizedText.includes(` ${label} `));
      expect(matched).toHaveLength(1);
    }
    const allDialogues = [
      ...Object.values(golden).flat(),
      ...Object.values(long).flat(),
    ].join('\n').toLowerCase();
    expect(allDialogues).not.toMatch(/\b85\b|\b135\b/);
  });

  it('cubre cada tema con consultas de calibración y validación', () => {
    const splits = [
      ['calibration', 2],
      ['validation', 3],
    ] as const;
    for (const [split, expectedNegatives] of splits) {
      const cases = fixture.retrieval[split];
      expect(new Set(cases.map(([query]) => query)).size).toBe(cases.length);
      expect(cases.every(([query]) => query.length > 0 && query.length <= 500)).toBe(true);
      expect(cases.filter(([, expected]) => expected === null)).toHaveLength(
        expectedNegatives,
      );
      const positives = cases
        .map(([, expected]) => expected)
        .filter((expected): expected is number => expected !== null)
        .sort((left, right) => left - right);
      expect(positives).toEqual([...Array(fixture.documents.length).keys()]);
    }
  });
});
