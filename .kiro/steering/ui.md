---
inclusion: fileMatch
fileMatchPattern: "packages/skeleton-key/src/ui/**"
---
# UI rules (kit)

- Domain-free: labels come from config (`MessageKey`). No domain words in code.
- Every user-facing string goes through typed i18n. Use `Intl.PluralRules`. Ukrainian needs one/few/many/other. A missing-key test covers en and uk.
- Branch on `capabilities`, never on adapter kind (D-19).
- Radix primitives. Full keyboard access, visible focus, WCAG AA in light and dark. Status is text plus icon, never colour alone.
- Never log file data, names or paths. Errors are codes only.
- Revoke blob URLs on close. Previews are never persisted.
- Every screen has empty, loading and error states.
- Pure logic lives in `.ts` files with tests, not in components.
- Follow `design.md` tokens. No hard-coded colours.
