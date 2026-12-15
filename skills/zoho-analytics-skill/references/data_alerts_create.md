# Data Alerts — Create

Use these operations to create an alert on a report view. Notification channel objects (`email`, `notification`, `slack`, `msteams`, `webhook`) are described in the channels reference; every alert needs at least one.

**Workflow:** `getViewMetadataForAlert` → build `rules` and `scheduleDetails` → `createAlert` → (optional) `runAlert` to test.

---

## 1. Get View Metadata For Alert

Returns what a view offers for building alert rules: its columns (with `viewColumnIndex`), the operators and rule types each column allows, thresholds and anomalies. **Always call this before `createAlert`** — rules must use these exact indexes and operators.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `viewId` (required): The report view (chart, pivot or summary view) to monitor.

**Important Notes:**
- `viewColumns[].viewColumnIndex` is the value for `rules[].viewColumnIndex`, `rowAxis` and `columnAxis`.
- A rule's `operator` must be in that column's `allowedOperators`, and its `type` in `allowedRuleTypes`.
- `thresholds` (e.g. `["T1"]`) are valid `values` for a rule of type `threshold`.
- `anomalies[].anomalyName` is the `name` of a rule's `anomaly` (chart views only).

**Returns (`data`):** `{ viewType, viewColumns: [{ viewColumnIndex, axis, axisType, axisDisplayName, operation, dataType, viewId, formulaId, thresholds: string[], allowedOperators: string[], allowedRuleTypes: string[] }], anomalies: [{ viewColumnIndex, anomalyName }], allowedAnomalyOperators: string[] }`

```js
return await tools.getViewMetadataForAlert({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>"
})
```

**Example response (`data`):**

```json
{
    "viewType": "AnalysisView",
    "viewColumns": [
        { "viewColumnIndex": "1", "axisDisplayName": "Region", "operation": "GROUPBY", "dataType": "PLAIN",
          "thresholds": [], "allowedOperators": ["is", "isnot", "isn", "notisn"], "allowedRuleTypes": ["constant"] },
        { "viewColumnIndex": "2", "axisDisplayName": "Sales", "operation": "SUM", "dataType": "NUMBER",
          "thresholds": ["T1", "T2"], "allowedOperators": ["is", "isnot", "gt", "lt", "gte", "lte", "btw", "notbtw", "isn", "notisn"],
          "allowedRuleTypes": ["constant", "column", "threshold"] }
    ],
    "anomalies": [{ "viewColumnIndex": "2", "anomalyName": "Sales Spike" }],
    "allowedAnomalyOperators": ["sinceLastAlert"]
}
```

---

## 2. Create Alert

Creates an alert on a view. The alert runs on `scheduleDetails`; when `rules` are met it notifies through the configured channels.

**Arguments:**
- `workspaceId` (required), `viewId` (required): Where the alert is created.
- `alertName` (required): Unique within the view, max 100 characters.
- `scheduleDetails` (required): When the alert runs — see *Schedule* below.
- `rules` (required): 1–10 conditions — see *Rules* below.
- `email`, `notification`, `slack`, `msteams`, `webhook` (optional objects): Channels. **At least one is required**; a channel with no recipient is not saved. Structure in the channels reference.
- `conditionExpression` (optional): Rule numbers (from 1) combined with `AND` / `OR` / parentheses, e.g. `"(1 AND 2) OR 3"`. Default `"(1)"`. **Required when there is more than one rule.**
- `notifyOnChange` (optional, boolean): Default `false`. If `true`, notify only when the condition changes from unmet to met (not on every run while it stays met).
- `summaryType` (optional): `data` (default), `subTotal` or `grandTotal`. `subTotal` / `grandTotal` are for pivot and summary views only (pivot tables must set it); `subTotal` also needs `rowAxis`.
- `rowAxis`, `columnAxis` (optional): `viewColumnIndex` strings; `rowAxis` is required for `subTotal`.
- `validateSystemTags` (optional, boolean): Default `true`; if the view has a restricted Data Warning tag the alert is not created. Set `false` to skip the check.

**Important Notes:**
- Workflows and actions cannot be attached while creating; attach them later via `updateAlert`.
- Never invent `viewColumnIndex` or operators — take them from `getViewMetadataForAlert`.

**Returns (`data`):** `{ alertId: string }`

```js
return await tools.createAlert({
    "workspaceId": "<workspace_id>",
    "viewId": "<view_id>",
    "alertName": "<alert_name>",
    "scheduleDetails": { "calendarFrequency": "daily", "hour": 9, "minute": 0, "timeZone": "<iana_time_zone>" },
    "rules": [{ "operator": "<operator>", "viewColumnIndex": "<column_index>", "type": "constant", "values": ["<value>"] }],
    "email": { "subject": "<subject>", "message": "<message>", "notifyAdmins": true }
})
```

