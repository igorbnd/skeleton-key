---
inclusion: always
---
# Privacy rules

- Only same-origin requests: static assets, `/api/news`, `/api/where`. CSP `connect-src 'self'` stays.
- No third-party scripts, fonts, CDNs, analytics or error reporting. Fonts and icons are self-hosted.
- Never log file names, paths, titles, dates or any vault metadata. Errors carry codes only (never paths or names). Error codes map to i18n messages.
- Document numbers are masked by default (`FX••••56`), reveal on click.
- Every new dependency is justified, and checked for network calls (no phone-home, no remote fonts or telemetry).
- Preview blob URLs are revoked on close. Previews are never written to disk.
- IndexedDB holds only the directory handle and preferences, never documents, metadata or paths.
- Worker observability stays off. `/api/where` is never logged or stored.
- Threat model: #[[file:planning/architecture.md]] §9. Use the `privacy-auditor` agent on diffs.
