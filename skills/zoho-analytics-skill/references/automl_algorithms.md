# AutoML — Algorithm Parameters

Reference for the `algorithms` object of `createAutomlAnalysis`: keys are algorithm names, values are objects of parameters. Every algorithm and every parameter is optional; the docs give **no defaults and no value ranges**, so send `{}` to use an algorithm with its own defaults, and set only parameters you have a reason to change. The docs group the algorithms by prediction type (below); use algorithms of the type you set in `predictionType`.

```json
{
    "decisionTreeClassification": { "maximumDepth": 4 },
    "randomForestClassification": { "maximumDepth": 5, "numberOfTrees": 100 }
}
```

Keys are case-sensitive and must belong to the `predictionType` you chose (wrong keys fail before the request is sent, with path `algorithms.<key>`).

Parameter types: `int` = whole number, `dec` = decimal number, `bool` = true/false. Send numbers as numbers.

---

## Regression (`predictionType: "REGRESSION"`)

| Algorithm key | Parameters |
|---|---|
| `decisionTreeRegression` | `minimumSampleSplit` (int, minimum data points to split a node), `maximumDepth` (int) |
| `randomForestRegression` | `minimumSampleSplit` (int), `maximumDepth` (int), `numberOfTrees` (int) |
| `olsRegression` | `intercept` (bool, learn a constant term), `allowAlternateModel` (bool, numerically stable fallback when the data is multicollinear or singular) |
| `lassoRegression` | `tolerance` (dec, stopping threshold), `shrinkage` (int), `maximumIterations` (int) |
| `ridgeRegression` | `shrinkage` (int) |
| `svmRegressor` | `epsilon` (dec, error zone that is not penalised), `softMargin` (dec, fit strictness), `tolerance` (dec), `epochs` (int, passes over the data) |
| `gradientBoostingRegression` | `lossFunction`, `maximumDepth` (int), `maximumNodes` (int, leaf nodes per tree), `nodeSize` (int, minimum points per leaf), `numberOfTrees` (int), `shrinkage` (dec, learning rate), `subSample` (dec, fraction of data per tree) |

`lossFunction` (gradient boosting, both types): `LEASTSQUARES`, `QUANTILE`, `LEASTABSOLUTEDEVIATION`, `HUBER`.

---

## Classification (`predictionType: "CLASSIFICATION"`)

| Algorithm key | Parameters |
|---|---|
| `decisionTreeClassification` | `minimumSampleSplit` (int), `maximumDepth` (int) |
| `randomForestClassification` | `minimumSampleSplit` (int), `maximumDepth` (int), `numberOfTrees` (int) |
| `gradientBoostingClassification` | same as `gradientBoostingRegression` |
| `adaptiveBoost` (AdaBoost) | `maximumDepth` (int), `maximumNodes` (int), `nodeSize` (int), `numberOfTrees` (int) |
| `logisticRegression` | `lambda` (dec, regularisation strength), `maximumIterations` (int), `tolerance` (dec) |
| `maxEntropy` (multinomial logistic) | `lambda` (dec), `maximumIterations` (int), `tolerance` (dec) |
| `linearDiscriminantAnalysis` | `tolerance` (dec) |

Spelling note: the Tool only accepts `decisionTreeClassification` / `decisionTreeRegression` (capital T). The lowercase-t spellings from the old docs are rewritten by the tool, but do not use them.

---

## Clustering (`predictionType: "CLUSTERING"`)

Clustering has no target column. Use either a fixed cluster count or a search up to a maximum, as the parameters allow.

| Algorithm key | Parameters |
|---|---|
| `kMeansPP` (K-means++) | `clustersCount` (int, fixed k), `kMax` (int, upper bound when searching for k), `chIndexBasedOptimalK` (bool, choose k with the Calinski-Harabasz index), `calculatePerformanceMetrics` (bool, compute cluster quality metrics) |
| `kModes` (categorical data) | `clustersCount` (int), `minimumClusterCount` (int), `maximumClusterCount` (int), `dissimilarityMeasure` |
| `kPrototypes` (mixed numeric and categorical data) | `clustersCount` (int), `kMax` (int), `chIndexBasedOptimalK` (bool), `gamma` (dec, weight of the categorical features) |
| `xMeans` | `kMax` (int), `maximumIterations` (int), `tolerance` (dec) |
| `gMeans` | `kMax` (int), `maximumIterations` (int), `tolerance` (dec) |

`dissimilarityMeasure` (`kModes`): `BINARY`, `GLOBAL_FREQUENCY`, `RELATIVE_FREQUENCY`, `JARO_WINKLER`, `LEVENSHTEIN`, `JACCARD`.

---

## Example

Regression with two algorithms:

```js
return await tools.createAutomlAnalysis({
    "workspaceId": "466206000000060001",
    "name": "Revenue forecast",
    "trainingTableId": "466206000000061002",
    "targetColumn": "Revenue",
    "predictionType": "REGRESSION",
    "features": ["Region", "Units", "Discount"],
    "serverOption": 1,
    "algorithms": {
        "randomForestRegression": { "numberOfTrees": 100, "maximumDepth": 6 },
        "ridgeRegression": {}
    }
})
```
