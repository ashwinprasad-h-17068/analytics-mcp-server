import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, failFromError } from "../../response";
import { orgIdArg, AutomlWhatIfDto } from "./automl-schemas";

defineTool({
  name: "runAutomlWhatIf",
  description: `
    Use Case:
    1) Gets an on-the-fly prediction from a trained AutoML model for one set of input values ("what if" analysis).
    2) Use this to answer "what would the model predict if Region = East and Sales = 1000?" without deploying the model or writing any table.

    Important Notes:
    1) features maps feature column names to values. Use the feature names listed in getAutomlAnalysisDetails (data.features); the documentation does not say whether every feature is required, so provide all of them.
    2) Values are sent as strings (the documentation types them as String); numbers are converted.
    3) Get modelId from getAutomlAnalysisDetails (data.models[].id); the model's trainingStatus should be completed.
    4) The response holds a single predicted value (data.predictions) and the name of the predicted column (data.targetColumn). No probabilities or per-class scores are documented, and the input values are not echoed back.
    5) This only reads the model; it does not change any data. For scoring a whole table use createAutomlDeployment and runAutomlDeployment.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - analysisId (str): The ID of the analysis.
    - modelId (str): The ID of the trained model.
    - features (object): Feature column name -> value.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.predictions: the predicted value; data.targetColumn: the predicted column name.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    analysisId: z.string().describe("The ID of the AutoML analysis"),
    modelId: z.string().describe("The ID of the trained model (from getAutomlAnalysisDetails data.models[].id)"),
    features: z
      .record(z.string(), z.union([z.string(), z.number(), z.boolean()]))
      .describe('Feature column name -> input value, e.g. { "Region": "East", "Sales": 1000 }. Use the analysis\' feature column names'),
    orgId: orgIdArg,
  },
  returns: AutomlWhatIfDto,
  handler: async ({ workspaceId, analysisId, modelId, features, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      const stringFeatures: Record<string, string> = {};
      for (const [k, v] of Object.entries(features)) stringFeatures[k] = String(v);
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          const result = await workspaceInst.automlAnalysisPrediction(analysisId, modelId, stringFeatures);
          return ok(result, "Prediction generated. data.predictions is the predicted value for data.targetColumn.");
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while running the what-if prediction");
    }
  },
});
