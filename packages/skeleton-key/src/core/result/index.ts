export type Result<T, E> = { ok: true; value: T } | { ok: false; error: E };

export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });

export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });

/**
 * Error shape shared by all core modules. Carries only a code and an optional
 * JSON Pointer (RFC 6901); never values, names, paths or titles.
 */
export interface CoreError<Code extends string> {
  code: Code;
  pointer?: string;
}
