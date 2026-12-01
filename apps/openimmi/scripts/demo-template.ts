import { toRelPath } from '@skeleton-key/kit/core';
import type { RelPath } from '@skeleton-key/kit/core';

/** One specimen file. The template says which files exist, not their pixel content. */
export interface DemoFileSpec {
  path: RelPath;
  kind: 'heic' | 'pdf' | 'png' | 'eml';
  label?: string;
  sizeBytesTarget: number; // <= 1 MiB (Req 10.10)
}
export interface DemoDocumentSpec {
  id: string;
  files: DemoFileSpec[];
  title: string;
  category: string;
  memberIds: string[];
  issuedOffsetDays?: number;
  expiresOffsetDays?: number;
  reviewed: boolean;
  tags: string[];
}
export interface DemoDateSpec {
  id: string;
  kind: string;
  offsetDays: number;
  title: string;
  memberIds: string[];
  documentIds: string[];
  leadDays?: number;
  recurrence?: { every: number; unit: 'month' | 'year' };
  done?: boolean;
}
export interface DemoTemplate {
  members: {
    id: string;
    type: 'person' | 'pet';
    displayName: string;
    color: string;
    fields: Record<string, string>;
  }[];
  documents: DemoDocumentSpec[];
  dates: DemoDateSpec[];
  unlinkedFiles: DemoFileSpec[];
}

export const MAX_DEMO_FILE_BYTES = 1024 * 1024;

function rel(path: string): RelPath {
  const r = toRelPath(path);
  if (!r.ok) throw new Error('INVALID_TEMPLATE');
  return r.value;
}
function file(path: string, kind: DemoFileSpec['kind'], sizeBytesTarget: number, label?: string): DemoFileSpec {
  return label === undefined
    ? { path: rel(path), kind, sizeBytesTarget }
    : { path: rel(path), kind, label, sizeBytesTarget };
}

/** Fictional household: first names only. All dates are day offsets from `today`. */
export const demoTemplate: DemoTemplate = {
  members: [
    { id: 'm1', type: 'person', displayName: 'Olena', color: 'amber', fields: { nationality: 'UA' } },
    { id: 'm2', type: 'person', displayName: 'Mykola', color: 'blue', fields: { nationality: 'UA' } },
    { id: 'm3', type: 'person', displayName: 'Sofiia', color: 'green', fields: { nationality: 'UA' } },
    { id: 'm4', type: 'pet', displayName: 'Bublyk', color: 'teal', fields: { species: 'dog', microchip: '000000000000000' } },
  ],
  documents: [
    {
      id: 'd1',
      title: 'Passport',
      category: 'identity',
      memberIds: ['m1'],
      issuedOffsetDays: -1200,
      expiresOffsetDays: 40, // inside the 60-day expiry lead window: due-soon
      reviewed: true,
      tags: ['original'],
      files: [
        file('01 Identity/olena-passport-front.heic', 'heic', 120_000, 'front'),
        file('01 Identity/olena-passport-back.heic', 'heic', 120_000, 'back'),
      ],
    },
    {
      id: 'd2',
      title: 'Residence permit letter',
      category: 'visas-permits',
      memberIds: ['m2'],
      issuedOffsetDays: -90,
      reviewed: true, // no expiry date (Req 10.4)
      tags: ['scan'],
      files: [file('02 Visas & permits/mykola-permit-letter.pdf', 'pdf', 60_000)],
    },
    {
      id: 'd3',
      title: 'Application acknowledgement',
      category: 'correspondence',
      memberIds: ['m2'],
      issuedOffsetDays: -45,
      reviewed: true,
      tags: ['email'],
      files: [file('04 Correspondence/mykola-application-acknowledgement.eml', 'eml', 2_000)],
    },
    {
      id: 'd4',
      title: 'School enrolment photo',
      category: 'evidence',
      memberIds: ['m3'],
      reviewed: true,
      tags: [],
      files: [file('05 Evidence/sofiia-school-enrolment.png', 'png', 20_000)],
    },
    {
      id: 'd5',
      title: 'Microchip scan',
      category: 'pet-microchip',
      memberIds: ['m4'],
      reviewed: true,
      tags: [],
      files: [file('06 Pets/bublyk-microchip-scan.png', 'png', 20_000)],
    },
    {
      id: 'd6',
      title: 'Rabies vaccination record',
      category: 'pet-rabies-vaccination',
      memberIds: ['m4'],
      issuedOffsetDays: -245,
      reviewed: true,
      tags: ['vet'],
      files: [file('06 Pets/bublyk-rabies-vaccination.png', 'png', 20_000)],
    },
  ],
  dates: [
    { id: 'e1', kind: 'decision', offsetDays: -12, title: 'Application decision expected', memberIds: ['m2'], documentIds: ['d3'], leadDays: 14 }, // overdue
    { id: 'e2', kind: 'appointment', offsetDays: 21, title: 'Biometrics appointment', memberIds: ['m3'], documentIds: [], leadDays: 7 }, // upcoming
    { id: 'e3', kind: 'rabies-booster-due', offsetDays: 120, title: 'Rabies booster', memberIds: ['m4'], documentIds: ['d6'], leadDays: 30, recurrence: { every: 12, unit: 'month' } }, // upcoming, recurring
    { id: 'e4', kind: 'health-certificate-issued', offsetDays: -60, title: 'Health certificate issued', memberIds: ['m4'], documentIds: [], done: true }, // done
  ],
  unlinkedFiles: [file('01 Identity/scan-0042.png', 'png', 20_000)],
};
