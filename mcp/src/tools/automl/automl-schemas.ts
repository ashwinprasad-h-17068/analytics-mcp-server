import { z } from "zod";

export const orgIdArg = z
  .string()
  .optional()
  .describe("The ID of the organization. Defaults to config.ORGID if not provided");

// ---- Request schemas ----

export const PREDICTION_TYPES = ["REGRESSION", "CLASSIFICATION", "CLUSTERING"] as const;

/** 1 = 8GB, 2 = 16GB, 3 = 32GB (the documentation lists exactly these values). */
export const ServerOptionSchema = z
  .union([z.literal(1), z.literal(2), z.literal(3)])
  .describe("Server memory used for the job: 1 = 8GB, 2 = 16GB, 3 = 32GB");

const int = (d: string) => z.number().int().optional().describe(d);
const dec = (d: string) => z.number().optional().describe(d);
const bool = (d: string) => z.boolean().optional().describe(d);

const LOSS_FUNCTIONS = ["LEASTSQUARES", "QUANTILE", "LEASTABSOLUTEDEVIATION", "HUBER"] as const;
const DISSIMILARITY = ["BINARY", "GLOBAL_FREQUENCY", "RELATIVE_FREQUENCY", "JARO_WINKLER", "LEVENSHTEIN", "JACCARD"] as const;

const decisionTree = z
  .looseObject({
    minimumSampleSplit: int("Minimum number of data points needed to split a node"),
    maximumDepth: int("Maximum depth of the tree"),
  });

const randomForest = z
  .looseObject({
    minimumSampleSplit: int("Minimum number of data points needed to split a node (per tree)"),
    maximumDepth: int("Maximum depth of each tree"),
    numberOfTrees: int("Number of trees in the forest"),
  });

const gradientBoosting = z
  .looseObject({
    lossFunction: z.enum(LOSS_FUNCTIONS).optional().describe("Loss function"),
    maximumDepth: int("Tree depth"),
    maximumNodes: int("Maximum leaf nodes per tree"),
    nodeSize: int("Minimum data points per leaf"),
    numberOfTrees: int("Total number of trees"),
    shrinkage: dec("Learning rate"),
    subSample: dec("Fraction of the data used per tree"),
  });

export type PredictionType = (typeof PREDICTION_TYPES)[number];

/** Valid algorithm keys per prediction type (the API rejects any other key). */
export const ALGORITHM_KEYS_BY_TYPE: Record<PredictionType, readonly string[]> = {
  REGRESSION: [
    "decisionTreeRegression", "randomForestRegression", "olsRegression", "lassoRegression",
    "ridgeRegression", "svmRegressor", "gradientBoostingRegression",
  ],
  CLASSIFICATION: [
    "decisionTreeClassification", "randomForestClassification", "gradientBoostingClassification", "adaptiveBoost",
    "logisticRegression", "maxEntropy", "linearDiscriminantAnalysis",
  ],
  CLUSTERING: ["kMeansPP", "kModes", "kPrototypes", "xMeans", "gMeans"],
};

/** Lowercase spellings that used to be documented; the API only accepts the camel-case ones. */
const LEGACY_ALGORITHM_KEYS: Record<string, string> = {
  decisiontreeClassification: "decisionTreeClassification",
  decisiontreeRegression: "decisionTreeRegression",
};

export function normalizeAlgorithms(algorithms: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(algorithms)) out[LEGACY_ALGORITHM_KEYS[key] ?? key] = value;
  return out;
}

/** Cross-field checks for createAutomlAnalysis that the per-field arg schema cannot express. */
export function validateCreateAnalysis(args: {
  predictionType: PredictionType;
  targetColumn?: string;
  algorithms: Record<string, unknown>;
}): { message: string; path: string }[] {
  const issues: { message: string; path: string }[] = [];
  if (args.predictionType !== "CLUSTERING" && !args.targetColumn) {
    issues.push({
      message: `Validation failed - targetColumn is required when predictionType is ${args.predictionType}`,
      path: "targetColumn",
    });
  }
  const valid = ALGORITHM_KEYS_BY_TYPE[args.predictionType];
  for (const key of Object.keys(args.algorithms)) {
    if (!valid.includes(key)) {
      issues.push({
        message: `Validation failed - '${key}' is not a ${args.predictionType} algorithm. Valid keys: ${valid.join(", ")}`,
        path: `algorithms.${key}`,
      });
    }
  }
  return issues;
}

/**
 * Algorithms to train, keyed by algorithm name. Every key and every parameter is optional (the documentation
 * gives no defaults or ranges). Keys are checked against predictionType by createAutomlAnalysis.
 */
