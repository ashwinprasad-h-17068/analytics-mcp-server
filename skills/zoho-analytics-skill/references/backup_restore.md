# Workspace Backup and Restore

A **backup** is a snapshot of a workspace. It is either `STRUCTURE_AND_DATA` (structure and all row data, the default) or `STRUCTURE` (structure only). Workspaces can also have an automatic backup schedule. A **restore** puts a backup back into the workspace it came from. Use these tools to take a snapshot before risky changes, keep an off-platform copy, or roll a workspace back.

## Sub-areas

### 1. Backups
List backups and the backup schedule, start an on-demand backup, check its status, download a backup file. Tools: `getWorkspaceBackups`, `initiateWorkspaceBackup`, `getWorkspaceBackupStatus`, `downloadWorkspaceBackup`.

→ Load [backup_restore_backup.md](./backup_restore_backup.md) for tool usage.

### 2. Restore
Restore a backup over the workspace and track the restore. **Destructive.** Tools: `restoreWorkspaceBackup`, `getWorkspaceRestoreStatus`.

→ Load [backup_restore_restore.md](./backup_restore_restore.md) for tool usage.

## When to load what

| If you need to: | Load: |
|---|---|
| See existing backups, back up now, check a backup, download a backup | backup |
| Roll a workspace back to a backup | restore (and backup, to find the backup id) |

## Typical workflows

**Back up now:** `initiateWorkspaceBackup` → `getWorkspaceBackupStatus` until `status` is `SUCCESS` → (optional) `downloadWorkspaceBackup`.

**Roll back:** `getWorkspaceBackups` (pick the backup) → confirm with the user → (recommended) `initiateWorkspaceBackup` to snapshot the current state → `restoreWorkspaceBackup` → `getWorkspaceRestoreStatus` until `SUCCESS`.

## Things to know
- Backups and restores run in the **background**: the starting call only returns an id and `IN_PROGRESS`. Poll the status tool (with a pause between calls) to see completion.
- **Restoring overwrites the workspace's current structure, and its data in `STRUCTURE_AND_DATA` mode.** Never restore without the user's explicit confirmation of the workspace, backup and mode.
- A `STRUCTURE` backup cannot be restored as `STRUCTURE_AND_DATA`.
- The docs show only the statuses `IN_PROGRESS` and `SUCCESS`; they document no failure status, error details, limits, retention or restore target other than the same workspace. The automatic backup schedule can be read but not changed with these tools.
- Backup files can contain all of a workspace's data: do not print or share them.
- Every tool takes an optional `orgId` (defaults to the configured organization); it is omitted in the reference files.
