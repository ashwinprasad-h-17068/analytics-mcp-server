# AutoML — What-If Prediction

Get a prediction from a trained model for one set of input values, on the fly. Nothing is written: no table, no deployment. To score a whole table, use deployments instead. `orgId` is optional (defaults to the configured organization).

---

## 1. Run a What-If Prediction

**Arguments:**
- `workspaceId` (required)
- `analysisId` (required): From `getAutomlAnalyses`.
- `modelId` (required): From `getAutomlAnalysisDetails` (`data.models[].id`); the model's `trainingStatus` should be completed.
- `features` (required, object): feature column name → value. Use the analysis' `features` column names (`getAutomlAnalysisDetails` → `data.features`) and provide all of them. Values are sent as strings; numbers are converted for you.

**Returns (`data`):** `{ predictions: string, targetColumn: string }`: the predicted value and the name of the predicted column. The docs show no probabilities or per-class scores, and the input values are not echoed back.

```js
return await tools.runAutomlWhatIf({
    "workspaceId": "<workspace_id>",
    "analysisId": "<analysis_id>",
    "modelId": "<model_id>",
    "features": { "<column_1>": "<value_1>", "<column_2>": "<value_2>" }
})
```

**Example** — which product does the model predict for these inputs:

```js
return await tools.runAutomlWhatIf({
    "workspaceId": "466206000000060001",
    "analysisId": "466206000000178110",
    "modelId": "466206000000178150",
    "features": { "Region": "East", "Product Category": "Stationery", "Sales": 1000 }
})
```

Sample `data`:
```json
{ "predictions": "Fruits and Vegetables", "targetColumn": "Product" }
```

---

## Common Workflow: Compare several inputs

```js
const base = { workspaceId: "466206000000060001", analysisId: "466206000000178110", modelId: "466206000000178150" };
const regions = ["East", "West", "North"];
const out = [];
for (const Region of regions) {
    const { data } = await tools.runAutomlWhatIf({ ...base, features: { Region, "Product Category": "Stationery", Sales: 1000 } });
    out.push({ Region, predicted: data.predictions });
}
return out;
```
