import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, idResult } from "../../dtos";
import {
  ALERT_CONFIG_KEYS,
  CHANNEL_KEYS,
  ScheduleDetailsSchema,
  AlertRuleSchema,
  EmailChannelSchema,
  InAppNotificationChannelSchema,
  ChatWebhookChannelSchema,
  WebhookChannelSchema,
  alertConfigFields,
} from "./alert-schemas";

// ---- DTOs ----

const AlertSummaryDto = z
  .looseObject({
    id: z.string().describe("Alert id, use as alertId in the other alert tools"),
    name: z.string().nullish(),
    viewId: z.string().nullish(),
    viewName: z.string().nullish(),
    enabled: z.boolean().nullish().describe("false when the alert is paused"),
    createdTime: z.string().nullish().describe("ISO-8601 with offset"),
    createdBy: z.string().nullish().describe("Email of the creator"),
    createdByName: z.string().nullish(),
    lastModifiedTime: z.string().nullish(),
    lastModifiedBy: z.string().nullish(),
    lastModifiedByName: z.string().nullish(),
    lastAlertSentTime: z.string().nullish(),
    lastRunTime: z.string().nullish(),
    lastRunStatus: z.string().nullish().describe("e.g. 'Condition met'"),
    nextScheduleTime: z.string().nullish(),
  })
  .meta({ id: "AlertSummary", description: "An alert configured on a view" });

const WorkflowRefSchema = z.looseObject({
  id: z.string().describe("Existing workflow mapping id (digits only). name/enabled are ignored if sent"),
});

const ActionFlowRefSchema = z.looseObject({
  actionConfigId: z.string().describe("Existing action-config id (convert numbers returned by getAlertConfiguration to strings)"),
  actionConfigName: z.string().optional().describe("Max 50 chars; used when the mapping is re-created"),
  connectionId: z.string().optional().describe("Used when the mapping is re-created"),
});

const AlertConfigDto = z
  .looseObject({
    alertName: z.string().nullish(),
    summaryType: z.string().nullish(),
    isAnomaly: z.boolean().nullish(),
    conditionExpression: z.string().nullish(),
    notifyOnChange: z.boolean().nullish(),
    scheduleDetails: ScheduleDetailsSchema.nullish(),
    email: EmailChannelSchema.nullish(),
    notification: InAppNotificationChannelSchema.nullish(),
    slack: ChatWebhookChannelSchema.nullish(),
    msteams: ChatWebhookChannelSchema.nullish(),
    webhook: WebhookChannelSchema.nullish(),
    workflows: z.array(z.looseObject({ id: z.string(), name: z.string().nullish(), enabled: z.boolean().nullish() })).nullish(),
    actionsByFlow: z.array(z.looseObject({ actionConfigId: z.union([z.string(), z.number()]).nullish() })).nullish(),
    rules: z.array(AlertRuleSchema).nullish(),
  })
  .meta({ id: "AlertConfig", description: "Full configuration of an alert; the same shape createAlert/updateAlert accept" });

const AlertEventDto = z
  .looseObject({
    alertTime: z.string().describe("Epoch milliseconds as a string"),
    status: z.string().describe("triggered, notTriggered or error"),
    message: z.string().nullish().describe("error events only"),
    errorCode: z.string().nullish().describe("error events only, e.g. INCOMPATIBLE_DATE_VALUE"),
  })
  .meta({ id: "AlertEvent", description: "One evaluation of an alert" });

const AlertMetadataColumnDto = z.looseObject({
  viewColumnIndex: z.string().describe("Use as rules[].viewColumnIndex / rowAxis / columnAxis"),
  axis: z.string().nullish(),
  axisType: z.string().nullish(),
  axisDisplayName: z.string().nullish().describe("Column display name"),
  operation: z.string().nullish().describe("Aggregation applied, e.g. GROUPBY, SUM"),
  dataType: z.string().nullish(),
  viewId: z.string().nullish(),
  formulaId: z.string().nullish(),
  thresholds: z.array(z.string()).optional().describe("Threshold ids usable with rule type 'threshold', e.g. T1"),
  allowedOperators: z.array(z.string()).optional().describe("Operators valid for rules on this column"),
  allowedRuleTypes: z.array(z.string()).optional().describe("constant, column and/or threshold"),
});

