import { z } from 'zod';
import { AppError } from '../../infrastructure/errors.js';

export const CATALOG_KINDS = ['product', 'service'] as const;
export type CatalogKind = (typeof CATALOG_KINDS)[number];

export interface CatalogSearchQuery {
  query: string;
  kind?: CatalogKind;
  limit: number;
}

export interface CatalogOffer {
  /** Preferencia de presentación del servidor. No se proyecta al modelo. */
  isDefault?: boolean;
  /** Referencia interna opaca para `getOffer`; no debe mostrarse al cliente final. */
  offerRef: string;
  kind: CatalogKind;
  /** Denominación pública de la oferta (ítem o variante). */
  name: string;
  itemName: string;
  description: string;
  currency: string;
  /** Importe oficial como cadena decimal; null significa no informado, nunca cero implícito. */
  priceAmount: string | null;
  commercialConditions: string;
  updatedAt: string;
}

export interface CatalogItemSummary {
  kind: CatalogKind;
  name: string;
  description: string;
  currency: string;
  commercialConditions: string;
  updatedAt: string;
  offers: CatalogOffer[];
}

export type CatalogSearchResult = {
  status: 'found';
  items: CatalogItemSummary[];
};

export type CatalogOfferResult =
  | { status: 'found'; offer: CatalogOffer }
  | { status: 'not_found' };

export const catalogSearchQuerySchema = z.strictObject({
  query: z.string().trim().max(200).optional(),
  kind: z.enum(['product', 'service']).optional(),
  limit: z.number().int().min(1).max(20).optional(),
});

export function parseCatalogSearchQuery(input: unknown): CatalogSearchQuery {
  const candidate = input === undefined ? {} : input;
  const parsed = catalogSearchQuerySchema.safeParse(candidate);
  if (!parsed.success) {
    throw new AppError('invalid_request', 400, 'Consulta de catálogo inválida');
  }
  const result: CatalogSearchQuery = {
    query: parsed.data.query ?? '',
    limit: parsed.data.limit ?? 10,
  };
  if (parsed.data.kind !== undefined) result.kind = parsed.data.kind;
  return result;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OFFER_REF_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export type CatalogOfferRef =
  | { type: 'item'; id: string }
  | { type: 'variant'; id: string; revision?: string };

export function encodeCatalogOfferRef(ref: CatalogOfferRef): string {
  const prefix = ref.type === 'item' ? 'i' : 'v';
  const suffix = ref.type === 'variant' && ref.revision ? ':' + ref.revision : '';
  return Buffer.from(`${prefix}:${ref.id}${suffix}`, 'utf8').toString('base64url');
}

export function decodeCatalogOfferRef(raw: unknown): CatalogOfferRef | null {
  if (typeof raw !== 'string' || !OFFER_REF_PATTERN.test(raw)) return null;
  let decoded: string;
  try {
    decoded = Buffer.from(raw, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  const match = /^([iv]):([0-9a-f-]{36})(?::([0-9]{1,16}-[0-9]{1,16}))?$/i.exec(decoded);
  if (!match) return null;
  const type = match[1] === 'i' ? 'item' : 'variant';
  const id = match[2];
  if (!id || !UUID_PATTERN.test(id)) return null;
  if (match[3]) return type === 'variant' ? { type, id, revision: match[3] } : null;
  return { type, id };
}
