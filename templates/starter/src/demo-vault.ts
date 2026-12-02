// A small static demo vault. No dates that age, so it needs no generator.
// scripts/write-demo-vault.ts writes these files into public/demo-vault/ at build time.
export const WELCOME_PATH = '01 General/welcome.txt';
export const WELCOME_TEXT = 'SPECIMEN, NOT A REAL DOCUMENT.\nThis sample file shows how a document looks in the library.\n';
const FIXED_MODIFIED = 1764496800000;
export interface DemoVaultInput {
  id: string;
  name: string;
  dataDir: string;
  folderTemplateId: string;
}
export function demoVaultFiles(input: DemoVaultInput): { path: string; content: string }[] {
  const size = new TextEncoder().encode(WELCOME_TEXT).length;
  const vault = {
    schemaVersion: 1,
    app: input.id,
    vault: { id: 'demo-vault', name: input.name, createdAt: '2026-01-01T00:00:00Z', template: input.folderTemplateId },
    members: [{ id: 'm1', type: 'item', displayName: 'Sample item', color: 'blue', fields: {} }],
    documents: [
      {
        id: 'd1',
        files: [
          {
            path: WELCOME_PATH,
            fingerprint: { name: 'welcome.txt', size, lastModified: FIXED_MODIFIED },
            status: 'linked',
          },
        ],
        reviewed: true,
        title: 'Welcome note',
        category: 'general',
        memberIds: ['m1'],
        tags: [],
        notes: '',
        fields: {},
      },
    ],
    dates: [],
    settings: { discreetCalendarTitles: true },
  };
  const vaultPath = `${input.dataDir}/vault.json`;
  return [
    { path: WELCOME_PATH, content: WELCOME_TEXT },
    { path: vaultPath, content: `${JSON.stringify(vault, null, 2)}\n` },
    {
      path: 'manifest.json',
      content: `${JSON.stringify({ files: [{ path: WELCOME_PATH }, { path: vaultPath }] }, null, 2)}\n`,
    },
  ];
}