const AlertMetadataDto = z
  .looseObject({
    viewType: z.string().nullish().describe("e.g. AnalysisView"),
    viewColumns: z.array(AlertMetadataColumnDto).optional(),
    anomalies: z
      .array(z.looseObject({ viewColumnIndex: z.string().nullish(), anomalyName: z.string().nullish() }))
      .optional()
      .describe("Anomalies defined on the (chart) view; usable as rules[].anomaly.name"),
    allowedAnomalyOperators: z.array(z.string()).optional().describe("e.g. sinceLastAlert"),
  })
  .meta({ id: "AlertViewMetadata", description: "What a view offers for building alert rules" });

// ---- Helpers ----

/** Builds the CONFIG object from the provided args, dropping undefined values. */
function buildAlertConfig(args: Record<string, any>, extraKeys: string[] = []): Record<string, any> {
  const out: Record<string, any> = {};
  for (const key of [...ALERT_CONFIG_KEYS, ...extraKeys]) {
    if (args[key] !== undefined && args[key] !== null) out[key] = args[key];
  }
  return out;
}

/** Returns a validation problem for the config, or null if it looks fine. */
function validateAlertConfig(cfg: Record<string, any>): { message: string; path: string } | null {
  if (!CHANNEL_KEYS.some((k) => cfg[k] !== undefined)) {
    return {
      message: "At least one notification channel is required: email, notification, slack, msteams or webhook.",
      path: "email",
    };
  }
  if (cfg.rules.length > 1 && !cfg.conditionExpression) {
    return {
      message: "conditionExpression is required when there is more than one rule, e.g. '(1 AND 2)'.",
      path: "conditionExpression",
    };
  }
  return null;
}

const orgIdArg = z.string().optional().describe("The ID of the organization. Defaults to config.ORGID if not provided");

// ---- Tool Registrations ----

defineTool({
  name: "getViewMetadataForAlert",
  description: `
    Use Case:
    1) Returns what a view offers for building alert rules: the columns (with their viewColumnIndex), the operators and rule types each column allows, thresholds, and anomalies.
    2) Call this BEFORE createAlert (and when editing rules in updateAlert) to get valid viewColumnIndex values and operators.

    Important Notes:
    1) viewColumns[].viewColumnIndex is the value to put in rules[].viewColumnIndex, rowAxis or columnAxis.
    2) A rule's operator must be in that column's allowedOperators and its type in allowedRuleTypes.
    3) Alerts can be created on chart, pivot and summary views (not on plain tables).

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewId (str): The ID of the report view.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - viewType, viewColumns[], anomalies[], allowedAnomalyOperators[].
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the view"),
    viewId: z.string().describe("The ID of the report view the alert would monitor"),
    orgId: orgIdArg,
  },
  returns: AlertMetadataDto,
  handler: async ({ workspaceId, viewId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const viewInst = ac.getViewInstance(org_id, workspace, viewId);
          const metadata = await viewInst.getAlertMetadata();
          return ok(
            metadata as z.infer<typeof AlertMetadataDto>,
            "Use data.viewColumns[].viewColumnIndex with allowedOperators / allowedRuleTypes to build rules for createAlert."
          );
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the alert metadata of the view");
    }
  },
});

defineTool({
  name: "createAlert",
  description: `
    Use Case:
    1) Creates a data alert on a report view. The alert is evaluated on the schedule you give; when its rules are met, it notifies through the configured channels.
    2) Use this to watch a metric (e.g. sales below target, a queue spike) without checking the report manually.

    Important Notes:
    1) Call getViewMetadataForAlert first to get viewColumnIndex values and each column's allowedOperators / allowedRuleTypes.
    2) At least one channel is required: email, notification, slack, msteams or webhook. A channel with no recipient is not saved.
    3) rules: 1-10 conditions, numbered from 1. With more than one rule, conditionExpression is required, e.g. "(1 AND 2) OR 3".
    4) scheduleDetails depends on calendarFrequency: hourly -> interval (1,2,3,4,6,12), no hour/minute; daily -> hour+minute; weekly -> weekDays+hour+minute;
       monthly -> (monthDays) or (weekOfMonth+dayOfWeek) +hour+minute; yearly -> months + (one monthDays) or (weekOfMonth+dayOfWeek) + hour+minute.
       minute must be a multiple of 5. Fields not valid for a frequency are rejected.
    5) Workflows / actions cannot be attached on creation; attach them later with updateAlert.
    6) alertName must be unique within the view.

    Arguments:
    - workspaceId (str), viewId (str): where the alert is created.
    - alertName (str), scheduleDetails (object), rules (array): required.
    - email / notification / slack / msteams / webhook (object | optional): channels (at least one).
    - conditionExpression, summaryType, rowAxis, columnAxis, notifyOnChange, validateSystemTags (optional).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.alertId of the created alert.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the view"),
    viewId: z.string().describe("The ID of the chart / pivot / summary view to monitor"),
    ...alertConfigFields,
    orgId: orgIdArg,
  },
  returns: idResult("alertId", "ID of the created alert"),
  handler: async ({ workspaceId, viewId, orgId, ...alertArgs }) => {
    try {
      const alertConfig = buildAlertConfig(alertArgs);
      const problem = validateAlertConfig(alertConfig);
      if (problem) return fail(problem);

      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const viewInst = ac.getViewInstance(org_id, workspace, viewId);
          const alertId = await viewInst.createAlert(alertConfig);
          return ok(
            { alertId: String(alertId) },
            `Alert '${alertConfig.alertName}' created. Use data.alertId with runAlert, getAlertConfiguration, updateAlert, changeAlertStatus or deleteAlerts.`
          );
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while creating the alert");
    }
  },
});

