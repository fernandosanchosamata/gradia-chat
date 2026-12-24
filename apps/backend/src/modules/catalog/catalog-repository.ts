import type pg from 'pg';
import {
  decodeCatalogOfferRef,
  encodeCatalogOfferRef,
  type CatalogItemSummary,
  type CatalogKind,
  type CatalogOffer,
  type CatalogOfferRef,
  type CatalogSearchQuery,
} from './catalog-contracts.js';

interface CatalogItemRow {
  id: string;
  kind: CatalogKind;
  name: string;
  description: string;
  currency: string;
  price_amount: string | null;
  commercial_conditions: string;
  updated_at: Date | string;
}

interface CatalogVariantRow {
  is_default: boolean;
  id: string;
  item_id: string;
  name: string;
  public_label: string | null;
  description: string;
  commercial_conditions?: string;
  price_amount: string | null;
  active: boolean;
  visibility: 'public' | 'internal';
  updated_at: Date | string;
}

interface VariantOfferRow {
  is_default: boolean;
  id: string;
  public_label: string | null;
  name: string;
  description: string;
  price_amount: string | null;
  active: boolean;
  visibility: 'public' | 'internal';
  updated_at: Date | string;
  kind: CatalogKind;
  item_name: string;
  item_description: string;
  currency: string;
  commercial_conditions: string;
  variant_commercial_conditions: string;
  item_updated_at: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function variantRevision(parent: Date | string, variant: Date | string): string {
  return `${Date.parse(toIso(parent))}-${Date.parse(toIso(variant))}`;
}

function latestIso(left: Date | string, right: Date | string): string {
  const leftIso = toIso(left);
  const rightIso = toIso(right);
  return leftIso >= rightIso ? leftIso : rightIso;
}

function isVariantEligible(variant: { active: boolean; visibility: string; public_label: string | null }): boolean {
  if (!variant.active) return false;
  if (variant.visibility === 'public') return true;
  // Una variante interna solo se proyecta si existe una denominación pública autorizada.
  // La política adicional del asistente/Control Plane se aplica en A05/A06.
  return variant.visibility === 'internal' && Boolean(variant.public_label?.trim());
}

function publicVariantName(variant: {
  visibility: 'public' | 'internal';
  name: string;
  public_label: string | null;
}): string {
  const publicLabel = variant.public_label?.trim();
  if (variant.visibility === 'internal') return publicLabel ?? '';
  return publicLabel && publicLabel.length > 0 ? publicLabel : variant.name;
}

function variantOffer(
  item: {
    kind: CatalogKind;
    name: string;
    description: string;
    currency: string;
    commercial_conditions: string;
    updated_at: Date | string;
  },
  variant: {
    is_default: boolean;
    id: string;
    name: string;
    public_label: string | null;
    description: string;
    price_amount: string | null;
    visibility: 'public' | 'internal';
    updated_at: Date | string;
    commercial_conditions?: string;
  },
  versioned = variant.is_default,
): CatalogOffer {
  return {
    ...(variant.is_default ? { isDefault: true } : {}),
    offerRef: encodeCatalogOfferRef({
      type: 'variant', id: variant.id,
      ...(versioned ? {
        revision: variantRevision(item.updated_at, variant.updated_at),
      } : {}),
    }),
    kind: item.kind,
    name: publicVariantName(variant),
    itemName: item.name,
    // Only the public parent can describe an internal variant. The service
    // applies the same tenant-specific visibility filter to both read paths.
    description: variant.visibility === 'internal' ? item.description : variant.description,
    currency: item.currency,
    priceAmount: variant.price_amount,
    commercialConditions: variant.commercial_conditions?.trim()
      ? variant.commercial_conditions
      : item.commercial_conditions,
    updatedAt: latestIso(item.updated_at, variant.updated_at),
  };
}

function itemOffer(item: CatalogItemRow): CatalogOffer {
  return {
    offerRef: encodeCatalogOfferRef({ type: 'item', id: item.id }),
    kind: item.kind,
    name: item.name,
    itemName: item.name,
    description: item.description,
    currency: item.currency,
    priceAmount: item.price_amount,
    commercialConditions: item.commercial_conditions,
    updatedAt: toIso(item.updated_at),
  };
}

export async function searchCatalogRepository(
  client: pg.PoolClient,
  tenantId: string,
  query: CatalogSearchQuery,
  language: 'spanish' | 'english' = 'spanish',
): Promise<CatalogItemSummary[]> {
  const itemsResult = await client.query<CatalogItemRow>(
    `select i.id, i.kind, i.name, i.description, i.currency,
            i.price_amount::text as price_amount, i.commercial_conditions, i.updated_at
       from app.catalog_items i
      where i.tenant_id = $1::uuid
        and i.active = true
        and i.visibility = 'public'
        and ($2::text is null or i.kind = $2::text)
        and (
          $3::text = ''
          or position(lower($3::text) in lower(i.name || ' ' || i.description || ' ' || i.commercial_conditions)) > 0
          or to_tsvector($4::regconfig, coalesce(i.name, '') || ' ' || coalesce(i.description, '') || ' ' || coalesce(i.commercial_conditions, ''))
             @@ phraseto_tsquery($4::regconfig, $3::text)
          or exists (
            select 1
              from app.catalog_variants v
             where v.tenant_id = i.tenant_id
               and v.item_id = i.id
               and v.active = true
               and (
                 v.visibility = 'public'
                 or (v.visibility = 'internal' and v.public_label is not null and btrim(v.public_label) <> '')
               )
               and (
                 position(
                   lower($3::text) in lower(
                     coalesce(nullif(btrim(v.public_label), ''), case when v.visibility = 'public' then v.name else '' end)
                     || case when v.visibility = 'public' then ' ' || v.description else '' end
                   )
                 ) > 0
                 or to_tsvector($4::regconfig,
                     coalesce(nullif(btrim(v.public_label), ''), case when v.visibility = 'public' then v.name else '' end)
                     || case when v.visibility = 'public' then ' ' || v.description else '' end
                   ) @@ phraseto_tsquery($4::regconfig, $3::text)
               )
          )
        )
      order by lower(i.name), i.id
      limit 200`,
    [tenantId, query.kind ?? null, query.query, language],
  );

  if (itemsResult.rows.length === 0) return [];

  const itemIds = itemsResult.rows.map((row) => row.id);
  const variantsResult = await client.query<CatalogVariantRow>(
    `select id, item_id, name, public_label, description, commercial_conditions, is_default,
            price_amount::text as price_amount, active, visibility, updated_at
       from app.catalog_variants
      where tenant_id = $1::uuid
        and item_id = any($2::uuid[])
      order by lower(coalesce(nullif(btrim(public_label), ''), name)), id`,
    [tenantId, itemIds],
  );

  const variantsByItem = new Map<string, CatalogVariantRow[]>();
  for (const variant of variantsResult.rows) {
    const list = variantsByItem.get(variant.item_id) ?? [];
    list.push(variant);
    variantsByItem.set(variant.item_id, list);
  }

  const items: CatalogItemSummary[] = [];
  for (const item of itemsResult.rows) {
    const variants = variantsByItem.get(item.id) ?? [];
    let offers: CatalogOffer[];

    if (variants.length === 0) {
      offers = [itemOffer(item)];
    } else {
      offers = variants.filter(isVariantEligible).map((variant) => variantOffer(item, {
        ...variant,
        commercial_conditions: variant.commercial_conditions ?? '',
      }));
    }

    // Un ítem con variantes no elegibles no se ofrece; nunca se usa el precio base
    // como sustituto de una variante ausente o inactiva.
    if (offers.length === 0) continue;

    items.push({
      kind: item.kind,
      name: item.name,
      description: item.description,
      currency: item.currency,
      commercialConditions: item.commercial_conditions,
      updatedAt: toIso(item.updated_at),
      offers,
    });
    if (items.length >= query.limit) break;
  }

  return items;
}

export interface CatalogOfferSelection {
  itemId: string;
  variantId: string | null;
  offer: CatalogOffer;
}

export async function getEligibleSelectionRepository(
  client: pg.PoolClient,
  tenantId: string,
  ref: CatalogOfferRef,
): Promise<CatalogOfferSelection | null> {
  if (ref.type === 'item') {
    const result = await client.query<CatalogItemRow>(
      `select i.id, i.kind, i.name, i.description, i.currency,
              i.price_amount::text as price_amount, i.commercial_conditions, i.updated_at
         from app.catalog_items i
        where i.tenant_id = $1::uuid
          and i.id = $2::uuid
          and i.active = true
          and i.visibility = 'public'
          and not exists (
            select 1
              from app.catalog_variants v
             where v.tenant_id = i.tenant_id
               and v.item_id = i.id
          )`,
      [tenantId, ref.id],
    );
    const item = result.rows[0];
    return item ? { itemId: item.id, variantId: null, offer: itemOffer(item) } : null;
  }

  const result = await client.query<
    Omit<VariantOfferRow, 'id'> & { item_id: string; variant_id: string }
  >(
    `select v.id as variant_id, v.item_id, v.public_label, v.name, v.description, v.is_default,
            v.price_amount::text as price_amount, v.active, v.visibility, v.updated_at,
            i.kind, i.name as item_name, i.description as item_description,
            i.currency, i.commercial_conditions,
            v.commercial_conditions as variant_commercial_conditions,
            i.updated_at as item_updated_at
       from app.catalog_variants v
       join app.catalog_items i
         on i.tenant_id = v.tenant_id
        and i.id = v.item_id
      where v.tenant_id = $1::uuid
        and v.id = $2::uuid
        and i.active = true
        and i.visibility = 'public'
        and v.active = true
        and (
          v.visibility = 'public'
          or (v.visibility = 'internal' and v.public_label is not null and btrim(v.public_label) <> '')
        )`,
    [tenantId, ref.id],
  );
  const variant = result.rows[0];
  if (!variant) return null;

  const offer = variantOffer({
    kind: variant.kind, name: variant.item_name, currency: variant.currency,
    description: variant.item_description,
    commercial_conditions: variant.commercial_conditions, updated_at: variant.item_updated_at,
  }, { ...variant, id: variant.variant_id, commercial_conditions: variant.variant_commercial_conditions },
  variant.is_default || Boolean(ref.revision));
  const encoded = encodeCatalogOfferRef(ref);
  const offerRefMatches = offer.offerRef === encoded || (ref.revision === undefined &&
    (() => {
      const decoded = decodeCatalogOfferRef(offer.offerRef);
      return decoded?.type === 'variant' && decoded.id === variant.variant_id;
    })());
  if (!offerRefMatches) return null;
  return {
    itemId: variant.item_id,
    variantId: variant.variant_id,
    offer,
  };
}

// A text search can be paginated or return several families. Use the actual
// variant's parent and read all siblings and the anchor in one statement.
export async function lowestEligibleRepository(
  client: pg.PoolClient, tenantId: string, ref: CatalogOfferRef,
): Promise<CatalogOffer | null> {
  if (ref.type !== 'variant') return null;
  const result = await client.query<VariantOfferRow>(
    `select v.id, v.name, v.public_label, v.description, v.price_amount::text,
            v.active, v.visibility, v.updated_at, v.is_default, i.kind,
            v.commercial_conditions as variant_commercial_conditions,
            i.name as item_name, i.description as item_description, i.currency, i.commercial_conditions, i.updated_at as item_updated_at
       from app.catalog_variants anchor
       join app.catalog_items i on i.tenant_id = anchor.tenant_id and i.id = anchor.item_id
       join app.catalog_variants v on v.tenant_id = i.tenant_id and v.item_id = i.id
      where anchor.tenant_id = $1 and anchor.id = $2 and i.active and i.visibility = 'public'
      order by v.price_amount asc nulls last, v.is_default desc`,
    [tenantId, ref.id],
  );
  const eligible = result.rows
    .map(row => ({ ...row, commercial_conditions: row.variant_commercial_conditions }))
    .filter(isVariantEligible);
  const anchor = eligible.find(row => row.id === ref.id);
  if (!anchor) return null;
  const item = {
    kind: anchor.kind, name: anchor.item_name, currency: anchor.currency,
    description: anchor.item_description,
    commercial_conditions: anchor.commercial_conditions, updated_at: anchor.item_updated_at,
  };
  if (variantOffer(item, anchor, anchor.is_default || Boolean(ref.revision)).offerRef !== encodeCatalogOfferRef(ref)) {
    return null;
  }
  // Public differences can change what was requested. Unknown prices cannot
  // establish a floor. Never pick an arbitrary variant in an unresolved tie.
  const first = eligible[0]!;
  if (eligible.some(row => row.price_amount === null ||
      publicVariantName(row) !== publicVariantName(anchor) ||
      (row.visibility === 'public' ? row.description : '') !==
      (anchor.visibility === 'public' ? anchor.description : ''))) return null;
  if (!first.is_default && eligible[1]?.price_amount === first.price_amount) return null;
  return variantOffer(item, first, true);
}

// Confirm a qualifier against an already identified default. Never search the
// catalog by a private term or return it to the commercial model.
export async function matchesInternalDefaultRepository(
  client: pg.PoolClient, tenantId: string, ref: CatalogOfferRef, qualifier: string,
): Promise<boolean> {
  if (ref.type !== 'variant' || !ref.revision) return false;
  const result = await client.query<{updated_at:Date; item_updated_at:Date}>(
    `select v.updated_at, i.updated_at as item_updated_at
       from app.catalog_variants v
       join app.catalog_items i on i.id=v.item_id and i.tenant_id=v.tenant_id
      where v.tenant_id=$1 and v.id=$2 and v.active and v.is_default
        and v.visibility='internal' and lower(btrim(v.name))=lower($3)
        and nullif(btrim(v.public_label),'') is not null and i.active and i.visibility='public'
        and not exists (
          select 1 from app.catalog_variants other
           where other.tenant_id=v.tenant_id and other.item_id=v.item_id and other.active
             and (other.visibility='public' or nullif(btrim(other.public_label),'') is not null)
             and (other.visibility='public' or btrim(other.public_label)<>btrim(v.public_label))
        )`,[tenantId,ref.id,qualifier]);
  const row = result.rows[0];
  return !!row && ref.revision === variantRevision(row.item_updated_at, row.updated_at);
}

export async function getEligibleOfferRepository(
  client: pg.PoolClient,
  tenantId: string,
  ref: CatalogOfferRef,
): Promise<CatalogOffer | null> {
  const selection = await getEligibleSelectionRepository(client, tenantId, ref);
  return selection?.offer ?? null;
}

/**
 * Términos internos que la salida pública no debe repetir para este tenant.
 * Se derivan de metadatos existentes; si el término también es una
 * denominación pública del mismo negocio, no se aplica un filtro ciego.
 */
export async function listProtectedTermsRepository(
  client: pg.PoolClient,
  tenantId: string,
): Promise<string[]> {
  const result = await client.query<{ term: string }>(
    `select distinct term from (
       select btrim(v.name) as term
         from app.catalog_variants v
        where v.tenant_id = $1::uuid
          and v.visibility = 'internal'
          and btrim(coalesce(v.name, '')) <> ''
          and not exists (
            select 1
              from app.catalog_variants pv
             where pv.tenant_id = v.tenant_id
               and pv.active = true
               and (pv.visibility = 'public' or btrim(coalesce(pv.public_label, '')) <> '')
               and lower(btrim(coalesce(nullif(btrim(pv.public_label), ''), pv.name))) = lower(btrim(v.name))
          )
          and not exists (
            select 1
              from app.catalog_items pi
             where pi.tenant_id = v.tenant_id
               and pi.active = true
               and pi.visibility = 'public'
               and lower(btrim(pi.name)) = lower(btrim(v.name))
          )
       union
       select btrim(i.name) as term
         from app.catalog_items i
        where i.tenant_id = $1::uuid
          and i.visibility = 'internal'
          and btrim(coalesce(i.name, '')) <> ''
          and not exists (
            select 1
              from app.catalog_items pi
             where pi.tenant_id = i.tenant_id
               and pi.active = true
               and pi.visibility = 'public'
               and lower(btrim(pi.name)) = lower(btrim(i.name))
          )
     ) protected
      order by term`,
    [tenantId],
  );
  return result.rows.map((row) => row.term).filter((term) => term.trim().length > 0);
}
