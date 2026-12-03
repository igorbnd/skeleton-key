// Pure logic of the member form (Req 18.2 to 18.4). Codes only; nothing here logs.
import type { AppConfig, FieldDef, Member, MemberTypeConfig, Vault } from '../../core';
import type { UiErrorCode } from '../errors';

/** Colours a member can take. Each has a `--sk-color-member-<name>` token and a `ui.memberColor.<name>` label. */
export const MEMBER_COLORS = ['amber', 'teal', 'rose', 'blue', 'green', 'violet', 'slate'] as const;
export type MemberColor = (typeof MEMBER_COLORS)[number];

/** The palette colour for a stored value; an unknown stored value shows as the neutral `slate`. */
export function resolveMemberColor(value: string): MemberColor {
  return (MEMBER_COLORS as readonly string[]).includes(value) ? (value as MemberColor) : 'slate';
}

export interface MemberDraft {
  type: string;
  displayName: string;
  color: string;
  /** Text of every field input, by field id. `''` means not set. */
  fields: Record<string, string>;
}

export type MemberErrors = Partial<Record<'displayName', UiErrorCode>>;

export function memberTypeOf(config: AppConfig, id: string): MemberTypeConfig | undefined {
  return config.memberTypes.find((t) => t.id === id);
}

/** A colour not yet used by the vault's members, else the first, so new members differ at a glance. */
export function suggestColor(vault: Vault): MemberColor {
  const used = new Set(vault.members.map((m) => m.color));
  return MEMBER_COLORS.find((c) => !used.has(c)) ?? MEMBER_COLORS[0];
}

export function emptyMemberDraft(config: AppConfig, vault: Vault, type?: string): MemberDraft {
  return {
    type: type ?? config.memberTypes[0]?.id ?? '',
    displayName: '',
    color: suggestColor(vault),
    fields: {},
  };
}

const fieldText = (v: unknown): string =>
  typeof v === 'string' ? v : typeof v === 'number' && Number.isFinite(v) ? String(v) : '';

export function draftFromMember(m: Member): MemberDraft {
  const fields: Record<string, string> = {};
  for (const [k, v] of Object.entries(m.fields)) fields[k] = fieldText(v);
  return { type: m.type, displayName: m.displayName, color: m.color, fields };
}

export function withType(draft: MemberDraft, type: string): MemberDraft {
  return type === draft.type ? draft : { ...draft, type, fields: {} };
}

export function validateMemberDraft(draft: MemberDraft): MemberErrors {
  return draft.displayName.trim() === '' ? { displayName: 'MEMBER_NAME_REQUIRED' } : {};
}

export const hasMemberErrors = (e: MemberErrors): boolean => Object.keys(e).length > 0;

function storedValue(def: FieldDef, text: string): string | number | undefined {
  const v = text.trim();
  if (v === '') return undefined;
  if (def.kind === 'number') {
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  }
  if (def.kind === 'select') return def.options?.includes(v) === true ? v : undefined;
  return v;
}

/** Builds the stored member. Only fields the type defines are kept; empty ones are left out. */
export function memberFromDraft(draft: MemberDraft, config: AppConfig, id: string): Member {
  const defs = memberTypeOf(config, draft.type)?.fields ?? [];
  const fields: Record<string, unknown> = {};
  for (const def of defs) {
    const value = storedValue(def, draft.fields[def.id] ?? '');
    if (value !== undefined) fields[def.id] = value;
  }
  return { id, type: draft.type, displayName: draft.displayName.trim(), color: draft.color, fields };
}

export interface QuickMemberInput {
  /** A configured member type id. Any other value falls back to the first configured type. */
  type: string;
  displayName: string;
}

/**
 * Adds a new member from the short form in the Add documents dialog: a type and a name only.
 * The colour is the first one the vault does not use yet, and no type fields are set.
 * The input vault is not changed. Returns `MEMBER_NAME_REQUIRED` for a blank name.
 */
export function addQuickMember(
  vault: Vault,
  config: AppConfig,
  input: QuickMemberInput,
  id: string,
): { ok: true; value: { vault: Vault; member: Member } } | { ok: false; error: UiErrorCode } {
  const type = memberTypeOf(config, input.type)?.id ?? config.memberTypes[0]?.id ?? input.type;
  const draft: MemberDraft = { ...emptyMemberDraft(config, vault, type), displayName: input.displayName };
  const errors = validateMemberDraft(draft);
  if (errors.displayName !== undefined) return { ok: false, error: errors.displayName };
  const member = memberFromDraft(draft, config, id);
  return { ok: true, value: { vault: upsertMember(vault, member), member } };
}

/** Adds the member, or replaces the one with the same id in place. The input vault is not changed. */
export function upsertMember(vault: Vault, member: Member): Vault {
  const exists = vault.members.some((m) => m.id === member.id);
  return {
    ...vault,
    members: exists ? vault.members.map((m) => (m.id === member.id ? member : m)) : [...vault.members, member],
  };
}
