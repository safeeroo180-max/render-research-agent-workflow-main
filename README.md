# Render Research Agent

A Render Workflow for collecting and summarizing research sources.

## Tasks

- `search`: searches Wikipedia and optionally fetches user-provided URLs.
- `research`: runs search and creates a concise report. Set `RESEARCH_API_URL`
  and `RESEARCH_API_KEY` to use an OpenAI-compatible summarization API.
  `RESEARCH_MODEL` is optional and defaults to `gpt-4o-mini`.

## Local development

```bash
npm install
npm run typecheck
npm test
npm run build
npm run workflows:start
```

With the Render CLI, start the local task server and run a task:

```bash
render workflows dev -- npm run workflows:start
render workflows tasks start research --local
```
