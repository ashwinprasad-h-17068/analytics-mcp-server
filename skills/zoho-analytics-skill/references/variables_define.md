# Variables — Create and Update

Create a custom variable and change it. `orgId` is optional on both tools (defaults to the configured organization).

**Arguments shared by both tools:**
- `workspaceId` (required)
- `variableName` (required): name; referenced as `${name}`.
- `variableType` (required): `LIST`, `RANGE` or `ALL_VALUES`.
- `variableDataType` (required): `PLAIN`, `NUMBER`, `POSITIVE_NUMBER`, `DECIMAL_NUMBER`, `CURRENCY` or `PERCENT`.
- `defaultData` (object): `{ values, defaultValue, minValue, maxValue, stepSize }`. **Required for `LIST` and `RANGE`.**
- `userSpecificData` (list): values per user: `{ emailIds, values, defaultValue, minValue, maxValue, stepSize, domainName }`. `domainName` adds values for white-label domain users.
- `format` (object, optional): `alignment` (`Left`, `Center`, `Right`), `decimalPlaces` (-1 to 10), `currencySymbol` (e.g. `"en;US;"`), `showNegativeSign`, `userLocale`, `thousandSeparator` (`NONE`, `COMMA`, `DOT`, `SPACE`, `SINGLE_QUOTE`), `decimalSeparator` (`DOT`, `COMMA`), `showPercent` (only with `PERCENT`).

**Rules checked before the call:**

| variableType | Required |
|---|---|
| `LIST` | `defaultData` with `values` |
| `RANGE` | `defaultValue`, `minValue`, `maxValue`, `stepSize` in `defaultData` **and in every `userSpecificData` entry** |
| `ALL_VALUES` | nothing extra |

Numbers in `values`, `defaultValue`, `minValue`, `maxValue` and `stepSize` are sent as strings.

---

## 1. Create a Variable

**Returns (`data`):** `{ variableId: string }`.

```js
return await tools.createVariable({
    "workspaceId": "<workspace_id>",
    "variableName": "<variable_name>",
    "variableType": "LIST",
    "variableDataType": "PLAIN",
    "defaultData": { "values": ["<value_1>", "<value_2>"] },
    "userSpecificData": [{ "emailIds": ["<user_email>"], "values": ["<value_1>"] }]
})
```

**Example** — each regional manager sees their own region (a LIST variable usable as `"Sales"."Region" = ${Regional Managers}`):

```js
return await tools.createVariable({
    "workspaceId": "137687000006991001",
    "variableName": "Regional Managers",
    "variableType": "LIST",
    "variableDataType": "PLAIN",
    "defaultData": { "values": ["East"], "defaultValue": "East" },
    "userSpecificData": [
        { "emailIds": ["asha@example.com"], "values": ["North", "East"], "defaultValue": "North" },
        { "emailIds": ["ravi@example.com"], "values": ["South"], "defaultValue": "South" }
    ]
})
```

**Example** — a RANGE variable (discount between 0 and 50, step 5, default 10):

```js
return await tools.createVariable({
    "workspaceId": "137687000006991001",
    "variableName": "Discount",
    "variableType": "RANGE",
    "variableDataType": "NUMBER",
    "defaultData": { "defaultValue": 10, "minValue": 0, "maxValue": 50, "stepSize": 5 }
})
```

**Example** — an ALL_VALUES text variable with per-user values:

```js
return await tools.createVariable({
    "workspaceId": "137687000006991001",
    "variableName": "Department",
    "variableType": "ALL_VALUES",
    "variableDataType": "PLAIN",
    "userSpecificData": [{ "emailIds": ["asha@example.com", "ravi@example.com"], "values": ["Sales"] }],
    "format": { "alignment": "Left" }
})
```

---

## 2. Update a Variable

Changes a variable. The tool replaces the whole configuration, so the tool fills every omitted `variableName`, `variableType`, `variableDataType`, `userSpecificData` and `defaultData` from the current variable. Send only what you change.

**Important Notes:**
- **Omitted `userSpecificData` / `defaultData` are kept** (read from the current variable). To remove all per-user values send `userSpecificData: []`. An omitted `format` is kept by the API. When you do send `userSpecificData`, it replaces the whole list, so include the entries to keep.
- `getVariableDetails` shows only `format.alignment`; ask the user for other format settings if they matter.
- Objects that use the variable are affected by changes; the docs do not describe how.

**Additional argument:** `variableId` (required): from `getVariables`.

**Returns (`data`):** `null`.

```js
return await tools.updateVariable({
    "workspaceId": "<workspace_id>",
    "variableId": "<variable_id>",
    "variableName": "<variable_name>",
    "variableType": "LIST",
    "variableDataType": "PLAIN",
    "defaultData": { "values": ["<value_1>"] },
    "userSpecificData": [{ "emailIds": ["<user_email>"], "values": ["<value_1>"] }]
})
```

**Example** — add a user to the variable above (read the list, append, send it back in full):

```js
const workspaceId = "137687000006991001", variableId = "137687000007146340";
const { data: v } = await tools.getVariableDetails({ workspaceId, variableId });
const userSpecificData = [...(v.userSpecificData ?? []), { emailIds: ["meena@example.com"], values: ["West"], defaultValue: "West" }];
return await tools.updateVariable({
    workspaceId, variableId,
    variableName: v.variableName, variableType: v.variableTypeName, variableDataType: v.variableDataTypeName,
    defaultData: v.defaultData ?? undefined, userSpecificData
});
```
