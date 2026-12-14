import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";
import { NoData, listResult } from "../../dtos";
import {
  orgIdArg,
  IMPORT_TYPES,
  ServerOptionSchema,
  ScheduleDetailsSchema,
  AutomlDeploymentDto,
} from "./automl-schemas";

const CreatedDeploymentDto = z
  .object({
    deploymentId: z.string().describe("ID of the new deployment (use with runAutomlDeployment / deleteAutomlDeployment)"),
    outputTableId: z.string().nullish().describe("ID of the output table the predictions are written to"),
  })
  .meta({ id: "AutomlCreatedDeployment", description: "The deployment and output table that were created" });

defineTool({
  name: "createAutomlDeployment",
  description: `
    Use Case:
    1) Deploys a trained AutoML model: reads rows from an input table, predicts, and writes the results to an output table, on a schedule.
    2) Use this to score a whole table regularly. For a single ad-hoc prediction use runAutomlWhatIf instead.

    Important Notes:
    1) This creates an output table named outputTable in the workspace (its ID is returned in data.outputTableId) and writes to it on every run. importType decides how: APPEND adds the new predictions, TRUNCATEADD empties the table first and then adds, UPDATEADD updates rows that match on matchingColumns and adds the rest. The documentation does not describe the output table schema beyond outputColumns and predictionColumn.
    2) matchingColumns is required when importType is UPDATEADD (checked before the call).
    3) scheduleDetails is required. Use { "calendarFrequency": "none" } for no schedule and trigger runs manually with runAutomlDeployment. Otherwise set calendarFrequency (hourly / daily / weekly / monthly) with the optional interval, hour, minute, weekDay (1 = Sunday ... 7 = Saturday) and monthDay (1-31, or 99 for the last day). The documentation does not say which of these are needed for which frequency, nor what timezone applies when timezone is omitted.
    4) Get modelId from getAutomlAnalysisDetails (data.models[].id) and use a model whose trainingStatus is completed. inputTableId comes from searchViews / getViewDetails. outputColumns (1-100) are columns of the input table to carry into the output table; predictionColumn is the column that receives the prediction.
    5) Creating a deployment does not appear to run it immediately; use runAutomlDeployment to run it now. The documentation does not say whether the first run happens automatically.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - analysisId (str): The ID of the analysis.
    - modelId (str): The ID of the model to deploy.
    - inputTableId (str): ID of the table to score.
    - outputTable (str): Name of the output table that receives the predictions.
    - outputColumns (list[str]): Input-table columns to include in the output (1-100).
    - predictionColumn (str): Name of the column that holds the prediction.
    - serverOption (int): 1 = 8GB, 2 = 16GB, 3 = 32GB.
    - importType (str): APPEND, TRUNCATEADD or UPDATEADD.
    - matchingColumns (list[str] | optional): Required for UPDATEADD.
    - timezone (str | optional): e.g. "Asia/Kolkata", "UTC".
    - scheduleDetails (object): The schedule.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.deploymentId and data.outputTableId.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    analysisId: z.string().describe("The ID of the AutoML analysis"),
    modelId: z.string().describe("The ID of the trained model to deploy (from getAutomlAnalysisDetails data.models[].id)"),
    inputTableId: z.string().describe("ID of the table whose rows are scored (from searchViews / getViewDetails)"),
    outputTable: z.string().describe("Name of the output table that receives the predictions (it is created)"),
    outputColumns: z.array(z.string()).min(1).max(100).describe("Input-table column names to include in the output table (1 to 100)"),
    predictionColumn: z.string().describe("Name of the column that holds the prediction"),
    serverOption: ServerOptionSchema,
    importType: z.enum(IMPORT_TYPES).describe("How results are written on every run: APPEND (add), TRUNCATEADD (empty the table, then add) or UPDATEADD (update matching rows, add new ones)"),
    matchingColumns: z.array(z.string()).min(1).optional().describe("Optional. Column names used to match existing rows. Required when importType is UPDATEADD"),
    timezone: z.string().optional().describe('Optional. Time zone of the schedule, e.g. "Asia/Kolkata" or "UTC"'),
    scheduleDetails: ScheduleDetailsSchema,
    orgId: orgIdArg,
  },
  returns: CreatedDeploymentDto,
  handler: async ({ workspaceId, analysisId, modelId, inputTableId, outputTable, outputColumns, predictionColumn, serverOption, importType, matchingColumns, timezone, scheduleDetails, orgId }) => {
    try {
      if (importType === "UPDATEADD" && (!matchingColumns || matchingColumns.length === 0)) {
        return fail({ message: "matchingColumns is required when importType is UPDATEADD.", path: "matchingColumns" });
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
          if (matchingColumns !== undefined) extra.matchingColumns = matchingColumns;
          if (timezone !== undefined) extra.timezone = timezone;
          const created = await workspaceInst.createAutomlAnalysisDeployment(
            analysisId, modelId, inputTableId, outputTable, outputColumns, predictionColumn, serverOption, importType, scheduleDetails, extra
          );
          const d = Array.isArray(created) ? created[0] : created;
          return ok(
            { deploymentId: String(d?.deploymentId), outputTableId: d?.outputTableId !== undefined ? String(d.outputTableId) : undefined },
            "Deployment created. Use data.deploymentId with runAutomlDeployment to run it now; data.outputTableId is the output table."
          );
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while creating the AutoML deployment");
    }
  },
});

defineTool({
  name: "runAutomlDeployment",
  description: `
    Use Case:
    1) Runs an AutoML deployment now, instead of waiting for its schedule: the model scores the input table and writes the results to the output table.

    Important Notes:
    1) This WRITES to the deployment's output table according to its importType (APPEND adds rows, TRUNCATEADD empties the table first, UPDATEADD updates and adds). Confirm with the user before running a deployment whose output table matters.
    2) The documentation does not say whether the run has finished when the call returns, and the call returns no data. Check getAutomlDeployments (data.deployments[].status and lastDeploymentTime) afterwards.
    3) Get deploymentId from createAutomlDeployment (data.deploymentId) or getAutomlDeployments.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - analysisId (str): The ID of the analysis.
    - deploymentId (str): The ID of the deployment to run.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    analysisId: z.string().describe("The ID of the AutoML analysis"),
    deploymentId: z.string().describe("The ID of the deployment to run (from createAutomlDeployment / getAutomlDeployments)"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, analysisId, deploymentId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.deployAutomlAnalysis(analysisId, deploymentId);
          return ok(null, `Deployment '${deploymentId}' triggered. Check getAutomlDeployments for status and lastDeploymentTime.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while running the AutoML deployment");
    }
  },
});

defineTool({
  name: "getAutomlDeployments",
  description: `
    Use Case:
    1) Lists the deployments of a trained AutoML model: input and output tables, status, last run time, output columns, prediction column, import type.
    2) Use this to find a deploymentId, to check whether a run succeeded, or to see what a model is deployed to.

    Important Notes:
    1) Get modelId from getAutomlAnalysisDetails (data.models[].id; isDeployed shows which models have deployments).
    2) The documentation shows deployments as a single object rather than a list; this tool always returns a list, so one deployment arrives as an array with one item. Whether a model can have several deployments is not stated.
    3) importType and status are returned as the API formats them (for example lowercase "truncateadd", "success").

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - analysisId (str): The ID of the analysis.
    - modelId (str): The ID of the model.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data.deployments: array of deployments; data.count.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    analysisId: z.string().describe("The ID of the AutoML analysis"),
    modelId: z.string().describe("The ID of the model (from getAutomlAnalysisDetails data.models[].id)"),
    orgId: orgIdArg,
  },
  returns: listResult("deployments", AutomlDeploymentDto),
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
          const raw = await workspaceInst.getDeploymentDetails(analysisId, modelId);
          const deployments: any[] = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Object.keys(raw).length > 0 ? [raw] : [];
          if (deployments.length === 0) {
            return ok({ deployments: [], count: 0 }, "This model has no deployments. Use createAutomlDeployment to create one.");
          }
          return ok({ deployments, count: deployments.length }, `Found ${deployments.length} deployment(s). Use data.deployments[].deploymentId with runAutomlDeployment or deleteAutomlDeployment.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the AutoML deployments");
    }
  },
});

defineTool({
  name: "deleteAutomlDeployment",
  description: `
    Use Case:
    1) Deletes an AutoML deployment, which stops its scheduled runs.

    Important Notes:
    1) The documentation says only "Delete an AutoML analysis deployment". It does not say whether the deletion is reversible or whether the output table and its data are deleted too. Treat it as permanent, do not assume the output table survives, and confirm with the user first.
    2) Get deploymentId from getAutomlDeployments or createAutomlDeployment. The model ID is not needed.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - analysisId (str): The ID of the analysis.
    - deploymentId (str): The ID of the deployment to delete.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - null on success.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    analysisId: z.string().describe("The ID of the AutoML analysis"),
    deploymentId: z.string().describe("The ID of the deployment to delete (from getAutomlDeployments). Treat as permanent"),
    orgId: orgIdArg,
  },
  returns: NoData,
  handler: async ({ workspaceId, analysisId, deploymentId, orgId }) => {
    try {
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          const workspaceInst = ac.getWorkspaceInstance(org_id, workspace);
          await workspaceInst.deleteAutomlAnalysisDeployment(analysisId, deploymentId);
          return ok(null, `Deployment '${deploymentId}' deleted.`);
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while deleting the AutoML deployment");
    }
  },
});
