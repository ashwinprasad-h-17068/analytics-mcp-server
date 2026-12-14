import { z } from "zod";

export const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

/** The documentation lists exactly these two modes. */
export const BACKUP_MODES = ["STRUCTURE_AND_DATA", "STRUCTURE"] as const;

export const BackupDto = z
  .looseObject({
    backupId: z.string().describe("Backup ID"),
    createdDate: z.string().nullish().describe('Creation date, e.g. "01-Sep-2026"'),
    createdDateWithTime: z.string().nullish().describe('Creation date and time with time zone, e.g. "01-Sep-2026 02:00:12 IST"'),
    isLatestBackup: z.boolean().nullish(),
    version: z.number().nullish().describe("Backup version number"),
    backupMode: z.string().nullish().describe("STRUCTURE_AND_DATA or STRUCTURE"),
    isReadyToDownload: z.boolean().nullish().describe("true when the backup can be downloaded"),
    isFailed: z.boolean().nullish().describe("true when this backup failed"),
  })
  .meta({ id: "WorkspaceBackup", description: "A backup of a workspace" });

export const BackupScheduleDto = z
  .looseObject({
    nextScheduleTime: z.string().nullish().describe('Next scheduled backup, "YYYY-MM-DD HH:MM:SS"'),
    periodicUnit: z.string().nullish().describe('e.g. "WEEK" (other values are not documented)'),
    calendarFreq: z.string().nullish().describe("Repeat every N periodic units, as a string"),
    calendarTime: z.string().nullish().describe('Time of day, "HH:MM"'),
    calendarDay: z.string().nullish().describe('Day of week, e.g. "MONDAY"'),
    calendarDate: z.string().nullish().describe("Day of month (empty when not used)"),
  })
  .meta({ id: "WorkspaceBackupSchedule", description: "The automatic backup schedule of a workspace" });

export const BackupSummaryDto = z
  .looseObject({
    backupEnabled: z.boolean().nullish().describe("Whether automatic backups are enabled"),
    isInstantBackupInProgress: z.boolean().nullish().describe("true while an on-demand backup is running"),
    isLastBackupFailed: z.boolean().nullish(),
    lastBackupFailedTime: z.string().nullish().describe("Empty string when the last backup did not fail"),
    scheduleInfo: BackupScheduleDto.nullish(),
    backups: z.array(BackupDto).nullish().describe("Existing backups"),
  })
  .meta({ id: "WorkspaceBackupSummary", description: "Backup schedule and the list of backups of a workspace" });

export const BackupJobDto = z
  .looseObject({
    backupId: z.string(),
    backupMode: z.string().nullish(),
    status: z.string().nullish().describe('Documented values: "IN_PROGRESS", "SUCCESS". The value for a failed backup is not documented'),
  })
  .meta({ id: "WorkspaceBackupJob", description: "Status of a workspace backup" });

export const RestoreJobDto = z
  .looseObject({
    restoreId: z.string().describe("Restore reference ID"),
    backupMode: z.string().nullish(),
    status: z.string().nullish().describe('Documented values: "IN_PROGRESS", "SUCCESS". The value for a failed restore is not documented'),
  })
  .meta({ id: "WorkspaceRestoreJob", description: "Status of a workspace restore" });