defineTool({
  name: "getAlertsInView",
  description: `
    Use Case:
    1) Lists the data alerts configured on a report view, with their enabled state and last run details.
    2) Use this to find alert ids before getAlertConfiguration, updateAlert, changeAlertStatus, runAlert, getAlertEvents or deleteAlerts.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - viewId (str): The ID of the view.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.alerts (array; id, name, enabled, lastRunTime, lastRunStatus, nextScheduleTime, ...) and data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the view"),
    viewId: z.string().describe("The ID of the view whose alerts are listed"),
    orgId: orgIdArg,
  },
  returns: z.object({ alerts: z.array(AlertSummaryDto), count: z.number().describe("Number of alerts returned") }),
  handler: async ({ workspaceId, viewId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const viewInst = ac.getViewInstance(org_id, workspace, viewId);
          const alerts = (await viewInst.getAlerts()) || [];
          if (alerts.length === 0) return ok({ alerts: [], count: 0 }, "No alerts found on this view.");
          return ok({ alerts, count: alerts.length }, `Found ${alerts.length} alert(s). Use data.alerts[].id as alertId.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the alerts of the view");
    }
  },
});

defineTool({
  name: "getAlertConfiguration",
  description: `
    Use Case:
    1) Returns the full configuration of an alert: schedule, rules, condition expression and every notification channel.
    2) Use this to inspect an alert, and as the starting point for updateAlert (read, modify, send back the complete config).

    Important Notes:
    1) Channel webhook params/headers are returned decrypted.
    2) workflows / actionsByFlow list the automations attached to the alert; actionConfigId and connectionId come back as numbers (convert to strings for updateAlert).

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - alertId (str): The ID of the alert (from getAlertsInView).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - The alert configuration object.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the alert"),
    alertId: z.string().describe("The ID of the alert (from getAlertsInView)"),
    orgId: orgIdArg,
  },
  returns: AlertConfigDto,
  handler: async ({ workspaceId, alertId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const alertConfig = await workspaceInst.getAlertConfiguration(alertId);
          return ok(alertConfig as z.infer<typeof AlertConfigDto>, `Configuration of alert '${alertId}'.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the alert configuration");
    }
  },
});

