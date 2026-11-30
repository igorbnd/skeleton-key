import { err, ok, type AppConfig, type Result } from '../../core';
import { categoriesForSelection } from './category-intersection';

export type AddPlanErrorCode = 'NO_MEMBER_SELECTED' | 'NO_CATEGORY' | 'NO_FILES' | 'CATEGORY_NOT_ALLOWED' | 'TITLE_REQUIRED';
export interface AddPlan {
  documentCount: number;
}
export interface AddPlanInput {
  memberIds: readonly string[];
  /** Resolved member type ids of the selected members. */
  memberTypes?: readonly string[];
  category: string | '';
  title: string;
  files: readonly { name: string }[];
  mode: 'one-document' | 'separate';
}

/** Validates the add dialog in a fixed order: members, category, category allowed, files, title (Req 15.6–15.11). */
export function buildAddPlan(config: AppConfig, input: AddPlanInput): Result<AddPlan, { code: AddPlanErrorCode }> {
  if (config.memberTypes.length > 0 && input.memberIds.length === 0) return err({ code: 'NO_MEMBER_SELECTED' });
  if (input.category === '') return err({ code: 'NO_CATEGORY' });
  const allowed = categoriesForSelection(config, input.memberTypes ?? []);
  if (!allowed.some((c) => c.id === input.category)) return err({ code: 'CATEGORY_NOT_ALLOWED' });
  if (input.files.length === 0) return err({ code: 'NO_FILES' });
  if (input.title.trim() === '') return err({ code: 'TITLE_REQUIRED' });
  return ok({ documentCount: input.mode === 'one-document' ? 1 : input.files.length });
}
