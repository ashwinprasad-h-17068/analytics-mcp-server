import { z } from "zod";

// Shared zod schemas for the alert CONFIG object, reused by createAlert, updateAlert and the response DTOs.

export const ScheduleDetailsSchema = z
  .looseObject({
    calendarFrequency: z
      .enum(["hourly", "daily", "weekly", "monthly", "yearly"])
      .describe("How often the alert runs"),
    interval: z
      .number()
      .int()
      .optional()
      .describe("Default 1. hourly: 1,2,3,4,6,12 (required); daily: 1-7; weekly: 1-4; monthly: 1-12; yearly: 1-5"),
    timeZone: z.string().optional().describe("IANA time zone, e.g. Asia/Kolkata or UTC. Defaults to the user's profile time zone"),
    hour: z.number().int().optional().describe("0-23. Required for every frequency except hourly; must NOT be set for hourly"),
    minute: z.number().int().optional().describe("0-55 in steps of 5. Same rule as hour"),
    skipWeekends: z.boolean().optional().describe("hourly and daily only. Default false"),
    weekDays: z.array(z.number().int()).optional().describe("weekly only (required there): 1=Sunday ... 7=Saturday"),
    monthDays: z
      .array(z.number().int())
      .optional()
      .describe("monthly/yearly: 1-31 or 99 for last day (99 cannot be combined). yearly allows exactly one. Use this OR weekOfMonth+dayOfWeek"),
    weekOfMonth: z.number().int().optional().describe("monthly/yearly: 1-4 or 5 (last). Requires dayOfWeek; cannot be combined with monthDays"),
    dayOfWeek: z.number().int().optional().describe("monthly/yearly: 1=Sunday ... 7=Saturday. Requires weekOfMonth"),
    months: z.array(z.number().int()).optional().describe("yearly only (required there): 1-12"),
  })
  .meta({ id: "AlertSchedule", description: "When an alert is evaluated" });

export const AnomalySchema = z.looseObject({
  name: z.string().describe("Anomaly name; must match an entry of getViewMetadataForAlert anomalies[].anomalyName exactly"),
  value: z.string().optional().describe("Argument for the anomaly operator, e.g. N in lastNMonths"),
  comboType: z.enum(["top", "all"]).optional(),
  comboTypeValue: z.string().optional().describe("Positive integer as a string. Required when comboType is 'top'"),
});

export const AlertRuleSchema = z
  .looseObject({
    operator: z
      .string()
      .describe(
        "Must be in the column's allowedOperators. is, isnot, gt, lt, gte, lte, btw, notbtw, isn, notisn, relative-date operators (curMonth, prevYear, today, yest, ...), N-period operators (lastNDays, prevNMonths, ...), sinceLastAlert (anomaly)"
      ),
    viewColumnIndex: z
      .string()
      .optional()
      .describe("viewColumnIndex from getViewMetadataForAlert. Required for normal rules; must NOT be set for anomaly rules"),
    type: z
      .enum(["constant", "column", "threshold"])
      .optional()
      .describe("Default constant. Must be in the column's allowedRuleTypes. column: values[0] is another NUMBER column's viewColumnIndex; threshold: values[0] is a threshold id like T1"),
    values: z
      .array(z.string())
      .optional()
      .describe("Comparison values as strings (1-300). btw/notbtw: [lower, upper]; gt/lt/gte/lte: one; N-period operators: [N]. Do NOT set for isn, notisn, sinceLastAlert or relative-date operators. Dates: yyyy-MM-dd or yyyy-MM-dd HH:mm:ss"),
    anomaly: AnomalySchema.optional().describe("Chart views only. If one rule has it, all rules must"),
  })
  .meta({ id: "AlertRule", description: "One condition of an alert" });

export const EmailChannelSchema = z
  .looseObject({
    subject: z.string().describe("Max 500 chars"),
    message: z.string().describe("Max 5000 chars. HTML allowed (stripped when systemMailId is true)"),
    notifyAdmins: z.boolean().optional().describe("Default false"),
    emailIds: z.array(z.string()).optional().describe("Up to 25 addresses"),
    groupIds: z.array(z.string()).optional().describe("Up to 1000 group ids"),
    includeReport: z.boolean().optional().describe("Default false"),
    attachmentType: z.enum(["inline", "attachment"]).optional().describe("Required when includeReport is true"),
    attachFilteredDataset: z.boolean().optional().describe("Default false"),
    systemMailId: z.boolean().optional().describe("Send from the system mail id instead of the creator's. Default false"),
  })
  .meta({ id: "AlertEmailChannel", description: "Email notification. Needs at least one recipient: notifyAdmins=true, or emailIds/groupIds" });

