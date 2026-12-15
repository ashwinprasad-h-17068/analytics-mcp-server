# Data Alerts

A **data alert** watches a report (chart, pivot or summary view) on a schedule, evaluates conditions (rules) against the latest data, and notifies people through channels (email, in-app notification, Slack, Microsoft Teams, custom webhook) when the conditions are met. An alert can also have workflows / actions attached that run automatically.

Examples: "tell me when daily sales drop below 1000", "post to Slack when the support queue exceeds 50", "email the region lead when conversions stop".

Alerts live on a **report view** (`viewId`), but once created they are managed by `alertId` inside the workspace.

## Sub-areas

### 1. Create an alert

Discover which columns, operators and rule types a view supports, then create the alert (schedule, rules, condition expression). Tools: `getViewMetadataForAlert`, `createAlert`.

→ Load [data_alerts_create.md](./data_alerts_create.md) for tool usage.

### 2. Notification channels

The structure of the `email`, `notification`, `slack`, `msteams` and `webhook` objects used by `createAlert` and `updateAlert`. Every alert needs at least one.

→ Load [data_alerts_channels.md](./data_alerts_channels.md) for the channel objects.

### 3. Manage alerts

List the alerts of a view, read an alert's full configuration, update it, pause/enable it, or delete it. Tools: `getAlertsInView`, `getAlertConfiguration`, `updateAlert`, `changeAlertStatus`, `deleteAlerts`.

→ Load [data_alerts_manage.md](./data_alerts_manage.md) for tool usage.

### 4. Run an alert and review its history

Run an alert immediately (instead of waiting for its schedule) and see whether it triggered, did not trigger or errored. Tools: `runAlert`, `getAlertEvents`.

→ Load [data_alerts_run_events.md](./data_alerts_run_events.md) for tool usage.

## When to load what

| If you need to: | Load: |
|---|---|
| Set up a new alert | create **and** channels |
| Change an existing alert (schedule, rules, recipients) | manage **and** channels (if you edit a channel) |
| Pause / resume / delete alerts, or find alert IDs | manage |
| Test an alert now, or check why it did or did not fire | run & events |

## Typical workflows

**Create and test:** `getViewMetadataForAlert` → `createAlert` → `runAlert` → `getAlertEvents`.

**Edit (always read-modify-write):** `getAlertsInView` → `getAlertConfiguration` → change the object → `updateAlert` with the **complete** configuration. `updateAlert` replaces everything; anything you leave out (channels, rules, workflows) is removed.

**Stop temporarily:** `changeAlertStatus` with `enabled: false`. Prefer this over `deleteAlerts`, which is permanent.

## Things to know

- Running an alert whose rules are met sends **real notifications** to every configured channel. Confirm with the user before `runAlert` on a live alert.
- Alert IDs, view column indexes and operators must come from tool results (`getAlertsInView`, `getViewMetadataForAlert`), never be guessed.
- Every operation takes an optional `orgId` (defaults to the configured organization); it is omitted in the reference files.
