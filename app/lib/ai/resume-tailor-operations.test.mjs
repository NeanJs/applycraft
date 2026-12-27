import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import ts from "typescript";

function toModuleUrl(source) {
  return `data:text/javascript;base64,${Buffer.from(source).toString("base64")}`;
}

function compile(source) {
  return ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
}

const plansSource = readFileSync(
  new URL("../billing/plans.ts", import.meta.url),
  "utf8",
);
const plansUrl = toModuleUrl(compile(plansSource));
const operationsSource = compile(
  readFileSync(new URL("./resume-tailor-operations.ts", import.meta.url), "utf8"),
).replaceAll('"@/app/lib/billing/plans"', JSON.stringify(plansUrl));
const operations = await import(toModuleUrl(operationsSource));
const generatorPreferencesSource = compile(
  readFileSync(new URL("./generator-preferences.ts", import.meta.url), "utf8"),
);
const generatorPreferencesUrl = toModuleUrl(generatorPreferencesSource);
const optionsSource = compile(
  readFileSync(new URL("./cover-letter-options.ts", import.meta.url), "utf8"),
).replaceAll(
  '"./generator-preferences"',
  JSON.stringify(generatorPreferencesUrl),
);
const options = await import(toModuleUrl(optionsSource));
const hashSource = compile(
  readFileSync(new URL("./request-hash.ts", import.meta.url), "utf8"),
);
const requestHash = await import(toModuleUrl(hashSource));

describe("Resume Tailor operation selection", () => {
  it("defaults to resume tailoring selected and cover letter unselected", () => {
    assert.deepEqual(operations.DEFAULT_TAILOR_OPERATIONS, {
      resume: true,
      coverLetter: false,
    });
  });

  it("calculates resume, cover-letter, and combined credit costs", () => {
    assert.equal(
      operations.getTailorOperationCostSummary(
        { resume: true, coverLetter: false },
        10,
      ).totalCost,
      3,
    );
    assert.equal(
      operations.getTailorOperationCostSummary(
        { resume: false, coverLetter: true },
        10,
      ).totalCost,
      2,
    );
    assert.equal(
      operations.getTailorOperationCostSummary(
        { resume: true, coverLetter: true },
        10,
      ).totalCost,
      5,
    );
  });

  it("reports an insufficient-credit shortfall without allowing the operation", () => {
    const summary = operations.getTailorOperationCostSummary(
      { resume: true, coverLetter: true },
      4,
    );

    assert.equal(summary.shortfall, 1);
    assert.equal(summary.remaining, -1);
    assert.equal(summary.canAfford, false);
  });

  it("preserves the successful resume result when cover-letter generation fails", async () => {
    const previous = {
      optimizedResume: { name: "Candidate" },
      coverLetter: "Previously generated letter",
      coverLetterPending: false,
    };
    const result = await operations.generateCoverLetterPreservingResult(
      previous,
      async () => {
        throw new Error("Generation failed");
      },
    );

    assert.equal(result.result, previous);
    assert.match(result.error.message, /Generation failed/);
  });

  it("replaces a cover letter only with a non-empty successful result", async () => {
    const previous = { coverLetter: "Previous letter" };
    const generated = await operations.generateCoverLetterPreservingResult(
      previous,
      async () => "Updated letter",
    );
    const empty = await operations.generateCoverLetterPreservingResult(
      previous,
      async () => "  ",
    );

    assert.equal(generated.result.coverLetter, "Updated letter");
    assert.equal(generated.result.coverLetterPending, false);
    assert.equal(empty.result, previous);
    assert.match(empty.error.message, /empty/);
  });

  it("uses a cache hit normally but bypasses it for an explicit regeneration", () => {
    assert.equal(operations.shouldUseCoverLetterCache({ coverLetter: "A" }, false), true);
    assert.equal(operations.shouldUseCoverLetterCache({ coverLetter: "A" }, true), false);
    assert.equal(operations.shouldUseCoverLetterCache(null, false), false);
  });
});

describe("Cover letter preferences and cache identity", () => {
  it("fills omitted preferences with the safe defaults", () => {
    const result = options.normalizeCoverLetterPreferences(undefined);
    assert.equal(result.ok, true);
    assert.deepEqual(result.preferences, {
      tone: "professional",
      length: "standard",
      emphasis: "balanced",
      additionalContext: "",
    });
  });

  it("rejects unsupported options and oversized additional context", () => {
    assert.equal(
      options.normalizeCoverLetterPreferences({ tone: "invented" }).ok,
      false,
    );
    assert.equal(
      options.normalizeCoverLetterPreferences({
        additionalContext: "x".repeat(
          options.MAX_COVER_LETTER_CONTEXT_CHARS + 1,
        ),
      }).error,
      "additional_context_too_long",
    );
  });

  it("normalizes context and removes null characters", () => {
    const result = options.normalizeCoverLetterPreferences({
      tone: "warm",
      additionalContext: "  \0I prefer a warm opening.  ",
    });

    assert.equal(result.ok, true);
    assert.equal(result.preferences.additionalContext, "I prefer a warm opening.");
  });

  it("separates cached results by customization and regeneration key", () => {
    const base = {
      mode: "cover_letter_only",
      resume: "Resume",
      jobDescription: "Job",
      includeCoverLetter: true,
      promptVersion: "v6-cover-letter-preferences",
    };
    const defaultHash = requestHash.buildRequestHash({
      ...base,
      generationOptions: {
        tone: "professional",
        length: "standard",
        emphasis: "balanced",
        additionalContext: "",
      },
    });

    assert.equal(
      requestHash.buildRequestHash({
        ...base,
        generationOptions: {
          tone: "professional",
          length: "standard",
          emphasis: "balanced",
          additionalContext: "",
        },
      }),
      defaultHash,
    );
    assert.notEqual(
      requestHash.buildRequestHash({
        ...base,
        generationOptions: {
          tone: "warm",
          length: "standard",
          emphasis: "balanced",
          additionalContext: "",
        },
      }),
      defaultHash,
    );
    assert.notEqual(
      requestHash.buildRequestHash({
        ...base,
        generationOptions: {
          tone: "professional",
          length: "standard",
          emphasis: "balanced",
          additionalContext: "",
          regenerationKey: "attempt-2",
        },
      }),
      defaultHash,
    );
  });
});
