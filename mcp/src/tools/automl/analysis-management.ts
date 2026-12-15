import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, idResult, listResult } from "../../dtos";
import {
  orgIdArg,
  PREDICTION_TYPES,
  ServerOptionSchema,
  AlgorithmsSchema,
  normalizeAlgorithms,
  validateCreateAnalysis,
  AutomlAnalysisSummaryDto,
  AutomlAnalysisDto,
} from "./automl-schemas";

defineTool({
  name: "createAutomlAnalysis",
  description: `
    Use Case:
    1) Creates an AutoML analysis: configures a prediction task on a table and trains one model per chosen algorithm.
    2) Use this to predict a column (regression or classification) or to group rows (clustering) from historical data.

    Important Notes:
    1) trainingTableId is the ID of the table (view) holding the training data; use searchViews or getViewDetails to find it. features are column names of that table (at least 3, at most 100; the tool rejects fewer than 3).
    2) predictionType: REGRESSION predicts a number, CLASSIFICATION predicts a category, CLUSTERING groups rows. targetColumn is the column to predict and is required for REGRESSION and CLASSIFICATION; CLUSTERING does not predict a column.
    3) algorithms is an object keyed by algorithm name, each with optional parameters. Keys are case-sensitive (e.g. decisionTreeClassification, decisionTreeRegression) and must belong to the chosen predictionType; wrong keys are rejected before the request is sent, with path algorithms.<key>. No defaults are documented, so an empty object per algorithm ({}) is the way to ask for an algorithm without tuning it, and the documentation does not say whether at least one algorithm is required.
    4) The documentation does not say whether training finishes before this call returns. After creating, call getAutomlAnalysisDetails and check data.models[].trainingStatus before deploying or predicting. The model IDs (data.models[].id) are needed by createAutomlDeployment, runAutomlWhatIf and deleteAutomlModel.
    5) Training uses server resources chosen with serverOption (1 = 8GB, 2 = 16GB, 3 = 32GB). The documentation does not mention quotas or credits.
    6) The documentation does not say whether the returned id is the analysis ID, but it is the only id returned and is used as analysisId by the other AutoML tools.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - name (str): Name of the analysis, max 60 characters.
    - description (str | optional): Max 1000 characters.
    - trainingTableId (str): ID of the training table.
    - targetColumn (str | required for REGRESSION / CLASSIFICATION): Column to predict.
    - predictionType (str): REGRESSION, CLASSIFICATION or CLUSTERING.
    - features (list[str]): Feature column names (3-100).
    - serverOption (int): 1 = 8GB, 2 = 16GB, 3 = 32GB.
    - algorithms (object): Algorithms to train with optional parameters.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.analysisId: ID of the created analysis.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    name: z.string().min(1).max(60).describe("Name of the analysis, max 60 characters"),
    description: z.string().max(1000).optional().describe("Optional. Description, max 1000 characters"),
    trainingTableId: z.string().describe("ID of the table that holds the training data (from searchViews / getViewDetails)"),
    targetColumn: z.string().optional().describe("Column to predict. Required for REGRESSION and CLASSIFICATION; not used for CLUSTERING"),
    predictionType: z.enum(PREDICTION_TYPES).describe("REGRESSION (predict a number), CLASSIFICATION (predict a category) or CLUSTERING (group rows)"),
    features: z.array(z.string()).min(3).max(100).describe("Names of the training-table columns used as features (3 to 100)"),
    serverOption: ServerOptionSchema,
    algorithms: AlgorithmsSchema,
    orgId: orgIdArg,
  },
  returns: idResult("analysisId", "ID of the created AutoML analysis"),
  handler: async ({ workspaceId, name, description, trainingTableId, targetColumn, predictionType, features, serverOption, algorithms, orgId }) => {
    try {
      const normalizedAlgorithms = normalizeAlgorithms(algorithms);
      const issues = validateCreateAnalysis({ predictionType, targetColumn, algorithms: normalizedAlgorithms });
      if (issues.length > 0) {
        return fail(issues, 'Invalid arguments for "createAutomlAnalysis". Check the skill reference for valid algorithm keys per predictionType.');
      }
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const extra: Record<string, unknown> = {};
          if (description !== undefined) extra.description = description;
          if (targetColumn !== undefined) extra.targetColumn = targetColumn;
          const analysisId = await workspaceInst.createAutomlAnalysis(
            name, trainingTableId, predictionType, features, serverOption, normalizedAlgorithms, extra
          );
          return ok(
            { analysisId: String(analysisId) },
            `AutoML analysis '${name}' created. Use getAutomlAnalysisDetails with data.analysisId to check data.models[].trainingStatus and to get the model IDs.`
          );
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while creating the AutoML analysis");
    }
  },
});

defineTool({
  name: "getAutomlAnalyses",
  description: `
    Use Case:
    1) Lists the AutoML analyses in a workspace (id, name, prediction type, training table, draft flag).
    2) Use this to find an analysisId for the other AutoML tools.

    Important Notes:
    1) This is a summary list. Use getAutomlAnalysisDetails for features, status and the trained models (and their model IDs).
    2) No filters or pagination are documented.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.analyses: array of { id, name, predictionType, trainingTable, trainingTableId, isDraft }; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    orgId: orgIdArg,
  },
  returns: listResult("analyses", AutomlAnalysisSummaryDto),
  handler: async ({ workspaceId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const analyses = (await workspaceInst.getAutomlAnalysis()) as any[] | null | undefined;
          if (!analyses || analyses.length === 0) {
            return ok({ analyses: [], count: 0 }, "No AutoML analyses found in this workspace. Use createAutomlAnalysis to create one.");
          }
          return ok({ analyses, count: analyses.length }, `Found ${analyses.length} analysis(es). Use data.analyses[].id as analysisId with getAutomlAnalysisDetails.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the AutoML analyses");
    }
  },
});

defineTool({
  name: "getAutomlAnalysisDetails",
  description: `
    Use Case:
    1) Reads one AutoML analysis: prediction type, training table, target column, features, server size, status and its trained models.
    2) Use this to get model IDs (data.models[].id), compare model scores, check training status, or see which models are deployed.

    Important Notes:
    1) Each model has id, name, scoreParamName (e.g. "Classification Accuracy"), score (a string), trainingStatus, lastTrainingTime, algorithm (the algorithm key with the parameters used) and isDeployed.
    2) Use the model id as modelId in createAutomlDeployment, runAutomlWhatIf, getAutomlDeployments and deleteAutomlModel.
    3) Use getAutomlAnalyses to find the analysisId.
    4) While a model is still training, scoreParamName is null and score is "-"; wait for trainingStatus "Completed" before comparing scores.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - analysisId (str): The ID of the analysis.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data: the analysis object including data.models[].
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    analysisId: z.string().describe("The ID of the AutoML analysis (from getAutomlAnalyses / createAutomlAnalysis)"),
    orgId: orgIdArg,
  },
  returns: AutomlAnalysisDto,
  handler: async ({ workspaceId, analysisId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const analysis = await workspaceInst.getAutomlAnalysisDetails(analysisId);
          const models = Array.isArray(analysis?.models) ? analysis.models.length : 0;
          return ok(analysis, `Analysis has ${models} model(s). Use data.models[].id as modelId.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the AutoML analysis details");
    }
  },
});

defineTool({
  name: "deleteAutomlModel",
  description: `
    Use Case:
    1) Deletes one trained model from an AutoML analysis.

    Important Notes:
    1) The documentation says only "Delete a specific model from an AutoML analysis". It does not say whether the deletion is reversible or what happens to deployments of the model or to their output tables. Treat it as permanent and confirm with the user first.
    2) Use getAutomlAnalysisDetails to find the modelId (data.models[].id; isDeployed shows whether it is deployed) and getAutomlDeployments to see its deployments.
    3) This tool deletes a single model, not the analysis.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - analysisId (str): The ID of the analysis.
    - modelId (str): The ID of the model to delete.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    analysisId: z.string().describe("The ID of the AutoML analysis"),
    modelId: z.string().describe("The ID of the model to delete (from getAutomlAnalysisDetails data.models[].id). Treat as permanent"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, analysisId, modelId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.deleteAutomlAnalysisModel(analysisId, modelId);
          return ok(null, `Model '${modelId}' deleted from analysis '${analysisId}'.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while deleting the AutoML model");
    }
  },
});
