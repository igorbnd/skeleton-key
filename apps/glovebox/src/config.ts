import { defineApp } from '@skeleton-key/kit/core';
import type { AppConfig } from '@skeleton-key/kit/core';
import en from './locales/en.json';
import uk from './locales/uk.json';

export const gloveboxConfig: AppConfig = defineApp({
  id: 'glovebox',
  name: 'Glovebox',
  dataDir: '_glovebox',
  news: null,
  memberTypes: [
    {
      id: 'vehicle', label: 'c.vehicle', plural: 'c.vehicle.plural', icon: 'car',
      fields: [
        { id: 'registration', label: 'c.field.registration', kind: 'text' },
        { id: 'make', label: 'c.field.make', kind: 'text' },
        { id: 'model', label: 'c.field.model', kind: 'text' },
      ],
    },
    {
      id: 'property', label: 'c.property', plural: 'c.property.plural', icon: 'home',
      fields: [{ id: 'addressLabel', label: 'c.field.addressLabel', kind: 'text' }],
    },
  ],
  categories: [
    { id: 'mot', label: 'c.mot', icon: 'clipboard-check', folderAliases: ['01 MOT'], memberTypes: ['vehicle'] },
    { id: 'insurance', label: 'c.insurance', icon: 'shield', folderAliases: ['02 Insurance'] },
    { id: 'road-tax', label: 'c.roadTax', icon: 'receipt', folderAliases: ['03 Road tax'], memberTypes: ['vehicle'] },
    { id: 'servicing', label: 'c.servicing', icon: 'wrench', folderAliases: ['04 Servicing'], memberTypes: ['vehicle'] },
    { id: 'warranty', label: 'c.warranty', icon: 'file-text', folderAliases: ['05 Warranties'] },
    { id: 'boiler-gas', label: 'c.boilerGas', icon: 'flame', folderAliases: ['06 Boiler & gas safety'], memberTypes: ['property'] },
    { id: 'tenancy-mortgage', label: 'c.tenancyMortgage', icon: 'key', folderAliases: ['07 Tenancy & mortgage'], memberTypes: ['property'] },
  ],
  dateKinds: [
    { id: 'mot-due', label: 'c.dateKind.motDue', defaultLeadDays: 30, recurringByDefault: true, memberTypes: ['vehicle'] },
    { id: 'insurance-renewal', label: 'c.dateKind.insuranceRenewal', defaultLeadDays: 21, recurringByDefault: true },
    { id: 'road-tax-due', label: 'c.dateKind.roadTaxDue', defaultLeadDays: 21, recurringByDefault: true, memberTypes: ['vehicle'] },
    { id: 'service-due', label: 'c.dateKind.serviceDue', defaultLeadDays: 14, recurringByDefault: true, memberTypes: ['vehicle'] },
    { id: 'warranty-end', label: 'c.dateKind.warrantyEnd', defaultLeadDays: 30, recurringByDefault: true },
    { id: 'boiler-service-due', label: 'c.dateKind.boilerServiceDue', defaultLeadDays: 14, recurringByDefault: true, memberTypes: ['property'] },
  ],
  documentFields: [],
  folderTemplates: [
    {
      id: 'car-and-home', label: 'c.template.carAndHome',
      folders: ['01 MOT', '02 Insurance', '03 Road tax', '04 Servicing', '05 Warranties', '06 Boiler & gas safety', '07 Tenancy & mortgage'],
    },
  ],
  demoVault: 'demo-vault/manifest.json',
  // The hackathon repository. Only a config value: it changes when the app moves to its own repository.
  repositoryUrl: 'https://github.com/igorbnd/skeleton-key',
  // Empty on purpose: colours live in theme.css (light and dark), see apps/openimmi.
  theme: {},
  locales: { en, uk },
});