export const InAppNotificationChannelSchema = z
  .looseObject({
    notifyAdmins: z.boolean(),
    notifySharedUsers: z.boolean(),
    subject: z.string().describe("Max 500 chars"),
    message: z.string().describe("Max 5000 chars. HTML allowed"),
  })
  .meta({ id: "AlertInAppChannel", description: "In-app notification. At least one of notifyAdmins / notifySharedUsers must be true" });

export const ChatWebhookChannelSchema = z
  .looseObject({
    url: z.string().describe("Incoming-webhook URL; must start with https://"),
    messageType: z.enum(["STANDARD", "CUSTOM"]).describe("STANDARD composes the message from subject+message; CUSTOM posts payload as is"),
    subject: z.string().optional().describe("Required for STANDARD"),
    message: z.string().optional().describe("STANDARD only"),
    payload: z.string().optional().describe("CUSTOM only (required there): a JSON object/array serialized as a string"),
  })
  .meta({ id: "AlertChatChannel", description: "Slack or Microsoft Teams channel" });

const NameValueSchema = z.looseObject({
  name: z.string().describe("1-255 chars"),
  value: z.string().describe("Max 5000 chars"),
});

export const WebhookChannelSchema = z
  .looseObject({
    url: z.string().describe("Must start with https://"),
    method: z.enum(["GET", "POST", "PUT", "PATCH", "DELETE"]).optional().describe("Default POST"),
    body: z.string().optional().describe("Request body, max 50000 chars"),
    params: z.array(NameValueSchema).optional().describe("Up to 10 query params"),
    headers: z.array(NameValueSchema).optional().describe("Up to 10 headers"),
  })
  .meta({ id: "AlertWebhookChannel", description: "Custom HTTP webhook" });

/** Alert CONFIG keys shared by createAlert and updateAlert (zod arg fields, without ids). */
export const alertConfigFields = {
  alertName: z.string().describe("Unique within the view, max 100 chars"),
  scheduleDetails: ScheduleDetailsSchema,
  rules: z.array(AlertRuleSchema).min(1).max(10).describe("1-10 rules, numbered from 1 in conditionExpression"),
  conditionExpression: z
    .string()
    .optional()
    .describe("Rule numbers combined with AND / OR and parentheses, e.g. '(1 AND 2) OR 3'. Default '(1)'. Required when there is more than one rule"),
  summaryType: z
    .enum(["data", "subTotal", "grandTotal"])
    .optional()
    .describe("Default data. subTotal/grandTotal only for pivot and summary views (subTotal also needs rowAxis); pivot tables must set it"),
  rowAxis: z.string().optional().describe("viewColumnIndex of the row axis. Required for subTotal on pivot/summary views"),
  columnAxis: z.string().optional().describe("viewColumnIndex of the column axis"),
  notifyOnChange: z.boolean().optional().describe("Default false. Notify only when the condition changes from unmet to met"),
  validateSystemTags: z
    .boolean()
    .optional()
    .describe("Default true. If true and the view has a restricted Data Warning tag, the request is refused"),
  email: EmailChannelSchema.optional().describe("Email channel. At least one channel is required across email/notification/slack/msteams/webhook"),
  notification: InAppNotificationChannelSchema.optional().describe("In-app notification channel to admins and/or shared users"),
  slack: ChatWebhookChannelSchema.optional().describe("Slack incoming-webhook channel"),
  msteams: ChatWebhookChannelSchema.optional().describe("Microsoft Teams incoming-webhook channel (same structure as slack)"),
  webhook: WebhookChannelSchema.optional().describe("Custom HTTPS webhook channel"),
};

export const ALERT_CONFIG_KEYS = Object.keys(alertConfigFields);
export const CHANNEL_KEYS = ["email", "notification", "slack", "msteams", "webhook"];
