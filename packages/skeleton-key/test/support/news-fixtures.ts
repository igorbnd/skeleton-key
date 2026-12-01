import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const DIR = join(__dirname, '..', 'fixtures', 'news');

/** Read a recorded news fixture (created in task 2.2). Throws if the file is missing. */
export function loadNewsFixture(name: string): string {
  if (name.includes('..') || name.includes('/') || name.includes('\\')) throw new Error('FIXTURE_NAME_INVALID');
  return readFileSync(join(DIR, name), 'utf8');
}

export function loadNewsFixtureJson(name: string): unknown {
  return JSON.parse(loadNewsFixture(name)) as unknown;
}
