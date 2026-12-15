# Backup and Restore — Backups

List backups, start a backup, check its status and download the file. `orgId` is optional on every tool (defaults to the configured organization).

---

## 1. List Backups

Returns the automatic backup schedule, the current backup state and the list of backups. Use it to find a `backupId` and to see whether a backup is ready to download.

**Arguments:** `workspaceId` (required).

**Returns (`data`):**
- `backupEnabled` (boolean): automatic backups on/off.
- `isInstantBackupInProgress` (boolean): an on-demand backup is running.
- `isLastBackupFailed` (boolean), `lastBackupFailedTime` (string, empty if none).
- `scheduleInfo`: `{ nextScheduleTime, periodicUnit, calendarFreq, calendarTime, calendarDay, calendarDate }` (e.g. weekly on MONDAY at `02:00`). Read-only here.
- `backups[]`: `{ backupId, createdDate, createdDateWithTime, isLatestBackup, version, backupMode, isReadyToDownload, isFailed }`.

```js
return await tools.getWorkspaceBackups({
    "workspaceId": "<workspace_id>"
})
```

Sample `data.backups` item:
```json
{
    "backupId": "466206000000318041",
    "createdDate": "01-Sep-2026",
    "createdDateWithTime": "01-Sep-2026 02:00:12 IST",
    "isLatestBackup": true,
    "version": 5,
    "backupMode": "STRUCTURE_AND_DATA",
    "isReadyToDownload": true,
    "isFailed": false
}
```

---

## 2. Start a Backup

Starts an on-demand backup in the background.

**Arguments:**
- `workspaceId` (required)
- `backupMode` (optional): `STRUCTURE_AND_DATA` (default; structure and all row data) or `STRUCTURE` (structure only).

**Important Notes:**
- Returns at once with `status: "IN_PROGRESS"`; poll `getWorkspaceBackupStatus` with `data.backupId`.
- The docs' sample response shows `STRUCTURE_AND_DATA` even for a `STRUCTURE` request; confirm the mode in the status call.
- The docs give no limits on backup frequency or count, and no retention period.

**Returns (`data`):** `{ backupId: string, backupMode: string, status: string }`.

```js
return await tools.initiateWorkspaceBackup({
    "workspaceId": "<workspace_id>",
    "backupMode": "STRUCTURE_AND_DATA"
})
```

---

## 3. Get Backup Status

**Arguments:** `workspaceId`, `backupId` (both required; `backupId` from `initiateWorkspaceBackup` or `getWorkspaceBackups`).

**Returns (`data`):** `{ backupId, status, backupMode }`. Documented `status` values: `IN_PROGRESS`, `SUCCESS`. A failure value is not documented: check `isFailed` in `getWorkspaceBackups` as well.

```js
return await tools.getWorkspaceBackupStatus({
    "workspaceId": "<workspace_id>",
    "backupId": "<backup_id>"
})
```

**Example** — back up and wait for completion (pause between checks):

```js
const workspaceId = "466206000000060001";
const { data: { backupId } } = await tools.initiateWorkspaceBackup({ workspaceId });
let status = "IN_PROGRESS";
for (let i = 0; i < 20 && status === "IN_PROGRESS"; i++) {
    await new Promise(r => setTimeout(r, 5000));
    ({ data: { status } } = await tools.getWorkspaceBackupStatus({ workspaceId, backupId }));
}
return { backupId, status };
```

If `status` is still `IN_PROGRESS` after the loop, report that to the user and check again later.

---

## 4. Download a Backup

Downloads the backup file and saves it on the server, under the `backups` folder of the server's configured file directory (`ALLOWED_FILE_ROOT` must be set). Does not change the workspace.

**Arguments:** `workspaceId`, `backupId` (both required). Check `isReadyToDownload` in `getWorkspaceBackups` first.

**Important Notes:**
- The file is a compressed archive (named by Zoho with a `.wsbkp` extension). A `STRUCTURE_AND_DATA` backup holds all the workspace's data: treat the file as sensitive.
- The docs give no size limit or expiry.

**Returns (`data`):** `{ filePath: string }`: where the file was saved.

```js
return await tools.downloadWorkspaceBackup({
    "workspaceId": "<workspace_id>",
    "backupId": "<backup_id>"
})
```
