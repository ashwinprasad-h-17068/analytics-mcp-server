import { z } from "zod";
import { defineTool } from "../../tool-registry";
import { getAnalyticsClient, config } from "../../utils/apiUtil";
import { retryWithFallback } from "../../utils/common";
import { ok, fail, failFromError } from "../../response";

const DependentViewDto = z.looseObject({
  viewId: z.string(),
  viewName: z.string().nullish(),
  viewTypeId: z.number().nullish(),
  viewType: z.string().nullish().describe('Type name as returned by the API, e.g. "Query Table" (view lookups) or "QueryTable" (column lookups)'),
});

const DependentsDto = z
  .looseObject({
    objectType: z.string().describe('"view" or "column"'),
    objectId: z.string(),
    views: z.array(DependentViewDto).describe("Views (query tables, reports, ...) that depend on the object"),
    customFormulas: z
      .array(z.looseObject({ columnId: z.string(), columnName: z.string().nullish() }))
      .describe("Custom formula columns that use the column. Always empty for a view lookup (not returned by the API there)"),
    aggregateFormulas: z
      .array(
        z.looseObject({
          formulaId: z.string(),
          formulaName: z.string().nullish(),
          parentViewName: z.string().nullish(),
          parentViewId: z.string().nullish(),
        })
      )
      .describe("Aggregate formulas that use the column. Always empty for a view lookup (not returned by the API there)"),
    count: z.number().describe("Total number of dependents across the three lists"),
  })
  .meta({ id: "Dependents", description: "Objects that depend on a view or a column" });

const asArray = (v: unknown): any[] => (Array.isArray(v) ? v : []);

defineTool({
  name: "getDependents",
  description: `
    Use Case:
    1) Finds what depends on a view or on a column, so you can judge the impact of changing or deleting it.
    2) Use this BEFORE deleteView, deleteColumn (its deleteDependentViews option also deletes dependents), changing a column, or editing a table or query table that other objects are built on.

    Important Notes:
    1) objectType "view": objectId is the view id; lists the views that depend on it. The API returns views only here, so customFormulas and aggregateFormulas are always empty for a view; that does not mean no formulas use it.
    2) objectType "column": objectId is the column id AND viewId (the view that owns the column) is required, because column ids are scoped to a view. Lists the views, custom formula columns and aggregate formulas that use the column.
    3) Find view ids with searchViews or getViewDetails; column ids with getViewDetails (or the table's column details). viewId is ignored when objectType is "view".
    4) The documentation does not say whether dependents are direct only or also indirect, nor whether results are limited. The two endpoints name the view type differently (viewType "Query Table" vs "QueryTable"); the value is returned as the API sends it.
    5) Read-only: nothing is changed.

    Arguments:
    - workspaceId (str): The ID of the workspace.
    - objectType (str): "view" or "column".
    - objectId (str): The view id or the column id.
    - viewId (str | optional): Required for objectType "column": the id of the view that owns the column.
    - orgId (str | optional): The ID of the organization. Defaults to config.ORGID if not provided.

    Returns:
    - data: { objectType, objectId, views[], customFormulas[], aggregateFormulas[], count }.
  `,
  args: {
    workspaceId: z.string().describe("The ID of the workspace"),
    objectType: z.enum(["view", "column"]).describe('What to look up: "view" or "column"'),
    objectId: z.string().describe("The ID of the view (objectType view) or of the column (objectType column)"),
    viewId: z.string().optional().describe('Required when objectType is "column": the ID of the view that owns the column. Ignored for "view"'),
    orgId: z
      .string()
      .optional()
      .describe("The ID of the organization. Defaults to config.ORGID if not provided"),
  },
  returns: DependentsDto,
  handler: async ({ workspaceId, objectType, objectId, viewId, orgId }) => {
    try {
      if (objectType === "column" && !viewId) {
        return fail({
          message: "viewId (the ID of the view that owns the column) is required when objectType is 'column'.",
          path: "viewId",
        });
      }
      if (!orgId) orgId = config.ORGID || "";
      return await retryWithFallback(
        [orgId],
        workspaceId,
        "WORKSPACE",
        async (org_id, workspace) => {
          const ac = getAnalyticsClient();
          let views: any[] = [];
          let customFormulas: any[] = [];
          let aggregateFormulas: any[] = [];
          if (objectType === "view") {
            const viewInst = ac.getViewInstance(org_id, workspace, objectId);
            views = asArray(await viewInst.getViewDependents());
          } else {
            const viewInst = ac.getViewInstance(org_id, workspace, viewId as string);
            const result = await viewInst.getColumnDependents(objectId);
            // The column endpoint names the type "reportType"; expose it as viewType too, keeping the original field.
            views = asArray(result?.views).map((v) => ({ ...v, viewType: v.viewType ?? v.reportType }));
            customFormulas = asArray(result?.customFormulas);
            aggregateFormulas = asArray(result?.aggregateFormulas);
          }
          const count = views.length + customFormulas.length + aggregateFormulas.length;
          const data = { objectType, objectId, views, customFormulas, aggregateFormulas, count };
          return ok(
            data,
            count === 0
              ? `Nothing depends on this ${objectType}.` + (objectType === "view" ? " (This lookup reports dependent views only.)" : "")
              : `Found ${count} dependent(s) of this ${objectType}. Changing or deleting it affects them.`
          );
        },
        workspaceId
      );
    } catch (err) {
      return failFromError(err, "An error occurred while fetching the dependents");
    }
  },
});
