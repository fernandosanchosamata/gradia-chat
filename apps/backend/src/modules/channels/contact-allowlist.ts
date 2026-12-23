import type { AllowedChannelContact } from '../../config/config.js';

export type ContactAllowlistChecker = (
  tenantId: string,
  accountId: string,
  contactKey: string,
  phone?: string | null,
) => boolean;

function phoneDigits(value: string): string | null {
  const digits = value.replace(/[^0-9]/g, '');
  if (digits.length < 8 || digits.length > 15) return null;
  return `+${digits}`;
}

export function createContactAllowlist(
  entries: readonly AllowedChannelContact[],
): ContactAllowlistChecker {
  return (tenantId, accountId, contactKey, phone) => {
    const keyPhone = phoneDigits(contactKey);
    const eventPhone = phone ? phoneDigits(phone) : null;
    return entries.some((entry) => {
      if (entry.tenantId !== tenantId || entry.accountId !== accountId) return false;
      if (entry.contactKey === contactKey) return true;
      const entryPhone = phoneDigits(entry.contactKey);
      if (entryPhone && eventPhone && entryPhone === eventPhone) return true;
      return keyPhone !== null && keyPhone === eventPhone;
    });
  };
}