**Example** — alert daily at 09:00 IST when Sales (column 2) drops below 1000, email the admins:

```js
return await tools.createAlert({
    "workspaceId": "35130000001055707",
    "viewId": "35130000001055717",
    "alertName": "Sales Drop Alert",
    "scheduleDetails": { "calendarFrequency": "daily", "hour": 9, "minute": 0, "timeZone": "Asia/Kolkata" },
    "rules": [{ "operator": "lt", "viewColumnIndex": "2", "type": "constant", "values": ["1000"] }],
    "email": { "subject": "Sales below target", "message": "Daily sales fell below 1000.", "notifyAdmins": true }
})
```

### Schedule (`scheduleDetails`)

| Field | Notes |
|---|---|
| `calendarFrequency` (required) | `hourly`, `daily`, `weekly`, `monthly`, `yearly` |
| `interval` | Default 1. hourly: `1,2,3,4,6,12` (required); daily: 1–7; weekly: 1–4; monthly: 1–12; yearly: 1–5 |
| `timeZone` | IANA id, e.g. `Asia/Kolkata`, `UTC`. Defaults to the user's profile time zone |
| `hour` (0–23), `minute` (0–55, multiples of 5) | Required for every frequency **except hourly** (must not be set for hourly) |
| `skipWeekends` | hourly and daily only. Default `false` |
| `weekDays` | weekly only (required): `1`=Sunday … `7`=Saturday |
| `monthDays` | monthly / yearly: `1`–`31`, or `[99]` for the last day (cannot be combined). yearly allows exactly one |
| `weekOfMonth` + `dayOfWeek` | monthly / yearly alternative to `monthDays`: `weekOfMonth` 1–4 or 5 (last), `dayOfWeek` 1–7. Use **either** `monthDays` **or** this pair |
| `months` | yearly only (required): `1`–`12` |

Fields that do not apply to the chosen frequency are rejected. Examples:

```js
{ "calendarFrequency": "hourly", "interval": 4 }
{ "calendarFrequency": "weekly", "weekDays": [2, 4], "hour": 8, "minute": 30, "timeZone": "UTC" }
{ "calendarFrequency": "monthly", "weekOfMonth": 5, "dayOfWeek": 6, "hour": 18, "minute": 0 }
{ "calendarFrequency": "yearly", "months": [1, 7], "monthDays": [99], "hour": 7, "minute": 0 }
```

### Rules (`rules[]`)

| Field | Notes |
|---|---|
| `operator` (required) | Must be in the column's `allowedOperators` |
| `viewColumnIndex` | From the metadata. Required for normal rules; **not** set for anomaly rules |
| `type` | `constant` (default), `column`, `threshold`; must be in the column's `allowedRuleTypes` |
| `values` | Array of **strings** (1–300). See below |
| `anomaly` | Chart views only: `{ name, value?, comboType? ("top"\|"all"), comboTypeValue? }`. `name` must equal an `anomalyName` from the metadata; if one rule has `anomaly`, all must |

**Operators:** comparison `is`, `isnot`, `gt`, `lt`, `gte`, `lte`, `btw`, `notbtw`; null check `isn`, `notisn`; relative date `curYear`/`prevYear`/`nextYear`, the same for `Quarter`, `Month`, `Week`, plus `today`, `yest`, `tom`; N-period `prevNDays`, `lastNDays`, `nextNDays` (and the same for `Weeks`, `Months`, `Quarters`, `Years`); anomaly `sinceLastAlert`.

**`values` by operator / type:**
- `btw` / `notbtw`: two entries `[lower, upper]`.
- `gt`, `lt`, `gte`, `lte`: exactly one. `is` / `isnot`: one on NUMBER / DATE / TIMESTAMP columns, one or more on categorical columns.
- N-period operators: one entry, N as a numeric string (e.g. `["7"]` for `lastNDays`).
- `type: "column"`: one entry, the `viewColumnIndex` of another NUMBER column. `type: "threshold"`: one entry, a threshold id such as `"T1"`.
- **Do not set `values`** for `isn`, `notisn`, `sinceLastAlert` or the relative-date operators.
- Dates: `yyyy-MM-dd` or `yyyy-MM-dd HH:mm:ss`.

Combining rules:

```js
"rules": [
    { "operator": "is", "viewColumnIndex": "1", "values": ["North", "East"] },
    { "operator": "lt", "viewColumnIndex": "2", "values": ["1000"] }
],
"conditionExpression": "(1 AND 2)"
```
