# Data Alerts — Run & Events

Use these operations to run an alert immediately and to review its run history.

---

## 1. Run Alert

Runs an alert right now instead of waiting for its schedule: its rules are evaluated against the latest data. Use it to test a new alert or force a check.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `alertId` (required): The alert (from `getAlertsInView`).
- `validateSystemTags` (optional, boolean): Default `true`. When the alert attaches the report and the view has a restricted Data Warning tag, the run is refused; pass `false` to skip that check. Has no effect if the alert does not attach the report.

**Important Notes:**
- **If the rules are met, real notifications are sent on all configured channels.** Confirm with the user before running a live alert.
- The call only **queues** the evaluation and returns immediately. Use `getAlertEvents` to see the outcome (`triggered`, `notTriggered` or `error`).
- Works on paused alerts too.

**Returns (`data`):** `null`.

```js
return await tools.runAlert({
    "workspaceId": "<workspace_id>",
    "alertId": "<alert_id>"
})
```

**Example** — run, then read the latest event:

```js
await tools.runAlert({ "workspaceId": "35130000001055707", "alertId": "35130000001056611" })
const ev = await tools.getAlertEvents({
    "workspaceId": "35130000001055707",
    "alertId": "35130000001056611",
    "fromDate": "2026-05-20"
})
return ev.data.alertEvents.slice(-1)   // events are ascending, so the latest is last
```

The evaluation is queued, so the new event may take a moment to appear; call `getAlertEvents` again if it is missing.

---

## 2. Get Alert Events

Returns the run history of an alert: when it was evaluated and whether it triggered, did not trigger, or errored.

**Arguments:**
- `workspaceId` (required): The ID of the workspace.
- `alertId` (required): The alert.
- `fromDate` (optional): `yyyy-MM-dd HH:mm:ss` or `yyyy-MM-dd` (date only = `00:00:00`). Default: start of the day 44 days ago.
- `toDate` (optional): Same formats (date only = `23:59:59`); must be ≥ `fromDate`. Default: end of today.
- `status` (optional): Array of 1–3 distinct values of `triggered` (rules met, notifications sent), `notTriggered` (rules not met), `error` (evaluation failed). Default: all.
- `pageNo` (optional): 1–100000, default 1.
- `recordsPerPage` (optional): 1–100, default 100.

**Important Notes:**
- Events are kept for **45 days** (including today).
- Events are in **ascending** time order: the latest event is the last entry on the **last** page. Follow `pageDetails.hasNextPage` by increasing `pageNo`.
- Dates are interpreted in the user's profile time zone.
- `alertTime` is epoch **milliseconds** as a string (`new Date(Number(alertTime))`).
- `message` and `errorCode` are present only on `error` events (e.g. `INCOMPATIBLE_DATE_VALUE`, typically a rule whose values do not fit the column type — fix with `updateAlert`).

**Returns (`data`):** `{ alertEvents: [{ alertTime, status, message?, errorCode? }], pageDetails: { pageNo, recordsPerPage, hasNextPage } }`

```js
return await tools.getAlertEvents({
    "workspaceId": "<workspace_id>",
    "alertId": "<alert_id>"
})
```

**Example** — triggered and error events in May 2026, 50 per page:

```js
return await tools.getAlertEvents({
    "workspaceId": "35130000001055707",
    "alertId": "35130000001056611",
    "fromDate": "2026-05-01 00:00:00",
    "toDate": "2026-05-31 23:59:59",
    "status": ["triggered", "error"],
    "pageNo": 1,
    "recordsPerPage": 50
})
```

**Example response (`data`):**

```json
{
    "alertEvents": [
        { "alertTime": "1779226560981", "status": "triggered" },
        { "alertTime": "1779312960120", "status": "error", "message": "Incompatible date value", "errorCode": "INCOMPATIBLE_DATE_VALUE" }
    ],
    "pageDetails": { "pageNo": 1, "recordsPerPage": 50, "hasNextPage": false }
}
```
