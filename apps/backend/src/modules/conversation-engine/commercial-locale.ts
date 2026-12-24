export const COMMERCIAL_LOCALE_RESOURCES_VERSION = 'a09.locale.v1';

export interface CommercialLocale {
  readonly tag: string;
  formatMoney(amount: number, currency: string): string;
  quoteSentence(offerName: string, price: string): string;
  lowerPriceAlternative(offerName: string, price: string): string;
  noInformedPrice(offerName: string): string;
  selectionFallback(offerName: string | null): string;
  preferenceFallback(preference: string | null): string;
  safeFallback(): string;
}

interface LocaleResource {
  quoteSentence(offerName: string, price: string): string;
  lowerPriceAlternative(offerName: string, price: string): string;
  noInformedPrice(offerName: string): string;
  selectionFallback(offerName: string | null): string;
  preferenceFallback(preference: string | null): string;
  safeFallback(): string;
}

// Recursos de localizacion versionados en codigo. El dominio no asume idioma
// ni moneda: el tag BCP-47 llega desde configuracion y Intl formatea el importe.
const RESOURCES: Readonly<Record<'es' | 'en', LocaleResource>> = {
  es: {
    quoteSentence: (offerName, price) => `${offerName} cuesta ${price}.`,
    lowerPriceAlternative: (offerName, price) =>
      `Si te resulta más cómodo, hay una opción de ${offerName} por ${price}.`,
    noInformedPrice: (offerName) => `${offerName} no tiene un precio informado.`,
    selectionFallback: (offerName) => offerName
      ? `De acuerdo, la opción ${offerName} quedó seleccionada.`
      : 'De acuerdo, tu selección quedó registrada.',
    preferenceFallback: (preference) => preference
      ? `De acuerdo, prefieres ${preference}.`
      : 'De acuerdo, tu preferencia quedó registrada.',
    safeFallback: () => 'No puedo confirmar esa información en este momento.',
  },
  en: {
    quoteSentence: (offerName, price) => `${offerName} costs ${price}.`,
    lowerPriceAlternative: (offerName, price) =>
      `If that helps, there is an option for ${offerName} at ${price}.`,
    noInformedPrice: (offerName) => `${offerName} does not have an informed price.`,
    selectionFallback: (offerName) => offerName
      ? `Alright, ${offerName} is now selected.`
      : 'Alright, your selection is recorded.',
    preferenceFallback: (preference) => preference
      ? `Alright, your preference is ${preference}.`
      : 'Alright, your preference is recorded.',
    safeFallback: () => 'I cannot confirm that information right now.',
  },
};

function canonicalLocaleTag(language: string): string {
  const raw = language.trim();
  if (!raw) return 'es';
  try {
    return Intl.getCanonicalLocales(raw)[0] ?? 'es';
  } catch {
    return 'es';
  }
}

function languageBase(tag: string): 'es' | 'en' {
  return tag.toLowerCase().startsWith('en') ? 'en' : 'es';
}

export function resolveCommercialLocale(language: string): CommercialLocale {
  const tag = canonicalLocaleTag(language);
  const resources = RESOURCES[languageBase(tag)];
  return {
    tag,
    formatMoney(amount, currency) {
      const integer = Number.isInteger(amount);
      try {
        return new Intl.NumberFormat(tag, {
          style: 'currency',
          currency,
          currencyDisplay: 'symbol',
          minimumFractionDigits: integer ? 0 : 2,
          maximumFractionDigits: 2,
        }).format(amount).replace(/[\u00a0\u202f]/g, ' ');
      } catch {
        return `${amount} ${currency}`;
      }
    },
    ...resources,
  };
}
