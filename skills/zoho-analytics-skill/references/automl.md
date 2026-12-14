# Machine Learning (AutoML)

Zoho Analytics AutoML trains machine-learning models on a table in the workspace. Three kinds of task: **regression** (predict a number, e.g. sales), **classification** (predict a category, e.g. product or churn yes/no) and **clustering** (group similar rows, no target column). An **analysis** holds the task setup and its trained **models** (one per chosen algorithm). A trained model can answer one-off "what if" questions, or be **deployed** so it scores a whole table and writes predictions to an output table, on a schedule or on demand.

## Sub-areas

### 1. Analyses and models
Create an analysis (trains models), list analyses, read one with its models, scores and model IDs, delete a model. Tools: `createAutomlAnalysis`, `getAutomlAnalyses`, `getAutomlAnalysisDetails`, `deleteAutomlModel`.

→ Load [automl_analysis.md](./automl_analysis.md) for tool usage.

### 2. Algorithm parameters
Every algorithm key accepted in `createAutomlAnalysis`'s `algorithms` object, with its parameters, grouped by regression / classification / clustering.

→ Load [automl_algorithms.md](./automl_algorithms.md) when you build the `algorithms` object.

### 3. What-if prediction
Predict one row on the fly from a trained model, without writing anything. Tool: `runAutomlWhatIf`.

→ Load [automl_whatif.md](./automl_whatif.md) for tool usage.

### 4. Deployments
Deploy a model to score a table into an output table, run it now, list and delete deployments. Tools: `createAutomlDeployment`, `runAutomlDeployment`, `getAutomlDeployments`, `deleteAutomlDeployment`.

→ Load [automl_deployments.md](./automl_deployments.md) for tool usage.

## When to load what

| If you need to: | Load: |
|---|---|
| Train models on a table, find model IDs, check training status | analysis (+ algorithms when choosing parameters) |
| Get one prediction for given input values | what-if |
| Score a whole table into an output table, regularly or on demand | deployments |
| Clean up a model or deployment | analysis / deployments |

## Typical workflows

**Train and predict:** `searchViews` (training table id) → `createAutomlAnalysis` → `getAutomlAnalysisDetails` (wait for `trainingStatus` to be completed, compare `score`, note `models[].id`) → `runAutomlWhatIf`.

**Deploy:** `getAutomlAnalysisDetails` (model id) → `createAutomlDeployment` → `runAutomlDeployment` → `getAutomlDeployments` (check `status`, `lastDeploymentTime`).

## Things to know
- The docs do not say whether training or a deployment run is finished when the call returns. Always confirm with `getAutomlAnalysisDetails` / `getAutomlDeployments`.
- Deployments write to an output table on every run (see the deployments reference); deleting models or deployments is treated as permanent. Confirm with the user first.
- `trainingTableId` / `inputTableId` come from `searchViews`; analysis, model and deployment IDs come from tool results, never guessed. All IDs are strings.
- Every tool takes an optional `orgId` (defaults to the configured organization); it is omitted in the reference files.
