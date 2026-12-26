export interface ResearchRequest {
  query: string;
  urls?: string[];
  maxSources?: number;
}

export interface ResearchSource {
  title: string;
  url: string;
  excerpt: string;
  publishedAt?: string;
}

export interface ResearchReport {
  query: string;
  summary: string;
  sources: ResearchSource[];
}

interface WikipediaSearchResult {
  title: string;
  pageid: number;
  snippet: string;
  timestamp?: string;
}

export function htmlToText(value: string): string {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchText(url: string, timeoutMs = 15_000): Promise<string> {
  const response = await fetch(url, {
    headers: { "User-Agent": "render-research-agent/1.0" },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch ${url}: ${response.status} ${response.statusText}`);
  }

  return response.text();
}

export async function searchSources(
  query: string,
  maxSources = 5,
): Promise<ResearchSource[]> {
  const limit = Math.max(1, Math.min(maxSources, 10));
  const searchUrl = new URL("https://en.wikipedia.org/w/api.php");
  searchUrl.searchParams.set("action", "query");
  searchUrl.searchParams.set("list", "search");
  searchUrl.searchParams.set("srsearch", query);
  searchUrl.searchParams.set("srlimit", String(limit));
  searchUrl.searchParams.set("format", "json");

  const payload = await fetchText(searchUrl.toString());
  const data = JSON.parse(payload) as {
    query?: { search?: WikipediaSearchResult[] };
  };

  return (data.query?.search ?? []).map((result) => ({
    title: result.title,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(
      result.title.replace(/ /g, "_"),
    )}`,
    excerpt: htmlToText(result.snippet),
    publishedAt: result.timestamp,
  }));
}

export async function fetchUrlSource(
  url: string,
  timeoutMs = 15_000,
): Promise<ResearchSource> {
  const html = await fetchText(url, timeoutMs);
  const titleMatch =
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ??
    html.match(/<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1];
  const descriptionMatch =
    html.match(/<meta[^>]+(?:name|property)=["'](?:description|og:description)["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    htmlMatch(html, /<p[^>]*>([\s\S]*?)<\/p>/i);

  return {
    title: htmlToText(titleMatch ?? new URL(url).hostname),
    url,
    excerpt: htmlToText(descriptionMatch ?? html).slice(0, 1500),
  };
}

function htmlMatch(html: string, pattern: RegExp): string | undefined {
  return html.match(pattern)?.[1];
}

export async function synthesizeReport(
  request: ResearchRequest,
  sources: ResearchSource[],
): Promise<ResearchReport> {
  const apiUrl = process.env.RESEARCH_API_URL;
  const apiKey = process.env.RESEARCH_API_KEY;
  const model = process.env.RESEARCH_MODEL ?? "gpt-4o-mini";

  if (apiUrl && apiKey) {
    const response = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        messages: [
          {
            role: "system",
            content:
              "You are a careful research assistant. Write a concise factual summary, distinguish uncertainty, and cite sources only with their URLs.",
          },
          {
            role: "user",
            content: `Research: ${request.query}\n\nSources:\n${sources
              .map(
                (source, index) =>
                  `[${index + 1}] ${source.title}\n${source.url}\n${source.excerpt}`,
              )
              .join("\n\n")}`,
          },
        ],
      }),
      signal: AbortSignal.timeout(60_000),
    });

    if (!response.ok) {
      throw new Error(
        `Research model request failed: ${response.status} ${response.statusText}`,
      );
    }

    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const summary = payload.choices?.[0]?.message?.content?.trim();
    if (summary) {
      return { query: request.query, summary, sources };
    }
  }

  const summary =
    sources.length === 0
      ? `No sources were found for "${request.query}".`
      : `Research findings for "${request.query}":\n\n${sources
          .map((source, index) => `${index + 1}. ${source.title} — ${source.excerpt}`)
          .join("\n\n")}`;

  return { query: request.query, summary, sources };
}
