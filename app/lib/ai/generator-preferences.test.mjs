import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import ts from "typescript";

function compileModule(fileName) {
  const source = readFileSync(new URL(fileName, import.meta.url), "utf8");
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.ES2022,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(output).toString("base64")}`);
}

const preferences = await compileModule("./generator-preferences.ts");

describe("Generator-specific preferences", () => {
  it("provides safe defaults for every supported generator", () => {
    for (const [mode, schema] of [
      ["full_optimizer", preferences.RESUME_TAILOR_PREFERENCES],
      ["cover_letter_only", preferences.COVER_LETTER_PREFERENCES],
      ["summary_only", preferences.SUMMARY_PREFERENCES],
      ["bullet_improver", preferences.BULLET_PREFERENCES],
    ]) {
      const result = preferences.normalizeGeneratorPreferences(mode, undefined);
      assert.equal(result.ok, true);
      assert.deepEqual(result.preferences, schema.defaults);
    }
  });

  it("normalizes supplied context and fills omitted choices", () => {
    const result = preferences.normalizeGeneratorPreferences("summary_only", {
      tone: "warm",
      additionalContext: "  \0Emphasize collaboration.  ",
    });

    assert.equal(result.ok, true);
    assert.deepEqual(result.preferences, {
      tone: "warm",
      length: "standard",
      emphasis: "skills",
      additionalContext: "Emphasize collaboration.",
    });
  });

  it("rejects values outside the selected generator's schema", () => {
    assert.equal(
      preferences.normalizeGeneratorPreferences("bullet_improver", {
        emphasis: "motivation",
      }).ok,
      false,
    );
    assert.equal(
      preferences.normalizeGeneratorPreferences("summary_only", {
        coverLetter: true,
      }).ok,
      false,
    );
  });

  it("rejects oversized context", () => {
    const result = preferences.normalizeGeneratorPreferences(
      "full_optimizer",
      {
        additionalContext: "x".repeat(
          preferences.MAX_GENERATION_CONTEXT_CHARS + 1,
        ),
      },
    );

    assert.equal(result.ok, false);
    assert.equal(result.error, "additional_context_too_long");
  });

  it("provides generator-specific factual safeguards in prompt adapters", () => {
    for (const mode of [
      "full_optimizer",
      "cover_letter_only",
      "summary_only",
      "bullet_improver",
    ]) {
      assert.match(
        preferences.getGeneratorPreferenceInstructions(mode),
        /not verified evidence/i,
      );
    }
    assert.match(
      preferences.getGeneratorPreferenceInstructions("bullet_improver"),
      /original bullet's factual meaning/i,
    );
  });
});
