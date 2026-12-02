# Storage manual checklist

Automation cannot drive the native folder picker, a sync client or a full disk. Run this checklist in a real browser before each deploy milestone. It is not part of `pnpm test`.

Use the dev-only Storage Playground (`packages/skeleton-key/playground/`). It shows result codes and counts only, never file names or paths. Use a throwaway folder with a few dummy files, never real documents.

For each item, fill in **Browser**, **Version** and **Date of last run** after running it. Leave them empty until then. Mark **Result** pass or fail, with the code observed if it differs.

## 1. Native folder picker (Chromium desktop)

### 1.1 Accept a folder
1. Click "Pick folder (read-write)" and choose a folder with a few files.
2. Expected: result `ok`, permission state `open`, capabilities show `write: direct`, `createFolders`, `addFiles`, `backups`, `reconnect` all true. A scan count appears.

| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |

### 1.2 Cancel the picker
1. Click "Pick folder (read-write)" and dismiss the dialog.
2. Expected: error `ABORTED`. Permission state returns to `idle`. Nothing is stored.

| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |

### 1.3 Blocked system folder
1. Click "Pick folder (read-write)" and choose a folder Chromium refuses (the home folder root, Documents root, Downloads root, or a system folder).
2. Expected: error `BLOCKED_FOLDER`. Permission state stays `idle`.
3. This verifies the inference in design.md that Chromium reports a refused folder as `NotAllowedError` or `SecurityError`. If a different error name or code appears, record it and update the error mapping.

| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |

## 2. Re-grant after a browser restart
1. Complete 1.1, then fully quit and restart the browser and reopen the playground.
2. Expected on load: the remembered folder is found, state is `needs-permission`, and **no permission prompt appears** until a click.
3. Click "Reconnect".
4. Expected: the browser prompts. Allow gives state `open`. Deny gives `PERMISSION_DENIED` and state `denied`.
5. Click "Forget folder". Expected: state `forgotten`, and the `skeleton-key` IndexedDB database holds no handle or preferences for the app.

| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |

## 3. Google Drive for desktop folder
1. Pick a folder inside a Google Drive for desktop mount (stream or mirror mode).
2. Expected: scan succeeds. Placeholder files (`*.gdoc`, `*.gsheet`, `~$*`) are not counted.
3. Save twice from the playground. Expected: `written` both times. `backups/` contains the previous content, with names matching `vault-YYYYMMDDTHHMMSSZ.json` and no colons.
4. Wait for the sync client to finish, then save again. Expected: no `CONFLICT` (see 5).
5. The Guide's cloud section (claim C31 in `.kiro/specs/folder-guide/design.md`) stays conservative, with no "tested with" wording for any product, until this table has a date and a browser.

| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |

## 4. External edit by a sync client (real change)
1. Open a folder and save once.
2. Outside the browser, change the content of `vault.json` (for example from another device on the same synced folder, or a text editor).
3. Save again in the playground.
4. Expected: `CONFLICT`. `vault.json` is unchanged by the app.
5. Click "Keep mine as a copy". Expected: a file appears in `conflicts/` named `vault-<timestamp>.json`, and the session reloads from disk.

| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |

## 5. Touch-only change
1. Open a folder and save once.
2. Outside the browser, change only the modification time of `vault.json` (`touch vault.json`), or let the sync client do so.
3. Save again.
4. Expected: `written`, never `CONFLICT`. The size or time differs but the SHA-256 matches the expected version.

| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |

## 6. Full disk
1. Use a small volume (a RAM disk or a size-limited disk image) and fill it until a few KB remain.
2. Pick a folder on it and save.
3. Expected: `QUOTA_EXCEEDED` (or `BACKUP_FAILED` or `WRITE_FAILED` if the backup step fails first). `vault.json` still holds its previous content, and a following save after freeing space succeeds with no `CONFLICT`.
4. Also try "Add test file" on the full volume. Expected: `QUOTA_EXCEEDED`, with no partial file left behind.

| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |

## 7. Firefox or Safari read-only open
1. Open the playground in Firefox or Safari.
2. Expected: the capability report shows no File System Access, and the read-only mode is chosen.
3. Click "Open folder (read-only)" and choose a folder.
4. Expected: scan succeeds. Capabilities show `write: download`, with `createFolders`, `addFiles`, `backups` and `reconnect` all false.
5. Save. Expected: outcome `downloaded` and a `vault.json` file is downloaded. "Create folders" and "Add test file" return `UNSUPPORTED`.

| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |

## 8. Moved or renamed folder
1. Open a folder and save once. Quit the browser, rename the top-level folder (or move it), and restart. Record what the remembered-folder state is (`needs-permission`, `denied` or an error) and whether Reconnect works.
2. Choose the renamed folder again. Expected: the vault opens from the same `<dataDir>/vault.json`, and documents stay linked (paths are relative).
3. Copy the whole folder elsewhere, once preserving modified times and once not, and open each copy. Expected: documents stay linked and the Unreviewed count does not grow.
| Browser | Version | Date of last run | Result |
|---|---|---|---|
| | | | |
Filling in 1.3, 3 and 8 is a human task and does not gate shipping. The result decides the final wording of claims C25 and C26 in the Guide.
## Known limitations

### Race between the conflict check and the write
`writeVault` checks `vault.json` for changes (the conflict check, step 2) and writes later (step 4). The File System Access API has no locks, so another process can change the file between the check and the write. That change is then overwritten, although the previous content is first copied to `backups/`, so it stays recoverable from there. The app does not handle this race. It is documented here and in the `writeVault` doc comment.

To observe it, edit `vault.json` externally at the moment a save is in flight. The outcome is not deterministic, so this is not a pass or fail item.

### Same-path creates are guarded in-process only
`addFile` is create-only. Within one tab, the app serialises creates for the same path, and a clash returns `ALREADY_EXISTS`, after which the session retries with the next unique name (up to 3 times). The API has no exclusive create, so a write to the same path by another process or another tab at the same instant cannot be excluded. The in-process guard does not cover it.
