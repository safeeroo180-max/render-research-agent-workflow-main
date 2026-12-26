import assert from "node:assert/strict";
import test from "node:test";
import {
  htmlToText,
  synthesizeReport,
  type ResearchRequest,
  type ResearchSource,
} from "../src/research.js";

test("htmlToText is exported for source normalization", () => {
  assert.equal(htmlToText("<p>Hello &amp; <b>world</b></p>"), "Hello & world");
});

test("synthesizeReport works without a model API", async () => {
  delete process.env.RESEARCH_API_URL;
  delete process.env.RESEARCH_API_KEY;

  const report = await synthesizeReport(
    { query: "renewable energy" },
    [
      {
        title: "Renewable energy",
        url: "https://example.com/renewable-energy",
        excerpt: "Renewable energy comes from natural sources.",
      },
    ],
  );

  assert.equal(report.query, "renewable energy");
  assert.match(report.summary, /Renewable energy/);
  assert.equal(report.sources.length, 1);
});
