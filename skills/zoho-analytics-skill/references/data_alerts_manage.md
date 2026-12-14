# Data Alerts — Manage

Use these operations to find alerts, read and update their configuration, pause or resume them, and delete them. To create an alert use the create reference; to run one or see its history use the run & events reference.

---

## 1. Get Alerts In View

Lists the alerts configured on a report view, with enabled state and last run details. Use it to obtain `alertId`s.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `viewId` (required): The view whose alerts are listed.

**Returns (`data`):** `{ alerts: [{ id, name, viewId, viewName, enabled, createdTime, createdBy, createdByName, lastModifiedTime, lastModifiedBy, lastModifiedByName, lastAlertSentTime, lastRunTime, lastRunStatus, nextScheduleTime }], count: number }`. Times are ISO-8601 with offset. `id` is the `alertId` for every other alert operation. `enabled: false` means paused.

```js
return await tools.getAlertsInView({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>"
})
```

**Example response (`data.alerts[0]`):**

```json
{ "id": "35130000001056611", "name": "Sales Drop Alert", "viewId": "35130000001055717", "enabled": true,
  "lastRunTime": "2026-05-20T09:00:02+05:30", "lastRunStatus": "Condition met", "nextScheduleTime": "2026-05-21T09:00:00+05:30" }
```

---

## 2. Get Alert Configuration

Returns the full configuration of an alert: schedule, rules, condition expression and every channel. This is the starting point for `updateAlert`.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `alertId` (required): The alert (from `getAlertsInView`).

**Important Notes:**
- The returned object has the same shape that `createAlert` / `updateAlert` accept.
- `workflows[]` (`id`, `name`, `enabled`) and `actionsByFlow[]` list automations attached to the alert. `actionConfigId` and `connectionId` come back as **numbers**; convert them to strings before sending to `updateAlert`.
- Webhook `params` / `headers` values are returned decrypted.

**Returns (`data`):** `{ alertName, summaryType, isAnomaly, conditionExpression, notifyOnChange, scheduleDetails, email?, notification?, slack?, msteams?, webhook?, workflows?, actionsByFlow?, rules }`

```js
return await tools.getAlertConfiguration({
    "workspaceId": "<workspace_id>",
    "alertId": "<alert_id>"
})
```

**Example response (`data`):**

```json
{
    "alertName": "Sales Drop Alert", "summaryType": "data", "isAnomaly": false,
    "conditionExpression": "(1)", "notifyOnChange": false,
    "scheduleDetails": { "timeZone": "Asia/Kolkata", "calendarFrequency": "daily", "hour": 9, "minute": 0, "interval": 1, "skipWeekends": false },
    "email": { "notifyAdmins": true, "subject": "Sales below target", "message": "...", "includeReport": false, "attachFilteredDataset": false, "systemMailId": false, "emailIds": [] },
    "rules": [{ "operator": "lt", "viewColumnIndex": "2", "type": "constant", "values": ["1000"] }]
}
```

---

## 3. Update Alert

Updates an alert. **The submitted configuration replaces the whole alert configuration.**

**Mandatory workflow:** `getAlertConfiguration` → modify the returned object → send the **complete** object back. Never send only the changed fields.

**Arguments:**
- `workspaceId` (required), `alertId` (required).
- `alertName`, `scheduleDetails`, `rules` (all required, even if unchanged; `rules` is the complete list).
- Optional, same as `createAlert`: `email`, `notification`, `slack`, `msteams`, `webhook`, `conditionExpression`, `notifyOnChange`, `summaryType`, `rowAxis`, `columnAxis`, `validateSystemTags`. Field rules (schedule, rules, channels) are identical to creation.
- `workflows` (optional): `[{ "id": "<id>" }]` — **existing** workflow mappings to keep.
- `actionsByFlow` (optional): `[{ "actionConfigId": "<id>", "actionConfigName": "<name>", "connectionId": "<id>" }]` — **existing** action mappings to keep (IDs as strings).

**Important Notes:**
- Omitted channels are removed; omitted `workflows` / `actionsByFlow` detach those automations; omitted `notifyOnChange` resets to `false`.
- New workflow/action mappings cannot be created here; only existing ones can be kept.
- At least one channel must remain.
- Drop read-only fields that are not accepted (`isAnomaly` is ignored; workflow `name` / `enabled` are ignored).

**Returns (`data`):** `null`.

```js
const { data: c } = await tools.getAlertConfiguration({ "workspaceId": "<workspace_id>", "alertId": "<alert_id>" })
// change only what is needed
c.scheduleDetails = { "calendarFrequency": "weekly", "weekDays": [6], "hour": 9, "minute": 30, "timeZone": "Asia/Kolkata" }
return await tools.updateAlert({
    "workspaceId": "<workspace_id>",
    "alertId": "<alert_id>",
    "alertName": c.alertName,
    "scheduleDetails": c.scheduleDetails,
    "rules": c.rules,
    "conditionExpression": c.conditionExpression,
    "notifyOnChange": c.notifyOnChange,
    "email": c.email,
    "notification": c.notification,
    "slack": c.slack,
    "msteams": c.msteams,
    "webhook": c.webhook,
    "workflows": (c.workflows || []).map(w => ({ "id": w.id })),
    "actionsByFlow": (c.actionsByFlow || []).map(a => ({
        "actionConfigId": String(a.actionConfigId),
        "actionConfigName": a.actionConfigName,
        "connectionId": a.connectionId == null ? undefined : String(a.connectionId)
    }))
})
```

Channels that are `null`/`undefined` in the fetched config are simply not sent (they did not exist).

---

## 4. Change Alert Status

Enables or pauses one or more alerts. A paused alert does not run on its schedule but can still be run manually.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `alertIds` (required): Array of alert IDs, 1–1000; all must belong to the workspace.
- `enabled` (required, boolean): `true` to enable, `false` to pause.

**Important Notes:** One status applies to every alert in the call. To enable some and pause others, make two calls.

**Returns (`data`):** `null`.

```js
return await tools.changeAlertStatus({
    "workspaceId": "<workspace_id>",
    "alertIds": ["<alert_id>"],
    "enabled": false
})
```

**Example** — pause two alerts:

```js
return await tools.changeAlertStatus({
    "workspaceId": "35130000001055707",
    "alertIds": ["137687000010815003", "137687000010815005"],
    "enabled": false
})
```

---

## 5. Delete Alerts

Permanently deletes alerts.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `alertIds` (required): Array of alert IDs, 1–1000.

**Important Notes:**
- **Irreversible.** Confirm with the user first. To stop an alert temporarily, use `changeAlertStatus` with `enabled: false`.
- All-or-nothing: if any ID is invalid or not in the workspace, nothing is deleted.

**Returns (`data`):** `null`.

```js
return await tools.deleteAlerts({
    "workspaceId": "<workspace_id>",
    "alertIds": ["<alert_id>"]
})
```
