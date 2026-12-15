# Data Alerts — Notification Channels

These objects are passed as top-level keys of `createAlert` and `updateAlert`. **At least one channel is required.** A channel with no recipient is not saved. Zoho Cliq is not supported. Include only the channels you want; on `updateAlert`, omitted channels are **removed**.

| Key | Delivers to |
|---|---|
| `email` | Email addresses, groups, workspace admins; optionally attaches the report |
| `notification` | In-app notification to admins and/or shared users |
| `slack` | A Slack incoming webhook |
| `msteams` | A Microsoft Teams incoming webhook (same structure as `slack`) |
| `webhook` | Any HTTPS endpoint, with custom method, headers and body |

---

## 1. `email`

```js
"email": {
    "subject": "Sales below target",
    "message": "Daily sales fell below 1000.",
    "notifyAdmins": false,
    "emailIds": ["lead@example.com"],
    "groupIds": ["35130000000012345"],
    "includeReport": true,
    "attachmentType": "inline"
}
```

| Field | Notes |
|---|---|
| `subject` (required) | Max 500 chars |
| `message` (required) | Max 5000 chars. HTML allowed (all HTML is stripped when `systemMailId` is `true`) |
| `notifyAdmins` | Default `false` |
| `emailIds` | Up to 25 addresses |
| `groupIds` | Group ids (strings), up to 1000 |
| `includeReport` | Default `false`. Attach/embed the report |
| `attachmentType` | `inline` or `attachment`. **Required when `includeReport` is `true`** |
| `attachFilteredDataset` | Default `false`. Attach the filtered data (independent of `includeReport`) |
| `systemMailId` | Default `false`. Send from the system mail id instead of the creator's |

Needs at least one recipient: `notifyAdmins: true`, or non-empty `emailIds` / `groupIds`.

---

## 2. `notification` (in-app)

```js
"notification": { "notifyAdmins": true, "notifySharedUsers": true, "subject": "Sales below target", "message": "Daily sales fell below 1000." }
```

| Field | Notes |
|---|---|
| `notifyAdmins` (required) | boolean |
| `notifySharedUsers` (required) | boolean. At least one of the two flags must be `true` |
| `subject` (required) | Max 500 chars |
| `message` (required) | Max 5000 chars. HTML allowed |

---

## 3. `slack` and `msteams`

Both use the same structure; `url` is the incoming-webhook URL of the Slack / Teams channel.

```js
"slack": { "url": "https://hooks.slack.com/services/...", "messageType": "STANDARD", "subject": "Sales below target", "message": "Daily sales fell below 1000." }
```

| Field | Notes |
|---|---|
| `url` (required) | Must start with `https://`, max 5000 chars |
| `messageType` (required) | `STANDARD` or `CUSTOM` |
| `subject` | **Required for `STANDARD`**, max 500 chars |
| `message` | `STANDARD` only, max 5000 chars |
| `payload` | **Required for `CUSTOM`**: a valid JSON object/array **serialized as a string**, max 50000 chars |

`STANDARD`: Zoho composes the message from `subject` + `message` (`payload` ignored). `CUSTOM`: `payload` is posted as is (`subject`/`message` ignored), e.g.:

```js
"msteams": { "url": "https://example.webhook.office.com/...", "messageType": "CUSTOM", "payload": "{\"text\":\"Sales dropped below 1000\"}" }
```

---

## 4. `webhook`

```js
"webhook": {
    "url": "https://api.example.com/hooks/sales",
    "method": "POST",
    "headers": [{ "name": "X-Api-Key", "value": "<secret>" }],
    "params": [{ "name": "source", "value": "zoho-analytics" }],
    "body": "{\"event\":\"sales_drop\"}"
}
```

| Field | Notes |
|---|---|
| `url` (required) | Must start with `https://`, max 5000 chars |
| `method` | `GET`, `POST`, `PUT`, `PATCH`, `DELETE`. Default `POST` |
| `body` | Max 50000 chars, not validated. Default empty |
| `params` | Up to 10 `{ name, value }` query params (`name` 1–255 chars, `value` max 5000) |
| `headers` | Up to 10 `{ name, value }` headers, same limits |

Param and header values are stored encrypted and returned decrypted by `getAlertConfiguration`. Treat them as secrets: do not repeat them to the user unless asked.
