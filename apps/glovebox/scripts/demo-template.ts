import { toRelPath } from '@skeleton-key/kit/core';
import type { RelPath } from '@skeleton-key/kit/core';
import type { DemoFileSpec, DemoTemplate } from '../../../scripts/demo-vault/types.ts';
export { MAX_DEMO_FILE_BYTES } from '../../../scripts/demo-vault/types.ts';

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

/**
 * Fictional car and flat. PDF, PNG and EML only (no HEIC). Every file carries the specimen watermark
 * (added by the shared generator). All dates are day offsets from `today`.
 */
export const demoTemplate: DemoTemplate = {
  members: [
    {
      id: 'm1',
      type: 'vehicle',
      displayName: 'Blue hatchback',
      color: 'blue',
      fields: { registration: 'AB00 XYZ', make: 'Specimen', model: 'Hatch' },
    },
    { id: 'm2', type: 'property', displayName: 'The flat', color: 'amber', fields: { addressLabel: 'Flat 0, Specimen Court' } },
  ],
  documents: [
    {
      id: 'd1',
      title: 'MOT certificate',
      category: 'mot',
      memberIds: ['m1'],
      issuedOffsetDays: -345,
      reviewed: true,
      tags: ['annual'],
      files: [file('01 MOT/mot-certificate.pdf', 'pdf', 40_000)],
    },
    {
      id: 'd2',
      title: 'Car insurance schedule',
      category: 'insurance',
      memberIds: ['m1'],
      issuedOffsetDays: -290,
      expiresOffsetDays: 75, // upcoming
      reviewed: true,
      tags: ['annual'],
      files: [file('02 Insurance/car-insurance-schedule.pdf', 'pdf', 40_000)],
    },
    {
      id: 'd3',
      title: 'Road tax reminder',
      category: 'road-tax',
      memberIds: ['m1'],
      issuedOffsetDays: -20,
      reviewed: true,
      tags: [],
      files: [file('03 Road tax/road-tax-reminder.png', 'png', 20_000)],
    },
    {
      id: 'd4',
      title: 'Service reminder email',
      category: 'servicing',
      memberIds: ['m1'],
      issuedOffsetDays: -15,
      reviewed: true,
      tags: ['email'],
      files: [file('04 Servicing/service-reminder.eml', 'eml', 2_000)],
    },
    {
      id: 'd5',
      title: 'Boiler warranty',
      category: 'warranty',
      memberIds: ['m2'],
      issuedOffsetDays: -700,
      reviewed: true,
      tags: [],
      files: [file('05 Warranties/boiler-warranty.pdf', 'pdf', 40_000)],
    },
    {
      id: 'd6',
      title: 'Gas safety record',
      category: 'boiler-gas',
      memberIds: ['m2'],
      issuedOffsetDays: -335,
      reviewed: true,
      tags: ['annual'],
      files: [file('06 Boiler & gas safety/gas-safety-record.png', 'png', 20_000)],
    },
    {
      id: 'd7',
      title: 'Tenancy agreement',
      category: 'tenancy-mortgage',
      memberIds: ['m2'],
      issuedOffsetDays: -400,
      reviewed: true,
      tags: [],
      files: [file('07 Tenancy & mortgage/tenancy-agreement.pdf', 'pdf', 40_000)],
    },
  ],
  dates: [
    { id: 'e1', kind: 'mot-due', offsetDays: 20, title: 'MOT due', memberIds: ['m1'], documentIds: ['d1'], recurrence: { every: 1, unit: 'year' } }, // due-soon, annual
    { id: 'e2', kind: 'service-due', offsetDays: -10, title: 'Service due', memberIds: ['m1'], documentIds: ['d4'] }, // overdue
    { id: 'e3', kind: 'road-tax-due', offsetDays: 150, title: 'Road tax due', memberIds: ['m1'], documentIds: ['d3'], recurrence: { every: 1, unit: 'year' } }, // upcoming, annual
    { id: 'e4', kind: 'boiler-service-due', offsetDays: -30, title: 'Boiler service', memberIds: ['m2'], documentIds: ['d6'], done: true, recurrence: { every: 1, unit: 'year' } }, // done
  ],
  unlinkedFiles: [file('04 Servicing/scan-0007.png', 'png', 20_000)],
};
