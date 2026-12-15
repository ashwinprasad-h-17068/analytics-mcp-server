# AutoML — Analyses and Models

Create an analysis, find analyses, read an analysis with its trained models, and delete a model. Typical order: `createAutomlAnalysis` → `getAutomlAnalysisDetails`. `orgId` is optional on every tool (defaults to the configured organization). Algorithm parameter details are in the AutoML algorithms reference that the parent file points to.

---

## 1. Create an Analysis

Sets up a prediction task on a table and trains one model per algorithm listed in `algorithms`.

**Arguments:**
- `workspaceId` (required)
- `name` (required): Max 60 characters.
- `description` (optional): Max 1000 characters.
- `trainingTableId` (required): The table with the training data (from `searchViews`).
- `targetColumn` (required for `REGRESSION` and `CLASSIFICATION`): The column to predict; not used for `CLUSTERING`.
- `predictionType` (required): `REGRESSION`, `CLASSIFICATION` or `CLUSTERING`.
- `features` (required, list): 3 to 100 column names of the training table (the API rejects fewer than 3).
- `serverOption` (required): `1` = 8GB, `2` = 16GB, `3` = 32GB.
- `algorithms` (required, object): algorithm name → its parameters. All parameters are optional and the docs give no defaults, so `{}` asks for an algorithm with its own defaults. Keys are case-sensitive and must match `predictionType` (checked before sending).

**Important Notes:**
- The docs do not say whether training is finished when the call returns. Call `getAutomlAnalysisDetails` and wait until `models[].trainingStatus` is completed before predicting or deploying.
- Training uses server resources (`serverOption`); the docs mention no quota.
- Names must come from the real table: take column names from `getViewDetails` / `searchViews` results.

**Returns (`data`):** `{ analysisId: string }`.

```js
return await tools.createAutomlAnalysis({
    "workspaceId": "<workspace_id>",
    "name": "<analysis_name>",
    "trainingTableId": "<table_id>",
    "targetColumn": "<column_to_predict>",
    "predictionType": "CLASSIFICATION",
    "features": ["<column_1>", "<column_2>"],
    "serverOption": 1,
    "algorithms": { "randomForestClassification": { "maximumDepth": 5, "numberOfTrees": 100 } }
})
```

**Example** — classify the product from region, category and sales:

```js
return await tools.createAutomlAnalysis({
    "workspaceId": "466206000000060001",
    "name": "Product classifier",
    "trainingTableId": "466206000000061002",
    "targetColumn": "Product",
    "predictionType": "CLASSIFICATION",
    "features": ["Region", "Product Category", "Sales"],
    "serverOption": 1,
    "algorithms": {
        "decisionTreeClassification": { "maximumDepth": 4 },
        "randomForestClassification": { "maximumDepth": 5, "numberOfTrees": 100 }
    }
})
```

---

## 2. List Analyses

Lists the analyses in a workspace. Use it to find an `analysisId`.

**Arguments:** `workspaceId` (required).

**Returns (`data`):** `{ analyses: { id, name, predictionType, trainingTable, trainingTableId, isDraft }[], count }`.

```js
return await tools.getAutomlAnalyses({
    "workspaceId": "<workspace_id>"
})
```

---

## 3. Get Analysis Details (models, scores, model IDs)

Reads one analysis with its trained models. This is where model IDs come from.

**Arguments:**
- `workspaceId` (required)
- `analysisId` (required): From `getAutomlAnalyses` or `createAutomlAnalysis`.

**Returns (`data`):** the analysis: `{ id, name, predictionType, trainingTable, trainingTableId, targetColumn, features[], stack, status, models[] }`. Each model: `{ id, name, scoreParamName, score, trainingStatus, lastTrainingTime, algorithm, isDeployed }`. `score` is a string; `scoreParamName` says which metric it is (e.g. "Classification Accuracy"). While a model is still training, `scoreParamName` is `null` and `score` is `"-"`.

```js
return await tools.getAutomlAnalysisDetails({
    "workspaceId": "<workspace_id>",
    "analysisId": "<analysis_id>"
})
```

**Example** — pick the best finished model:

```js
const { data } = await tools.getAutomlAnalysisDetails({
    "workspaceId": "466206000000060001",
    "analysisId": "466206000000178110"
});
const done = data.models.filter(m => m.trainingStatus === "Completed");
done.sort((a, b) => Number(b.score) - Number(a.score));
return { best: done[0], all: data.models.map(m => ({ id: m.id, status: m.trainingStatus, score: m.score })) };
```

---

## 4. Delete a Model

Deletes one trained model from an analysis (not the whole analysis).

**Arguments:**
- `workspaceId`, `analysisId` (required)
- `modelId` (required): From `getAutomlAnalysisDetails` (`data.models[].id`).

**Important Notes:**
- Treat as **permanent**. The docs do not say what happens to the model's deployments or output tables; check `getAutomlDeployments` first and confirm with the user.

**Returns (`data`):** `null`.

```js
return await tools.deleteAutomlModel({
    "workspaceId": "<workspace_id>",
    "analysisId": "<analysis_id>",
    "modelId": "<model_id>"
})
```