export const AlgorithmsSchema = z
  .looseObject({
    // Regression
    decisionTreeRegression: decisionTree.optional().describe("Regression. Decision tree"),
    randomForestRegression: randomForest.optional().describe("Regression. Random forest"),
    olsRegression: z
      .looseObject({
        intercept: bool("Whether to learn a constant term"),
        allowAlternateModel: bool("Allow a numerically stable fallback on multicollinearity or singular matrices"),
      })
      .optional()
      .describe("Regression. Ordinary least squares"),
    lassoRegression: z
      .looseObject({
        tolerance: dec("Stopping threshold"),
        shrinkage: int("How strongly coefficients are pushed toward zero"),
        maximumIterations: int("Training step cap"),
      })
      .optional()
      .describe("Regression. Lasso"),
    ridgeRegression: z
      .looseObject({ shrinkage: int("How strongly coefficients are pushed toward zero") })
      .optional()
      .describe("Regression. Ridge"),
    svmRegressor: z
      .looseObject({
        epsilon: dec("Error zone that is not penalised"),
        softMargin: dec("Fit strictness"),
        tolerance: dec("Stopping threshold"),
        epochs: int("Passes over the training data"),
      })
      .optional()
      .describe("Regression. Support vector machine"),
    gradientBoostingRegression: gradientBoosting.optional().describe("Regression. Gradient boosting"),
    // Classification
    gradientBoostingClassification: gradientBoosting.optional().describe("Classification. Gradient boosting"),
    adaptiveBoost: z
      .looseObject({
        maximumDepth: int("Tree depth"),
        maximumNodes: int("Maximum leaf nodes per tree"),
        nodeSize: int("Minimum data points per leaf"),
        numberOfTrees: int("Number of trees"),
      })
      .optional()
      .describe("Classification. AdaBoost"),
    decisionTreeClassification: decisionTree.optional().describe("Classification. Decision tree"),
    randomForestClassification: randomForest.optional().describe("Classification. Random forest"),
    logisticRegression: z
      .looseObject({
        lambda: dec("Regularisation strength"),
        maximumIterations: int("Maximum iterations"),
        tolerance: dec("Stopping threshold"),
      })
      .optional()
      .describe("Classification. Logistic regression"),
    linearDiscriminantAnalysis: z
      .looseObject({ tolerance: dec("Stopping threshold") })
      .optional()
      .describe("Classification. Linear discriminant analysis"),
    maxEntropy: z
      .looseObject({
        lambda: dec("Regularisation strength"),
        maximumIterations: int("Maximum iterations"),
        tolerance: dec("Stopping threshold"),
      })
      .optional()
      .describe("Classification. Maximum entropy (multinomial logistic)"),
    // Clustering
    kMeansPP: z
      .looseObject({
        clustersCount: int("Fixed number of clusters (k)"),
        kMax: int("Upper bound when searching for k"),
        chIndexBasedOptimalK: bool("Choose k automatically using the Calinski-Harabasz index"),
        calculatePerformanceMetrics: bool("Compute cluster quality metrics after training"),
      })
      .optional()
      .describe("Clustering. K-means++"),
    kModes: z
      .looseObject({
        clustersCount: int("Fixed number of clusters"),
        minimumClusterCount: int("Lower bound when searching for the cluster count"),
        maximumClusterCount: int("Upper bound when searching for the cluster count"),
        dissimilarityMeasure: z.enum(DISSIMILARITY).optional().describe("Dissimilarity measure for categorical data"),
      })
      .optional()
      .describe("Clustering. K-modes (categorical data)"),
    kPrototypes: z
      .looseObject({
        clustersCount: int("Fixed number of clusters (k)"),
        kMax: int("Upper bound when searching for k"),
        chIndexBasedOptimalK: bool("Choose k automatically using the Calinski-Harabasz index"),
        gamma: dec("Weight of the categorical features"),
      })
      .optional()
      .describe("Clustering. K-prototypes (mixed numeric and categorical data)"),
    xMeans: z
      .looseObject({
        kMax: int("Upper bound for k"),
        maximumIterations: int("Maximum iterations"),
        tolerance: dec("Stopping threshold"),
      })
      .optional()
      .describe("Clustering. X-means"),
    gMeans: z
      .looseObject({
        kMax: int("Upper bound for k"),
        maximumIterations: int("Maximum iterations"),
        tolerance: dec("Stopping threshold"),
      })
      .optional()
      .describe("Clustering. G-means"),
  })
  .describe(
    "Algorithms to train, keyed by algorithm name, each with its optional parameters, e.g. { randomForestClassification: { maximumDepth: 5, numberOfTrees: 100 } }. See the skill reference for all keys."
  );

