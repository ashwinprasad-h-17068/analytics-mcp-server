import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, failFromError } from "../../response";
import { orgIdArg, BACKUP_MODES, RestoreJobDto } from "./backup-schemas";

defineTool({
  name: "restoreWorkspaceBackup",
  description: `
    Use Case:
    1) Restores a workspace backup over the workspace it was taken from. The restore runs in the background.

    Important Notes:
    1) DESTRUCTIVE. Restoring OVERWRITES the workspace's current structure, and also its data when the restore mode is STRUCTURE_AND_DATA. The documentation does not say whether a restore can be undone. Before calling, ask the user to confirm the workspace, the backup (date / version from getWorkspaceBackups) and the restore mode, and consider taking a fresh backup first with initiateWorkspaceBackup.
    2) confirmRestore must be true; it is the explicit confirmation the API requires. Never set it without the user's go-ahead.
    3) restoreMode is optional and defaults to the backup's own mode. STRUCTURE restores only the structure (data is not overwritten). A STRUCTURE_AND_DATA backup can be restored as STRUCTURE, but a STRUCTURE backup cannot be restored as STRUCTURE_AND_DATA.
    4) The call returns immediately with data.restoreId and status IN_PROGRESS. Track completion with getWorkspaceRestoreStatus using data.restoreId.
    5) The documentation does not describe a target workspace option, limits, or who may restore.
    6) Get backupId from getWorkspaceBackups (use backups with isFailed false).

    Arguments:
    - workspaceId (str): The ID of the workspace to restore into.
    - backupId (str): The ID of the backup to restore.
    - confirmRestore (bool): Must be true.
    - restoreMode (str | optional): STRUCTURE_AND_DATA or STRUCTURE. Defaults to the backup's mode.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.restoreId, data.backupMode, data.status.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace to restore into (it is overwritten)"),
    backupId: z.string().describe("The ID of the backup to restore (from getWorkspaceBackups)"),
    confirmRestore: z.literal(true).describe("Must be true. Explicit confirmation that the workspace's current structure (and its data in STRUCTURE_AND_DATA mode) may be overwritten. Only pass true after the user confirmed"),
    restoreMode: z.enum(BACKUP_MODES).optional().describe("Optional. STRUCTURE_AND_DATA (overwrites structure and data) or STRUCTURE (structure only). Default: the backup's own mode. A STRUCTURE backup cannot be restored as STRUCTURE_AND_DATA"),
    orgId: orgIdArg,
  },
  returns: RestoreJobDto,
  handler: async ({ workspaceId, backupId, confirmRestore, restoreMode, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const restoreConfig: Record<string, unknown> = { confirmRestore };
          if (restoreMode !== undefined) restoreConfig.restoreMode = restoreMode;
          const job = await workspaceInst.restoreBackup(backupId, restoreConfig);
          return ok(job, "Restore started in the background and is overwriting the workspace. Use data.restoreId with getWorkspaceRestoreStatus to track completion.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while restoring the workspace backup");
    }
  },
});

defineTool({
  name: "getWorkspaceRestoreStatus",
  description: `
    Use Case:
    1) Checks the progress of a workspace restore started with restoreWorkspaceBackup.

    Important Notes:
    1) Use the restore reference ID from restoreWorkspaceBackup (data.restoreId).
    2) The documentation shows the values IN_PROGRESS and SUCCESS only. Failure values, progress and error details are not documented. If the status stays IN_PROGRESS for a long time, tell the user rather than restoring again.
    3) Poll with a pause between calls, not in a tight loop.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - restoreId (str): The restore reference ID.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.restoreId, data.status, data.backupMode.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    restoreId: z.string().describe("The restore reference ID (data.restoreId from restoreWorkspaceBackup)"),
    orgId: orgIdArg,
  },
  returns: RestoreJobDto,
  handler: async ({ workspaceId, restoreId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const status = await workspaceInst.getRestoreStatus(restoreId);
          return ok(status, `Restore '${restoreId}' status: ${status?.status ?? "unknown"}.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the restore status");
    }
  },
});
