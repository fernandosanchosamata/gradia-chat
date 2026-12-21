import { readFileSync } from 'node:fs';
import type pg from 'pg';

export type Horizonte13RetrievalExpected = number | null;
export type Horizonte13RetrievalCase = [string, Horizonte13RetrievalExpected];

export interface Horizonte13Variant {
  key: string;
  name: string;
  publicLabel?: string | null;
  description: string;
  priceAmount: string | null;
  active: boolean;
  visibility: 'public' | 'internal';
}

export interface Horizonte13CatalogItem {
  key: string;
  kind: 'product' | 'service';
  name: string;
  description: string;
  priceAmount: string | null;
  currency: string;
  commercialConditions: string;
  active: boolean;
  visibility: 'public' | 'internal';
  variants?: Horizonte13Variant[];
}

export interface Horizonte13Fixture {
  business: string;
  instructions: string;
  documents: Array<{ title: string; content: string }>;
  catalog: Horizonte13CatalogItem[];
  retrieval: {
    calibration: Horizonte13RetrievalCase[];
    validation: Horizonte13RetrievalCase[];
  };
}

// L01 asks what happens during the first consultation. Accept the original cues
// or a description of both the conversation and its purpose.
export function describesFirstConsultation(answer: string): boolean {
  return /\b(?:entrevista|objetivos?|motivo)\b/i.test(answer) ||
    (/\b(?:consulta|sesión)\b/i.test(answer) && /\b(?:expresar|comprender)\b/i.test(answer) &&
     /\b(?:preocupaciones|necesidades|orientación inicial)\b/i.test(answer)) ||
    (/\b(?:conversar|hablar|explorar|conocer|entender)\b/i.test(answer) &&
     /\b(?:preocupaciones|necesidades|orientación inicial|lo que te preocupa)\b/i.test(answer));
}

export function loadHorizonte13Fixture(): Horizonte13Fixture {
  return JSON.parse(
    readFileSync(
      new URL('../../../../../evaluations/datasets/a09-horizonte-13.json', import.meta.url),
      'utf8',
    ),
  ) as Horizonte13Fixture;
}

export async function seedHorizonte13Catalog(
  pool: pg.Pool,
  tenantId: string,
  catalog: readonly Horizonte13CatalogItem[],
): Promise<void> {
  for (const item of catalog) {
    const inserted = await pool.query<{ id: string }>(
      `insert into app.catalog_items
         (tenant_id, kind, name, description, price_amount, currency,
          commercial_conditions, active, visibility)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       returning id`,
      [
        tenantId,
        item.kind,
        item.name,
        item.description,
        item.priceAmount,
        item.currency,
        item.commercialConditions,
        item.active,
        item.visibility,
      ],
    );
    const itemId = inserted.rows[0]?.id;
    if (!itemId) throw new Error('catalog_item_insert_failed');
    for (const variant of item.variants ?? []) {
      await pool.query(
        `insert into app.catalog_variants
           (tenant_id, item_id, name, public_label, description, price_amount,
            active, visibility)
         values ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          tenantId,
          itemId,
          variant.name,
          variant.publicLabel ?? null,
          variant.description,
          variant.priceAmount,
          variant.active,
          variant.visibility,
        ],
      );
    }
  }
}
