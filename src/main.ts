import { task, type TaskContext } from "@renderinc/sdk/workflows";
import {
  fetchUrlSource,
  searchSources,
  synthesizeReport,
  type ResearchReport,
  type ResearchRequest,
  type ResearchSource,
} from "./research.js";

export const search = task(
  { name: "search", timeoutSeconds: 120, plan: "starter" },
  async (_ctx: TaskContext, request: ResearchRequest): Promise<ResearchSource[]> => {
    const maxSources = request.maxSources ?? 5;
    const requestedUrls = request.urls ?? [];
    const urlResults = await Promise.allSettled(
      requestedUrls
        .slice(0, maxSources)
        .map((url) => fetchUrlSource(url)),
    );
    const validUrlResults = urlResults
      .filter(
        (result): result is PromiseFulfilledResult<ResearchSource> =>
          result.status === "fulfilled",
      )
      .map((result) => result.value);
    const remaining = Math.max(0, maxSources - validUrlResults.length);
    let searched: ResearchSource[] = [];

    if (remaining > 0) {
      try {
        searched = await searchSources(request.query, remaining);
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Unknown source search error";
        console.warn(`Source search unavailable: ${message}`);
      }
    }

    return [...validUrlResults, ...searched].slice(0, maxSources);
  },
);

export const research = task(
  {
    name: "research",
    timeoutSeconds: 300,
    retry: {
      maxRetries: 2,
      waitDurationMs: 1_000,
      backoffScaling: 2,
    },
  },
  async (
    ctx: TaskContext,
    request: ResearchRequest,
  ): Promise<ResearchReport> => {
    if (!request.query.trim()) {
      throw new Error("Research query must not be empty.");
    }

    const sources = await ctx.run(search, request);
    return synthesizeReport(request, sources);
  },
);
