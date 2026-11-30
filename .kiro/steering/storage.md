---
inclusion: fileMatch
fileMatchPattern: "packages/skeleton-key/src/{storage,platform}/**"
---
# Storage and platform rules

Details: #[[file:planning/architecture.md]] §3.
- **D-18 errors as values:** adapters return `Result<T, StorageError>` for expected failures. Throw only on programmer bugs. Errors never carry paths or file names.
- **D-19 capabilities, not kind:** branch on `capabilities`, never on `adapter.kind`.
- **D-20 `dataDir` from config:** layout `<dataDir>/vault.json`, `<dataDir>/backups/vault-YYYYMMDDTHHMMSSZ.json`, `<dataDir>/conflicts/vault-<timestamp>.json`. No colons in file names. The kit never hard-codes an app name.
- **D-21 permission state machine:** `idle → picking → open`; `idle → remembered → open | needs-permission`; `needs-permission → open | denied`; any → `forgotten`; `open → needs-permission` on `PERMISSION_*`. `requestPermission` and `showDirectoryPicker` only run inside a user gesture. Never call `reconnect()` on load.
- **D-22 create-only `addFile`:** `ALREADY_EXISTS` if anything is at the path. No delete or overwrite API for user files exists. `addDocuments` writes files first, then saves the vault.
- **D-5 conflicts:** if lastModified or size differ, hash. Same hash means touch-only, continue. Different hash means `CONFLICT`. Backup before write. If backup fails, return `BACKUP_FAILED` and do not write.
- IndexedDB holds only handles and preferences.
- Saves are serialised in a queue. Paths are built only through `toRelPath` (NFC, no `..`).