defineTool({
  name: "updateAlert",
  description: `
    Use Case:
    1) Updates an existing alert (rename, change schedule, rules, recipients, channels, attached workflows).
    2) The submitted configuration REPLACES the whole alert configuration.

    Important Notes:
    1) Always: call getAlertConfiguration first, change what you need, and send back the COMPLETE configuration.
    2) Anything omitted is removed: channels (email, notification, slack, msteams, webhook), workflows, actionsByFlow; notifyOnChange resets to false.
    3) alertName, scheduleDetails and rules are required even if unchanged. rules must be the complete list.
    4) workflows / actionsByFlow can only keep EXISTING mappings (copy them from getAlertConfiguration; convert actionConfigId/connectionId to strings). New mappings cannot be created here.
    5) Same schedule / rule / channel rules as createAlert; use getViewMetadataForAlert for valid viewColumnIndex and operators.
    6) At least one channel is required.

    Arguments:
    - workspaceId (str), alertId (str): the alert to update.
    - alertName, scheduleDetails, rules (required) and the other configuration fields as in createAlert.
    - workflows (array | optional): [{id}] existing workflow mappings to keep.
    - actionsByFlow (array | optional): [{actionConfigId, actionConfigName?, connectionId?}] existing action mappings to keep.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - A success message (data is null).
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the alert"),
    alertId: z.string().describe("The ID of the alert to update (from getAlertsInView)"),
    ...alertConfigFields,
    workflows: z.array(WorkflowRefSchema).optional().describe("Existing workflow mappings to keep; omitted ones are removed"),
    actionsByFlow: z.array(ActionFlowRefSchema).optional().describe("Existing action mappings to keep; omitted ones are removed"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, alertId, orgId, ...alertArgs }) => {
    try {
      const alertConfig = buildAlertConfig(alertArgs, ["workflows", "actionsByFlow"]);
      const problem = validateAlertConfig(alertConfig);
      if (problem) return fail(problem);

      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.updateAlert(alertId, alertConfig);
          return ok(null, `Alert '${alertId}' updated successfully.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while updating the alert");
    }
  },
});

defineTool({
  name: "changeAlertStatus",
  description: `
    Use Case:
    1) Enables or pauses one or more alerts.
    2) Use this to temporarily stop an alert instead of deleting it.

    Important Notes:
    1) One status is applied to all alerts in the call; to enable some and pause others, make two calls.
    2) A paused alert does not run on its schedule but can still be run with runAlert.
    3) All alerts must belong to the workspace. Up to 1000 ids per call.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - alertIds (array of str): Alert ids (from getAlertsInView).
    - enabled (boolean): true to enable, false to pause.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - A success message (data is null).
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the alerts"),
    alertIds: z.array(z.string()).min(1).max(1000).describe("IDs of the alerts to enable or pause"),
    enabled: z.boolean().describe("true to enable the alerts, false to pause them"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, alertIds, enabled, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.changeAlertStatus(alertIds, enabled);
          return ok(null, `${alertIds.length} alert(s) ${enabled ? "enabled" : "paused"} successfully.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while changing the alert status");
    }
  },
});

defineTool({
  name: "runAlert",
  description: `
    Use Case:
    1) Runs an alert right now instead of waiting for its schedule: evaluates its rules against the latest data.
    2) Use this to test a new alert or to force a check. If the rules are met, notifications go out on ALL configured channels.

    Important Notes:
    1) The call only queues the evaluation; use getAlertEvents to see whether it triggered, did not trigger, or errored.
    2) Works for paused alerts too.
    3) validateSystemTags (default true): when the alert attaches the report from a view with a restricted Data Warning tag, the run is refused; pass false to skip that check.
    4) This can send real notifications to recipients.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - alertId (str): The ID of the alert.
    - validateSystemTags (boolean | optional): Default true.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - A success message (data is null).
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the alert"),
    alertId: z.string().describe("The ID of the alert to run"),
    validateSystemTags: z
      .boolean()
      .optional()
      .describe("Optional. Default true. Set false to skip the Data Warning tag check when the alert attaches the report"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, alertId, validateSystemTags, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const runConfig: Record<string, any> = {};
          if (validateSystemTags !== undefined) runConfig.validateSystemTags = validateSystemTags;
          await workspaceInst.runAlert(alertId, runConfig);
          return ok(null, `Alert '${alertId}' run queued. Use getAlertEvents to see the outcome.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while running the alert");
    }
  },
});

