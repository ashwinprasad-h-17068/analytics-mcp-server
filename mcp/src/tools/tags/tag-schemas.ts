import { z } from "zod";

export const TagDto = z
  .looseObject({
    id: z.string().describe("Tag ID"),
    name: z.string(),
    colorCode: z.string().nullish().describe("Hex color of the tag, e.g. #FF0000"),
  })
  .meta({ id: "Tag", description: "A tag defined in a workspace" });

export const TaggedViewDto = z
  .looseObject({
    viewId: z.string().describe("View ID"),
    viewName: z.string().describe("View name"),
    viewType: z.string().nullish().describe("View type as returned by the API, e.g. AnalysisView, Pivot, Dashboard"),
  })
  .meta({ id: "TaggedView", description: "A view that carries a given tag" });

/** Builds an object with only the defined values, so `undefined` never reaches the API. */
export function pickDefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const out: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) (out as Record<string, unknown>)[k] = v;
  }
  return out;
}
