---
inclusion: fileMatch
fileMatchPattern: "packages/skeleton-key/src/core/**"
---
# Dates in core

- Calendar dates are ISO `YYYY-MM-DD` strings with no time or timezone (D-8: compared as dates).
- Use integer day arithmetic (days-from-civil and civil-from-days). Never use `Date` for calendar math.
- `today` is always a parameter. Core never calls `Date.now()` or `new Date()` without arguments.
- Month-end clamping: 31 Jan + 1 month = 28 or 29 Feb, and never skips a period.
- Recurrence is anchor-based: the nth occurrence is computed from the original anchor (31 Jan, 28/29 Feb, 31 Mar), not from the previous clamped result.
- Define edge days of `statusOf`: date equals today, and date equals today plus lead days.
- Derived dates are not stored (D-9): `deriveDates` adds `exp:<docId>` deterministically.
- Core is pure: no DOM, no I/O, no `Math.random`. Functions return `Result` for expected failures.
