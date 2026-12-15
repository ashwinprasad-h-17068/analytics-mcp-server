# AutoML — Deployments

A deployment scores a table with a trained model and writes the predictions to an **output table**, on a schedule or when you run it. Typical order: `getAutomlAnalysisDetails` (model id) → `createAutomlDeployment` → `runAutomlDeployment` → `getAutomlDeployments` (check the result). `orgId` is optional on every tool (defaults to the configured organization).

**Side effects:** creating a deployment creates the output table; every run writes to it (see `importType`). Confirm with the user before creating, running or deleting.

---

## 1. Create a Deployment

**Arguments:**
- `workspaceId`, `analysisId` (required)
- `modelId` (required): A completed model (from `getAutomlAnalysisDetails`).
- `inputTableId` (required): The table to score (from `searchViews`).
- `outputTable` (required): Name of the output table that receives the predictions.
- `outputColumns` (required, list): 1 to 100 input-table column names to carry into the output table.
- `predictionColumn` (required): Name of the column that holds the prediction.
- `serverOption` (required): `1` = 8GB, `2` = 16GB, `3` = 32GB.
- `importType` (required): how each run writes results:
  - `APPEND`: adds the new predictions to the output table.
  - `TRUNCATEADD`: empties the output table, then adds.
  - `UPDATEADD`: updates rows that match on `matchingColumns` and adds the rest.
- `matchingColumns` (optional, list): **Required when `importType` is `UPDATEADD`.**
- `timezone` (optional): e.g. `"Asia/Kolkata"`, `"UTC"`. The docs do not say what applies when omitted.
- `scheduleDetails` (required, object): the schedule, see below.

**scheduleDetails:**

| Field | Meaning |
|---|---|
| `calendarFrequency` (required) | `none`, `hourly`, `daily`, `weekly` or `monthly`. `none` = no schedule (run manually) |
| `interval` | Repeat every N units, e.g. `hourly` + `3` = every 3 hours |
| `hour` | 0-23 |
| `minute` | 0-59 |
| `weekDay` | 1 = Sunday ... 7 = Saturday |
| `monthDay` | 1-31, or `99` for the last day of the month |
| `hourInterval` | "When applicable"; the docs do not say when |

The docs do not say which fields are needed for which frequency. Creating a deployment runs it according to the schedule details you provide. To run it synchronously, use `runAutomlDeployment`.

**Returns (`data`):** `{ deploymentId: string, outputTableId: string }`.

```js
return await tools.createAutomlDeployment({
    "workspaceId": "<workspace_id>",
    "analysisId": "<analysis_id>",
    "modelId": "<model_id>",
    "inputTableId": "<input_table_id>",
    "outputTable": "<output_table_name>",
    "outputColumns": ["<column_1>", "<column_2>"],
    "predictionColumn": "<prediction_column_name>",
    "serverOption": 1,
    "importType": "APPEND",
    "scheduleDetails": { "calendarFrequency": "none" }
})
```

**Example** — score a table every 3 hours, appending results:

```js
return await tools.createAutomlDeployment({
    "workspaceId": "466206000000060001",
    "analysisId": "466206000000178110",
    "modelId": "466206000000178150",
    "inputTableId": "466206000000061002",
    "outputTable": "Sales Analysis",
    "outputColumns": ["Sales", "Product"],
    "predictionColumn": "Profit_Pred",
    "serverOption": 2,
    "importType": "APPEND",
    "scheduleDetails": { "calendarFrequency": "hourly", "interval": 3 }
})
```

---

## 2. Run a Deployment Now

Runs the deployment immediately instead of waiting for its schedule. It **writes to the output table** per its `importType`.

**Arguments:** `workspaceId`, `analysisId`, `deploymentId` (all required; `deploymentId` from `createAutomlDeployment` or `getAutomlDeployments`).

**Important Notes:**
- The docs do not say whether the run has finished when the call returns, and nothing is returned. Check `getAutomlDeployments` (`status`, `lastDeploymentTime`) afterwards.

**Returns (`data`):** `null`.

```js
return await tools.runAutomlDeployment({
    "workspaceId": "<workspace_id>",
    "analysisId": "<analysis_id>",
    "deploymentId": "<deployment_id>"
})
```

---

## 3. List Deployments of a Model

**Arguments:** `workspaceId`, `analysisId`, `modelId` (all required).

**Returns (`data`):** `{ deployments: Deployment[], count }`. A Deployment has `deploymentId`, `analysisId`, `inputTable`, `inputTableId`, `outputTable`, `outputTableId`, `status` (e.g. `success`), `lastDeploymentTime`, `outputColumns`, `predictionColumn`, `stack` (e.g. `8 GB`), `importType` (returned in the API's own format, e.g. `truncateadd`). An empty list means the model is not deployed.

```js
return await tools.getAutomlDeployments({
    "workspaceId": "<workspace_id>",
    "analysisId": "<analysis_id>",
    "modelId": "<model_id>"
})
```

---

## 4. Delete a Deployment

Deletes a deployment and so stops its scheduled runs.

**Arguments:** `workspaceId`, `analysisId`, `deploymentId` (all required; no model id needed).

**Important Notes:**
- Treat as **permanent**. Confirm with the user first. The output table **survives** deleting the deployment; delete it separately with `deleteView` if it is no longer needed.

**Returns (`data`):** `null`.

```js
return await tools.deleteAutomlDeployment({
    "workspaceId": "<workspace_id>",
    "analysisId": "<analysis_id>",
    "deploymentId": "<deployment_id>"
})
```

---

## Common Workflow: Deploy and run once

```js
const base = { workspaceId: "466206000000060001", analysisId: "466206000000178110" };
const { data: { deploymentId } } = await tools.createAutomlDeployment({
    ...base, modelId: "466206000000178150", inputTableId: "466206000000061002",
    outputTable: "Predictions", outputColumns: ["Region", "Sales"], predictionColumn: "Product_Pred",
    serverOption: 1, importType: "TRUNCATEADD", scheduleDetails: { calendarFrequency: "none" }
});
await tools.runAutomlDeployment({ ...base, deploymentId });
return await tools.getAutomlDeployments({ ...base, modelId: "466206000000178150" });
```