export const IMPORT_TYPES = ["APPEND", "TRUNCATEADD", "UPDATEADD"] as const;

export const ScheduleDetailsSchema = z
  .looseObject({
    calendarFrequency: z
      .enum(["none", "hourly", "daily", "weekly", "monthly"])
      .describe('How often the deployment runs. "none" = never on a schedule (run it manually with runAutomlDeployment)'),
    interval: z.number().int().optional().describe("Optional. Repeat every N units of calendarFrequency, e.g. hourly + interval 3 = every 3 hours"),
    hour: z.number().int().min(0).max(23).optional().describe("Optional. Hour of day, 0-23"),
    hourInterval: z.number().int().optional().describe("Optional. Hour interval 'when applicable' (the documentation does not say when)"),
    minute: z.number().int().min(0).max(59).optional().describe("Optional. Minute, 0-59"),
    weekDay: z.number().int().min(1).max(7).optional().describe("Optional. Day of week, 1 = Sunday ... 7 = Saturday"),
    monthDay: z
      .number()
      .int()
      .refine((n) => (n >= 1 && n <= 31) || n === 99, "monthDay must be 1-31, or 99 for the last day of the month")
      .optional()
      .describe("Optional. Day of month, 1-31, or 99 for the last day of the month"),
  })
  .describe('Run schedule. Use { "calendarFrequency": "none" } for no schedule');

// ---- Response DTOs ----

export const AutomlAnalysisSummaryDto = z
  .looseObject({
    id: z.string().describe("Analysis ID"),
    name: z.string(),
    predictionType: z.string().nullish(),
    trainingTable: z.string().nullish().describe("Name of the training table"),
    trainingTableId: z.string().nullish(),
    isDraft: z.boolean().nullish(),
  })
  .meta({ id: "AutomlAnalysisSummary", description: "An AutoML analysis in a workspace (list entry)" });

export const AutomlModelDto = z
  .looseObject({
    id: z.string().describe("Model ID (use as modelId)"),
    name: z.string().nullish(),
    scoreParamName: z.string().nullish().describe('Name of the score metric, e.g. "Classification Accuracy"'),
    score: z.string().nullish().describe("Score value, returned as a string"),
    trainingStatus: z.string().nullish().describe('e.g. "Completed"'),
    lastTrainingTime: z.string().nullish().describe('Formatted date string, e.g. "28 Jan 2026 20:31:24"'),
    algorithm: z.looseObject({}).nullish().describe("Algorithm key with the parameters it was trained with"),
    isDeployed: z.boolean().nullish(),
  })
  .meta({ id: "AutomlModel", description: "A trained model of an AutoML analysis" });

export const AutomlAnalysisDto = z
  .looseObject({
    id: z.string(),
    name: z.string(),
    predictionType: z.string().nullish(),
    trainingTable: z.string().nullish(),
    trainingTableId: z.string().nullish(),
    targetColumn: z.string().nullish(),
    features: z.array(z.string()).nullish(),
    stack: z.string().nullish().describe('Server size, e.g. "8 GB"'),
    status: z.string().nullish().describe('e.g. "Success"'),
    models: z.array(AutomlModelDto).nullish(),
  })
  .meta({ id: "AutomlAnalysis", description: "An AutoML analysis with its trained models" });

export const AutomlDeploymentDto = z
  .looseObject({
    deploymentId: z.string(),
    analysisId: z.string().nullish(),
    inputTable: z.string().nullish(),
    inputTableId: z.string().nullish(),
    outputTable: z.string().nullish(),
    outputTableId: z.string().nullish(),
    status: z.string().nullish().describe('e.g. "success"'),
    lastDeploymentTime: z.string().nullish().describe('Formatted date string, e.g. "06 Jan 2026 18:47:22"'),
    outputColumns: z.array(z.string()).nullish(),
    predictionColumn: z.string().nullish(),
    stack: z.string().nullish(),
    importType: z.string().nullish().describe('e.g. "truncateadd"'),
  })
  .meta({ id: "AutomlDeployment", description: "A deployment of an AutoML model" });

export const AutomlWhatIfDto = z
  .looseObject({
    predictions: z.string().nullish().describe("The predicted value for the target column"),
    targetColumn: z.string().nullish().describe("Name of the predicted column"),
  })
  .meta({ id: "AutomlWhatIfResult", description: "Result of a what-if prediction" });
