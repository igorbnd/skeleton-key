// The architecture §2 CSP plus the one hash exception from Deviation 1 (react-remove-scroll's static stylesheet).
// Pinned by scripts/check-style-hash.ts.
export const STYLE_HASH = 'sha256-nzTgYzXYDNe6BAHiiI7NNlfK8n/auuOAhh2t92YvuXo=';

export function buildCsp(styleHash: string = STYLE_HASH, dev = false): string {
  const directives = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self'",
    `style-src-elem 'self' '${styleHash}'`,
    "img-src 'self' blob: data:",
    "media-src 'self' blob:",
    "frame-src 'self' blob:",
    "object-src 'none'",
    "connect-src 'self'",
    "worker-src 'self'",
    "manifest-src 'self'",
    "font-src 'self'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
  ];
  // Dev only (enforced policy): the Vite client and React refresh need a websocket and an inline preamble.
  if (dev) {
    directives[1] = "script-src 'self' 'wasm-unsafe-eval' 'unsafe-inline'";
    directives[3] = `style-src-elem 'self' 'unsafe-inline'`;
    directives[8] = "connect-src 'self' ws://127.0.0.1:* ws://localhost:*";
  }
  return directives.join('; ');
}
