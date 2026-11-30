// Dev-only harness entry. Later tasks mount <SkeletonKeyApp /> here; for now it opens a session on the seeded adapter.
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { IsoDate } from '../src/core';
import { openSession } from '../src/storage';
import { harnessConfig, seededAdapter } from './fixture';

function todayIso(): IsoDate {
  const d = new Date();
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}` as IsoDate;
}

function Harness() {
  const [summary, setSummary] = useState('Opening seeded vault…');
  useEffect(() => {
    void (async () => {
      const today = todayIso();
      let n = 0;
      const opened = await openSession(seededAdapter(today), harnessConfig, {
        today,
        now: () => Date.now(),
        nextId: () => `h${++n}`,
      });
      setSummary(
        opened.ok
          ? `Session open: ${opened.value.vault.documents.length} documents, ${opened.value.vault.dates.length} dates`
          : `Session error: ${opened.error}`,
      );
    })();
  }, []);
  return <p role="status">{summary}</p>;
}

const root = document.getElementById('root');
if (root) createRoot(root).render(<StrictMode><Harness /></StrictMode>);
