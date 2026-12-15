import { z } from "zod";
import path from "path";
import fs from "fs";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, failFromError } from "../../response";
import { orgIdArg, BACKUP_MODES, BackupSummaryDto, BackupJobDto } from "./backup-schemas";

defineTool({
  name: "getWorkspaceBackups",
  description: `
    Use Case:
    1) Lists the backups of a workspace together with its automatic backup schedule and the current backup state.
    2) Use this to find a backupId for getWorkspaceBackupStatus, downloadWorkspaceBackup or restoreWorkspaceBackup, to see whether a backup can be downloaded, or to see whether a backup is running or failed.

    Important Notes:
    1) data.backups[] has backupId, createdDate, createdDateWithTime, isLatestBackup, version, backupMode (STRUCTURE_AND_DATA or STRUCTURE), isReadyToDownload and isFailed.
    2) data.isInstantBackupInProgress is true while an on-demand backup (initiateWorkspaceBackup) is running; data.isLastBackupFailed / lastBackupFailedTime report a failed backup.
    3) data.scheduleInfo is the automatic backup schedule (periodicUnit, calendarFreq, calendarTime, calendarDay, calendarDate, nextScheduleTime). It can only be read here; no tool changes it.
    4) The documentation does not describe retention or limits.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data: backup summary with backupEnabled, isInstantBackupInProgress, isLastBackupFailed, lastBackupFailedTime, scheduleInfo and backups[].
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    orgId: orgIdArg,
  },
  returns: BackupSummaryDto,
  handler: async ({ workspaceId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const summary = await workspaceInst.getBackups();
          const count = Array.isArray(summary?.backups) ? summary.backups.length : 0;
          return ok(summary, count === 0 ? "This workspace has no backups. Use initiateWorkspaceBackup to create one." : `Found ${count} backup(s). Use data.backups[].backupId with downloadWorkspaceBackup or restoreWorkspaceBackup.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the workspace backups");
    }
  },
});

defineTool({
  name: "initiateWorkspaceBackup",
  description: `
    Use Case:
    1) Starts an on-demand backup of a workspace. The backup runs in the background.
    2) Use this to take a snapshot before risky changes or before restoreWorkspaceBackup.

    Important Notes:
    1) The call returns immediately with data.backupId and status IN_PROGRESS. Track completion with getWorkspaceBackupStatus until status is SUCCESS (the only completed value shown in the documentation; the value for a failed backup is not documented, so also check isFailed in getWorkspaceBackups).
    2) backupMode: STRUCTURE_AND_DATA (default) backs up the structure and all row data; STRUCTURE backs up only the structure. The documentation's sample response returns STRUCTURE_AND_DATA even for a STRUCTURE request, so check data.backupMode in the status call.
    3) The documentation does not state limits on how often or how many backups can be taken, or how long they are kept.
    4) A STRUCTURE backup cannot later be restored as STRUCTURE_AND_DATA.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - backupMode (str | optional): STRUCTURE_AND_DATA (default) or STRUCTURE.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.backupId, data.backupMode, data.status.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace to back up"),
    backupMode: z.enum(BACKUP_MODES).optional().describe("Optional. STRUCTURE_AND_DATA (default: structure and all row data) or STRUCTURE (structure only)"),
    orgId: orgIdArg,
  },
  returns: BackupJobDto,
  handler: async ({ workspaceId, backupMode, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const job = await workspaceInst.initiateBackup(backupMode !== undefined ? { backupMode } : {});
          return ok(job, "Backup started in the background. Use data.backupId with getWorkspaceBackupStatus until status is SUCCESS.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while initiating the workspace backup");
    }
  },
});

defineTool({
  name: "getWorkspaceBackupStatus",
  description: `
    Use Case:
    1) Checks the status of one workspace backup, typically one started with initiateWorkspaceBackup.

    Important Notes:
    1) The documentation shows the values IN_PROGRESS (running) and SUCCESS (done) only. Failure values are not documented; getWorkspaceBackups shows isFailed per backup.
    2) Get backupId from initiateWorkspaceBackup (data.backupId) or getWorkspaceBackups.
    3) Poll with a pause between calls (for example every few seconds inside execute_code), not in a tight loop.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - backupId (str): The ID of the backup.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.backupId, data.status, data.backupMode.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    backupId: z.string().describe("The ID of the backup (from initiateWorkspaceBackup / getWorkspaceBackups)"),
    orgId: orgIdArg,
  },
  returns: BackupJobDto,
  handler: async ({ workspaceId, backupId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const status = await workspaceInst.getBackupStatus(backupId);
          return ok(status, `Backup '${backupId}' status: ${status?.status ?? "unknown"}.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the backup status");
    }
  },
});

defineTool({
  name: "downloadWorkspaceBackup",
  description: `
    Use Case:
    1) Downloads a workspace backup file and saves it on the server.
    2) Use this to keep an off-platform copy of a workspace backup.

    Important Notes:
    1) The file is saved in the 'backups' folder under the server's configured ALLOWED_FILE_ROOT directory; the tool returns its full path in data.filePath. ALLOWED_FILE_ROOT must be set.
    2) The backup should be ready: check isReadyToDownload in getWorkspaceBackups first (the documentation shows that flag only there).
    3) The file is a compressed archive (Zoho names it with a .wsbkp extension). A STRUCTURE_AND_DATA backup contains all the workspace's row data, so treat the file as sensitive and do not print or share its contents.
    4) The documentation does not state size limits or download expiry. Large backups may take a while.
    5) The call does not change anything in the workspace.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - backupId (str): The ID of the backup (from getWorkspaceBackups).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.filePath: absolute path of the downloaded backup file on the server.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    backupId: z.string().describe("The ID of the backup to download (from getWorkspaceBackups; isReadyToDownload should be true)"),
    orgId: orgIdArg,
  },
  returns: z.object({ filePath: z.string().describe("Absolute path of the downloaded backup file on the server") }),
  handler: async ({ workspaceId, backupId, orgId }) => {
    try {
      const allowedFileRoot = process.env.ALLOWED_FILE_ROOT;
      if (!allowedFileRoot) {
        throw new Error(
          "The ALLOWED_FILE_ROOT environment variable is not configured. " +
            "It is required for the downloadWorkspaceBackup tool to work properly. " +
            "Please set ALLOWED_FILE_ROOT to a writable directory."
        );
      }
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const dir = path.join(allowedFileRoot, "backups");
          fs.mkdirSync(dir, { recursive: true });
          const filePath = path.join(dir, `backup_${workspace}_${backupId}_${Date.now()}.wsbkp`);
          try {
            await workspaceInst.downloadBackup(backupId, filePath);
          } catch (err) {
            // Do not leave a partial or error-body file behind.
            try { fs.rmSync(filePath, { force: true }); } catch { /* ignore */ }
            throw err;
          }
          return ok({ filePath }, `Backup downloaded. File saved to: ${filePath}`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while downloading the workspace backup");
    }
  },
});
