import { defineApp } from '@skeleton-key/kit/core';
import type { AppConfig, CategoryDef, DateKindConfig, FolderTemplate, MemberTypeConfig } from '@skeleton-key/kit/core';
import en from './locales/en.json';
import uk from './locales/uk.json';

const person: MemberTypeConfig = {
  id: 'person', label: 'c.person', plural: 'c.person.plural', icon: 'user',
  fields: [{ id: 'nationality', label: 'c.field.nationality', kind: 'text' }],
};
const pet: MemberTypeConfig = {
  id: 'pet', label: 'c.pet', plural: 'c.pet.plural', icon: 'paw-print',
  fields: [
    { id: 'species', label: 'c.field.species', kind: 'select', options: ['dog', 'cat', 'ferret'] },
    { id: 'microchip', label: 'c.field.microchip', kind: 'text' },
    { id: 'microchipDate', label: 'c.field.microchipDate', kind: 'date' },
    { id: 'dateOfBirth', label: 'c.field.dateOfBirth', kind: 'date' },
  ],
};

const personCategories: CategoryDef[] = [
  { id: 'identity', label: 'c.identity', icon: 'id-card', folderAliases: ['01 Identity'], memberTypes: ['person'] },
  { id: 'visas-permits', label: 'c.visasPermits', icon: 'stamp', folderAliases: ['02 Visas & permits'], memberTypes: ['person'] },
  { id: 'applications', label: 'c.applications', icon: 'file-text', folderAliases: ['03 Applications'], memberTypes: ['person'] },
  { id: 'correspondence', label: 'c.correspondence', icon: 'mail', folderAliases: ['04 Correspondence'], memberTypes: ['person'] },
  { id: 'evidence', label: 'c.evidence', icon: 'folder-open', folderAliases: ['05 Evidence'], memberTypes: ['person'] },
  { id: 'other', label: 'c.other', icon: 'more-horizontal', folderAliases: ['07 Other'] },
];
const petCategories: CategoryDef[] = [
  { id: 'pet-microchip', label: 'c.petMicrochip', icon: 'scan-line', folderAliases: ['06 Pets'], uploadFolder: '06 Pets', memberTypes: ['pet'] },
  { id: 'pet-rabies-vaccination', label: 'c.petRabiesVaccination', icon: 'syringe', folderAliases: [], uploadFolder: '06 Pets', memberTypes: ['pet'] },
  { id: 'pet-rabies-blood-test', label: 'c.petRabiesBloodTest', icon: 'test-tube', folderAliases: [], uploadFolder: '06 Pets', memberTypes: ['pet'] },
  { id: 'pet-tapeworm', label: 'c.petTapeworm', icon: 'pill', folderAliases: [], uploadFolder: '06 Pets', memberTypes: ['pet'] },
  { id: 'pet-travel-document', label: 'c.petTravelDocument', icon: 'file-check', folderAliases: [], uploadFolder: '06 Pets', memberTypes: ['pet'] },
  { id: 'pet-travel-declaration', label: 'c.petTravelDeclaration', icon: 'clipboard-check', folderAliases: [], uploadFolder: '06 Pets', memberTypes: ['pet'] },
  { id: 'pet-licence-quarantine', label: 'c.petLicenceQuarantine', icon: 'shield', folderAliases: [], uploadFolder: '06 Pets', memberTypes: ['pet'] },
  { id: 'pet-exemption', label: 'c.petExemption', icon: 'badge-check', folderAliases: [], uploadFolder: '06 Pets', memberTypes: ['pet'] },
];

const ukUkraineSchemes: FolderTemplate = {
  id: 'uk-ukraine-schemes', label: 'c.template.ukUkraine',
  folders: ['01 Identity', '02 Visas & permits', '03 Applications', '04 Correspondence', '05 Evidence', '06 Pets', '07 Other'],
  disclaimer: 'c.template.disclaimer', officialLink: 'https://www.gov.uk/browse/visas-immigration',
};

const genericDateKinds: DateKindConfig[] = [
  { id: 'expiry', label: 'c.kind.expiry', defaultLeadDays: 60 },
  { id: 'application', label: 'c.kind.application', defaultLeadDays: 30 },
  { id: 'appointment', label: 'c.kind.appointment', defaultLeadDays: 7 },
  { id: 'decision', label: 'c.kind.decision', defaultLeadDays: 14 },
  { id: 'renewal-window', label: 'c.kind.renewalWindow', defaultLeadDays: 30 },
  { id: 'custom', label: 'c.kind.custom', defaultLeadDays: 14 },
];

const B = 'https://www.gov.uk/bring-pet-to-great-britain';
const stale = 'c.stale.ukraine';
const petDateKinds: DateKindConfig[] = [
  {
    id: 'rabies-booster-due', label: 'c.kind.rabiesBoosterDue', memberTypes: ['pet'],
    defaultLeadDays: 30, recurringByDefault: true,
    officialNote: 'c.note.rabiesBoosterDue', officialLink: `${B}/rabies-vaccination-and-boosters`, officialStaleNote: stale,
  },
  {
    id: 'health-certificate-issued', label: 'c.kind.healthCertificateIssued', memberTypes: ['pet'],
    defaultLeadDays: 7, officialNote: 'c.note.healthCertificateIssued',
    officialLink: `${B}/great-britain-pet-health-certificate`, officialStaleNote: stale,
  },
  {
    id: 'ahc-return-by', label: 'c.kind.ahcReturnBy', memberTypes: ['pet'],
    defaultLeadDays: 14, officialNote: 'c.note.ahcReturnBy',
    officialLink: `${B}/animal-health-certificate-ahc`, officialStaleNote: stale,
  },
  {
    id: 'tapeworm-treatment', label: 'c.kind.tapewormTreatment', memberTypes: ['pet'],
    defaultLeadDays: 2, officialNote: 'c.note.tapewormTreatment',
    officialLink: `${B}/tapeworm-treatment-dogs`, officialStaleNote: stale,
  },
  {
    id: 'blood-test-sample', label: 'c.kind.bloodTestSample', memberTypes: ['pet'],
    defaultLeadDays: 7, officialNote: 'c.note.bloodTestSample',
    officialLink: `${B}/rabies-blood-tests`, officialStaleNote: stale,
    followUp: { label: 'c.followUp.bloodTestSample', afterMonths: 3 },
  },
];

export const openImmiConfig: AppConfig = defineApp({
  id: 'openimmi', name: 'OpenImmi', tagline: 'c.tagline', dataDir: '_openimmi',
  demoVault: 'demo-vault/manifest.json',
  // The hackathon repository. Only a config value: it changes when the app moves to its own repository.
  repositoryUrl: 'https://github.com/igorbnd/skeleton-key',
  news: { defaultCountry: 'GB', sources: 'config/news-sources.json' },
  memberTypes: [person, pet],
  categories: [...personCategories, ...petCategories],
  dateKinds: [...genericDateKinds, ...petDateKinds],
  documentFields: [{ id: 'number', label: 'c.field.number', kind: 'text' }],
  folderTemplates: [ukUkraineSchemes],
  // Empty on purpose: the kit applies `theme` as inline root styles, which would beat the dark
  // overrides in theme.css. Light and dark values both live in theme.css.
  theme: {},
  locales: { en, uk },
});
