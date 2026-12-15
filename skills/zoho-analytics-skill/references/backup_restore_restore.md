# Backup and Restore — Restore

Restore a backup over the workspace and track it. Find the `backupId` with `getWorkspaceBackups` (see the Backups reference that the parent file points to). `orgId` is optional on both tools (defaults to the configured organization).

> **Destructive.** A restore **overwrites the workspace's current structure, and also its data when the restore mode is `STRUCTURE_AND_DATA`.** The docs do not say whether a restore can be undone. Always confirm the workspace, the backup (date and version) and the mode with the user first, and consider taking a fresh backup of the current state before restoring.

---

## 1. Restore a Backup

Starts a restore in the background.

**Arguments:**
- `workspaceId` (required): The workspace to restore into (the one the backup was taken from; the docs show no target-workspace option).
- `backupId` (required): From `getWorkspaceBackups` (pick one with `isFailed: false`).
- `confirmRestore` (required): Must be `true`. This is the explicit confirmation the API requires; only pass it after the user said to go ahead.
- `restoreMode` (optional): `STRUCTURE_AND_DATA` (overwrites structure **and data**) or `STRUCTURE` (structure only, data is not overwritten). Default: the backup's own mode.

**Important Notes:**
- A `STRUCTURE_AND_DATA` backup can be restored as `STRUCTURE`. A `STRUCTURE` backup **cannot** be restored as `STRUCTURE_AND_DATA`.
- Returns at once with `status: "IN_PROGRESS"`; the restore keeps running in the background. Track it with `getWorkspaceRestoreStatus` using `data.restoreId`.
- The docs do not state who may restore, limits, or what happens to work done in the workspace after the backup was taken (it is overwritten).

**Returns (`data`):** `{ restoreId: string, backupMode: string, status: string }`.

```js
return await tools.restoreWorkspaceBackup({
    "workspaceId": "<workspace_id>",
    "backupId": "<backup_id>",
    "confirmRestore": true,
    "restoreMode": "STRUCTURE_AND_DATA"
})
```

**Example** — restore only the structure of a backup (after the user confirmed):

```js
return await tools.restoreWorkspaceBackup({
    "workspaceId": "466206000000060001",
    "backupId": "466206000000318041",
    "confirmRestore": true,
    "restoreMode": "STRUCTURE"
})
```

---

## 2. Get Restore Status

**Arguments:**
- `workspaceId` (required)
- `restoreId` (required): The restore reference ID, `data.restoreId` from `restoreWorkspaceBackup`.

**Returns (`data`):** `{ restoreId, status, backupMode }`. Documented `status` values: `IN_PROGRESS`, `SUCCESS`. No failure status, progress or error details are documented. If it stays `IN_PROGRESS` for a long time, tell the user; do not start another restore.

```js
return await tools.getWorkspaceRestoreStatus({
    "workspaceId": "<workspace_id>",
    "restoreId": "<restore_id>"
})
```

---

## Common Workflow: Roll back after the user confirmed

```js
const workspaceId = "466206000000060001";
const backupId = "466206000000318041";
// 1. Snapshot the current state first (recommended)
const { data: safety } = await tools.initiateWorkspaceBackup({ workspaceId });
// 2. Wait for the snapshot, then restore
let s = "IN_PROGRESS";
for (let i = 0; i < 20 && s === "IN_PROGRESS"; i++) {
    await new Promise(r => setTimeout(r, 5000));
    ({ data: { status: s } } = await tools.getWorkspaceBackupStatus({ workspaceId, backupId: safety.backupId }));
}
if (s !== "SUCCESS") return { stopped: "safety backup not finished", status: s };
const { data: { restoreId } } = await tools.restoreWorkspaceBackup({ workspaceId, backupId, confirmRestore: true });
return { safetyBackupId: safety.backupId, restoreId };
```

Then poll `getWorkspaceRestoreStatus` for `restoreId` until `SUCCESS`.
