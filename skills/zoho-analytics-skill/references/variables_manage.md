# Variables — List, Inspect and Delete

Find custom variables, read one variable's configuration, and delete a variable. `orgId` is optional on every tool (defaults to the configured organization). System variables (`system.login.email` and the others) are not listed here; they always exist.

---

## 1. List Variables

Lists the custom variables of a workspace. Use it to find a `variableId` or to check whether a name is taken.

**Arguments:** `workspaceId` (required).

**Returns (`data`):** `{ variables: [{ variableId, variableName, variableType, variableTypeName, variableDataType, variableDataTypeName }], count }`. `variableType` / `variableDataType` are the API's raw values (strings in this list); the `...Name` fields are readable (`LIST`, `RANGE`, `ALL_VALUES`; `PLAIN`, `NUMBER`, ...).

```js
return await tools.getVariables({
    "workspaceId": "<workspace_id>"
})
```

Sample `data.variables` item:
```json
{ "variableId": "137687000007146340", "variableName": "Variable - 1", "variableType": "0", "variableTypeName": "LIST", "variableDataType": "1", "variableDataTypeName": "PLAIN" }
```

---

## 2. Get Variable Details

Reads one variable's full configuration. Use it before `updateVariable`.

**Arguments:**
- `workspaceId` (required)
- `variableId` (required): from `getVariables`.

**Returns (`data`):** `{ variableId, variableName, variableType, variableTypeName, variableDataType, variableDataTypeName, userSpecificData, defaultData, format }`. Here the raw `variableType` / `variableDataType` are integers (0 LIST, 1 RANGE, 3 ALL_VALUES; 1 PLAIN, 4 NUMBER, 5 POSITIVE_NUMBER, 6 DECIMAL_NUMBER, 7 CURRENCY, 8 PERCENT). `userSpecificData[]` has `values`, `defaultValue`, `emailIds`; `defaultData` has `values`, `defaultValue`; `format` shows only `alignment`.

```js
return await tools.getVariableDetails({
    "workspaceId": "<workspace_id>",
    "variableId": "<variable_id>"
})
```

Sample `data`:
```json
{
    "variableId": "137687000007146338",
    "variableName": "Variable - 2",
    "variableType": 0, "variableTypeName": "LIST",
    "variableDataType": 1, "variableDataTypeName": "PLAIN",
    "userSpecificData": [
        { "values": ["4", "5", "6"], "defaultValue": "4", "emailIds": ["user+1@zoho.com"] },
        { "values": ["7", "8", "9"], "defaultValue": "7", "emailIds": ["user+2@zoho.com"] }
    ],
    "defaultData": { "values": ["1", "2", "3"], "defaultValue": "1" },
    "format": { "alignment": "Left" }
}
```

---

## 3. Delete a Variable

Permanently deletes a custom variable.

**Arguments:** `workspaceId`, `variableId` (both required).

**Important Notes:**
- **Irreversible.** The docs do not say what happens to share filters, published-view criteria, aggregate formulas or user filters that use the variable; they may stop working. Confirm with the user first.

**Returns (`data`):** `null`.

```js
return await tools.deleteVariable({
    "workspaceId": "<workspace_id>",
    "variableId": "<variable_id>"
})
```
