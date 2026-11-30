import { err, ok, type Result, type Vault } from '../../core';

export type MemberRemovalError = { code: 'MEMBER_IN_USE'; documentCount: number; dateCount: number };

/**
 * Removes a member only when no document or date names it (Req 18.5-18.7, ui-P52).
 * Otherwise returns MEMBER_IN_USE with the counts; the input vault is never mutated.
 */
export function removeMember(vault: Vault, memberId: string): Result<Vault, MemberRemovalError> {
  const documentCount = vault.documents.filter((d) => d.memberIds.includes(memberId)).length;
  const dateCount = vault.dates.filter((d) => d.memberIds.includes(memberId)).length;
  if (documentCount > 0 || dateCount > 0) {
    return err({ code: 'MEMBER_IN_USE', documentCount, dateCount });
  }
  return ok({ ...vault, members: vault.members.filter((m) => m.id !== memberId) });
}