defineTool({
  name: "getAlertEvents",
  description: `
    Use Case:
    1) Returns the run history of an alert: when it was evaluated and whether it triggered, did not trigger, or errored.
    2) Use this to confirm a runAlert, to see how often an alert fired, or to find why it errored.

    Important Notes:
    1) Events are kept for 45 days (including today). Default window: from 44 days ago to the end of today.
    2) Events are in ASCENDING time order, so the latest event is the last entry of the last page (follow pageDetails.hasNextPage).
    3) Dates are in the user's profile time zone. Formats: yyyy-MM-dd HH:mm:ss or yyyy-MM-dd (fromDate -> 00:00:00, toDate -> 23:59:59).
    4) status values: triggered (rules matched, notifications sent), notTriggered (rules did not match), error (evaluation failed; message and errorCode are set).
    5) alertTime is epoch milliseconds.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - alertId (str): The ID of the alert.
    - fromDate (str | optional), toDate (str | optional): window; toDate >= fromDate.
    - status (array | optional): 1-3 distinct values of triggered | notTriggered | error. Default all.
    - pageNo (int | optional): 1-100000, default 1.
    - recordsPerPage (int | optional): 1-100, default 100.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.alertEvents[] and data.pageDetails {pageNo, recordsPerPage, hasNextPage}.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the alert"),
    alertId: z.string().describe("The ID of the alert"),
    fromDate: z.string().optional().describe("Optional. yyyy-MM-dd HH:mm:ss or yyyy-MM-dd. Default: 44 days ago"),
    toDate: z.string().optional().describe("Optional. yyyy-MM-dd HH:mm:ss or yyyy-MM-dd; must be >= fromDate. Default: end of today"),
    status: z
      .array(z.enum(["triggered", "notTriggered", "error"]))
      .min(1)
      .max(3)
      .optional()
      .describe("Optional. Outcomes to include (distinct values). Default all"),
    pageNo: z.number().int().min(1).max(100000).optional().describe("Optional. Page number, default 1"),
    recordsPerPage: z.number().int().min(1).max(100).optional().describe("Optional. 1-100, default 100"),
    orgId: orgIdArg,
  },
  returns: z.object({
    alertEvents: z.array(AlertEventDto),
    pageDetails: z.looseObject({
      pageNo: z.number().nullish(),
      recordsPerPage: z.number().nullish(),
      hasNextPage: z.boolean().nullish().describe("true when more events exist on the next page"),
    }),
  }),
  handler: async ({ workspaceId, alertId, fromDate, toDate, status, pageNo, recordsPerPage, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const eventsConfig: Record<string, any> = {};
          if (fromDate) eventsConfig.fromDate = fromDate;
          if (toDate) eventsConfig.toDate = toDate;
          if (status) eventsConfig.status = status;
          if (pageNo !== undefined) eventsConfig.pageNo = pageNo;
          if (recordsPerPage !== undefined) eventsConfig.recordsPerPage = recordsPerPage;

          const result = (await workspaceInst.getAlertEvents(alertId, eventsConfig)) || {};
          const alertEvents = result.alertEvents || [];
          const pageDetails = result.pageDetails || {};
          return ok(
            { alertEvents, pageDetails },
            `Found ${alertEvents.length} event(s) on this page${pageDetails.hasNextPage ? "; more on the next page (increase pageNo)" : ""}. Events are in ascending time order.`
          );
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the alert events");
    }
  },
});

defineTool({
  name: "deleteAlerts",
  description: `
    Use Case:
    1) Permanently deletes one or more alerts.

    Important Notes:
    1) Deletion cannot be undone. To stop an alert temporarily, use changeAlertStatus with enabled=false instead.
    2) All-or-nothing: if any id is invalid or not in the workspace, nothing is deleted.
    3) Confirm with the user before deleting. Up to 1000 ids per call.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - alertIds (array of str): Alert ids (from getAlertsInView).
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - A success message (data is null).
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace containing the alerts"),
    alertIds: z.array(z.string()).min(1).max(1000).describe("IDs of the alerts to delete permanently"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, alertIds, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.deleteAlerts(alertIds);
          return ok(null, `${alertIds.length} alert(s) deleted successfully.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while deleting the alerts");
    }
  },
});
