import type { AllowedChannelContact } from '../../config/config.js';

export type ContactAllowlistChecker = (
  tenantId: string,
  accountId: string,
  contactKey: string,
) => boolean;

export function createContactAllowlist(
  entries: readonly AllowedChannelContact[],
): ContactAllowlistChecker {
  const keys = new Set(entries.map((entry) => `${entry.tenantId}|${entry.accountId}|${entry.contactKey}`));
  return (tenantId, accountId, contactKey) => keys.has(`${tenantId}|${accountId}|${contactKey}`);
}
