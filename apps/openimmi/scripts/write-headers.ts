import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runWriteHeaders } from '../../../scripts/write-headers';

// Thin wrapper over the shared generator. Writes public/_headers for this app.
export { buildHeaders } from '../../../scripts/write-headers';

const isMain = process.argv[1] !== undefined && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) void runWriteHeaders(join(dirname(fileURLToPath(import.meta.url)), '..'));
